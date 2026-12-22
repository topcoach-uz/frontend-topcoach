import React from 'react';
import { LoaderBlock } from 'src/components/loader';

export interface CardSkeletonProps {
  count?: number;
  showImage?: boolean;
  showAvatar?: boolean;
  className?: string;
}

/** Card-list loading state — the app's single loader mark. */
const CardSkeleton: React.FC<CardSkeletonProps> = ({ count = 1, className }) => (
  <LoaderBlock minHeight={Math.min(480, 200 + (count - 1) * 80)} className={className} />
);

export default CardSkeleton;
