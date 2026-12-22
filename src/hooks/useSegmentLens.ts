import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties, type DependencyList } from 'react';

/**
 * iOS-style segmented control "thumb": measures the active segment inside a
 * container and returns the style for a glass lens that slides between
 * segments. The lens is placed instantly on first paint and animated after.
 *
 * Usage: pass `ref` to the container (position: relative) and render
 * `<span className="…lens" style={lensStyle} aria-hidden />` as its first child.
 * A callback ref is used so a container that mounts late (after a loading
 * state) is still measured.
 *
 * Switchers whose options are links often remount on click (the new route
 * renders a fresh page). To keep the slide, each switcher remembers where its
 * thumb last sat, keyed by `memoryKey` or the container's `aria-label`; a
 * remount within a moment of that starts from there and slides to the new
 * option instead of appearing in place.
 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

type Rect = { x: number; y: number; w: number; h: number };
/** Last drawn thumb per switcher. Only a remount right after a change slides from it. */
const memory = new Map<string, { rect: Rect; at: number }>();
const REMOUNT_WINDOW_MS = 1500;

const sameRect = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

export function useSegmentLens<T extends HTMLElement>(activeSelector: string, deps: DependencyList, memoryKey?: string) {
  const [node, setNode] = useState<T | null>(null);
  const ref = useCallback((el: T | null) => setNode(el), []);
  const [rect, setRect] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const placed = useRef(false);

  useLayoutEffect(() => {
    if (!node) return;
    const key = memoryKey ?? node.getAttribute('aria-label') ?? undefined;
    const read = (): Rect | null => {
      const active = node.querySelector<HTMLElement>(activeSelector);
      if (!active || active.offsetWidth === 0) return null;
      return { x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight };
    };
    const measure = () => {
      const next = read();
      setRect(next);
      if (next && key) memory.set(key, { rect: next, at: Date.now() });
    };

    const frames: number[] = [];
    const timers: number[] = [];
    const target = read();
    const prev = key ? memory.get(key) : undefined;
    const remounted =
      !placed.current && target && prev && Date.now() - prev.at < REMOUNT_WINDOW_MS && !sameRect(prev.rect, target);

    if (remounted) {
      // Draw where the thumb was on the previous page, then slide to the new option.
      setRect(prev!.rect);
      const go = () => {
        setReady(true);
        frames.push(requestAnimationFrame(measure));
      };
      frames.push(requestAnimationFrame(go));
      timers.push(window.setTimeout(go, 80));
    } else {
      measure();
      // Enable the slide only after the first placement has painted. A timer
      // backs up rAF, which browsers pause for background tabs.
      frames.push(requestAnimationFrame(() => setReady(true)));
      timers.push(window.setTimeout(() => setReady(true), 80));
    }
    if (target) placed.current = true;

    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      frames.forEach(cancelAnimationFrame);
      timers.forEach(window.clearTimeout);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node, activeSelector, memoryKey, ...deps]);

  const lensStyle: CSSProperties = rect
    ? {
        width: rect.w,
        height: rect.h,
        transform: `translate3d(${rect.x}px, ${rect.y}px, 0)`,
        transition:
          ready && !prefersReducedMotion() ? `transform 460ms ${EASE}, width 460ms ${EASE}` : 'none',
      }
    : { opacity: 0 };

  return { ref, lensStyle };
}
