import { useEffect, type RefObject } from 'react';

/**
 * Keep a visible player in view when a phone rotates. The wrapper stays mounted
 * and defines its sticky header/footer offsets using scroll-margin-block.
 * Pass no videoId while the player is absent.
 */
export function useKeepVideoInView(
  ref: RefObject<HTMLElement | null>,
  videoId: string | null | undefined,
) {
  useEffect(() => {
    const player = ref.current;
    if (!player || !videoId || !window.matchMedia || !window.IntersectionObserver) return;

    const orientation = window.matchMedia('(orientation: landscape)');
    if (!orientation.addEventListener) return;
    let visible = false;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
    }, { threshold: 0.5 });
    observer.observe(player);

    const onRotate = () => {
      // Only act on a player the viewer was watching before the layout changed.
      // In particular, leave quizzes, drafts and fullscreen playback alone.
      if (!visible || window.innerWidth > 1024) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (document.hidden || document.fullscreenElement) return;
        if (document.activeElement?.closest('input, textarea, select, [contenteditable]')) return;
        const rect = player.getBoundingClientRect();
        const style = getComputedStyle(player);
        const top = parseFloat(style.scrollMarginTop) || 0;
        const bottom = window.innerHeight - (parseFloat(style.scrollMarginBottom) || 0);
        if (rect.top < top || rect.bottom > bottom) {
          player.scrollIntoView({ block: 'center' });
        }
      });
    };
    orientation.addEventListener('change', onRotate);
    return () => {
      observer.disconnect();
      orientation.removeEventListener('change', onRotate);
      cancelAnimationFrame(frame);
    };
  }, [ref, videoId]);
}
