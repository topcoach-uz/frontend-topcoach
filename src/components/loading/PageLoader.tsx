import React from 'react';
import Loader from 'src/components/loader';

export interface PageLoaderProps {
  height?: string | number;
  width?: string | number;
  /** Kept for API compatibility; the loader is a wordless mark. */
  text?: string;
  bgColor?: string;
  className?: string;
}

/** Full page loader — the same mark as every other loading state. */
const PageLoader: React.FC<PageLoaderProps> = ({ height = '100vh', width, bgColor, className }) => (
  <div className={className} style={{ position: 'fixed', inset: 0, zIndex: 9998 }}>
    <Loader height={height} width={width || '100%'} bgColor={bgColor} />
  </div>
);

export default PageLoader;
