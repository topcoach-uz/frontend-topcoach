import React from 'react';
import { LoaderBlock } from 'src/components/loader';

export interface PageSkeletonProps {
  rows?: number;
  showAvatar?: boolean;
  showTitle?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** Page-area loading state — the app's single loader mark. */
const PageSkeleton: React.FC<PageSkeletonProps> = ({ rows = 4, className, style }) => (
  <LoaderBlock minHeight={Math.max(240, 80 + rows * 32)} className={className} style={style} />
);

export default PageSkeleton;
