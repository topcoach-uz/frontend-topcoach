import type { CSSProperties } from 'react';
import './loader.scss';

/**
 * THE loader. Every loading state in the app renders this mark — page
 * loads, Suspense fallbacks, section fetches, antd <Spin> (wired globally in
 * src/lib/antd), and the small inline spinners. Do not add another one.
 *
 *   <Loader />                 full-screen (route / bootstrap)
 *   <Loader height="70vh" />   fills an area
 *   <LoaderBlock />            a section that is still fetching
 *   <LoadingMark size={20} />  inline, next to text or in a button
 */

export interface LoadingMarkProps {
  /** Rendered width/height in px. Defaults to 1em so it follows font-size. */
  size?: number | string;
  /**
   * Skip the 150ms fade-in flash guard. Use when this loader visually
   * CONTINUES an already-visible loader — the fade gap would read as a blink.
   */
  instant?: boolean;
  /** Screen-reader text. Pass `null` when a surrounding element already announces. */
  label?: string | null;
  className?: string;
  style?: CSSProperties;
}

export function LoadingMark({ size = '1em', instant, label = 'Loading…', className, style }: LoadingMarkProps) {
  const px = typeof size === 'number' ? `${size}px` : size;
  return (
    <svg
      className={['pl', instant ? 'pl--instant' : '', className ?? ''].filter(Boolean).join(' ')}
      style={{ width: px, height: px, ...style }}
      viewBox="0 0 240 240"
      role={label ? 'status' : undefined}
      aria-label={label ?? undefined}
      aria-hidden={label ? undefined : true}
    >
      <circle className="pl__ring pl__ring--a" cx="120" cy="120" r="105" fill="none" strokeWidth="20" strokeDasharray="0 660" strokeDashoffset="-330" strokeLinecap="round" />
      <circle className="pl__ring pl__ring--b" cx="120" cy="120" r="35" fill="none" strokeWidth="20" strokeDasharray="0 220" strokeDashoffset="-110" strokeLinecap="round" />
      <circle className="pl__ring pl__ring--c" cx="85" cy="120" r="70" fill="none" strokeWidth="20" strokeDasharray="0 440" strokeLinecap="round" />
      <circle className="pl__ring pl__ring--d" cx="155" cy="120" r="70" fill="none" strokeWidth="20" strokeDasharray="0 440" strokeLinecap="round" />
    </svg>
  );
}

export interface LoaderBlockProps {
  /** Height reserved while loading, so the layout doesn't jump. */
  minHeight?: number | string;
  size?: number;
  /** Optional caption under the mark. */
  text?: string;
  className?: string;
  style?: CSSProperties;
}

/** Section-level loader: the mark centred in a transparent block. */
export function LoaderBlock({ minHeight = 240, size = 56, text, className, style }: LoaderBlockProps) {
  return (
    <div
      className={['pl-block', className ?? ''].filter(Boolean).join(' ')}
      style={{ minHeight, ...style }}
      aria-busy="true"
    >
      <LoadingMark size={size} />
      {text ? <span className="pl-block__text">{text}</span> : null}
    </div>
  );
}

interface Props {
  width?: number | string;
  height?: number | string;
  bgColor?: string;
  size?: number;
  instant?: boolean;
}

/** Full-area loader (route Suspense fallbacks, auth bootstrap). */
export default function Loader({ height = '100vh', width, bgColor, size = 96, instant }: Props) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height,
        background: bgColor ?? 'var(--colorBgLayout, #F5F5F5)',
        width: width || 'auto',
      }}
      aria-busy="true"
    >
      <LoadingMark size={size} instant={instant} />
    </div>
  );
}
