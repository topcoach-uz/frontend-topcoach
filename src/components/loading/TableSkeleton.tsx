import React from 'react';
import { LoaderBlock } from 'src/components/loader';

export interface TableSkeletonProps {
  columns?: number;
  rows?: number;
  showHeader?: boolean;
  className?: string;
}

/** Table loading state — the app's single loader mark. */
const TableSkeleton: React.FC<TableSkeletonProps> = ({ rows = 5, className }) => (
  <LoaderBlock minHeight={Math.max(200, 56 + rows * 48)} className={className} />
);

export default TableSkeleton;
