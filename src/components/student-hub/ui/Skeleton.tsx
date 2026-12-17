import { useTranslation } from 'react-i18next';
import { LoaderBlock, LoadingMark } from 'src/components/loader';

export interface SkeletonBlockProps {
  /** Shape hint, used only to reserve roughly the height the content will take. */
  variant?: 'panel' | 'list' | 'tiles';
  lines?: number;
}

/**
 * Section loading state. Renders the app's single loader mark (see
 * src/components/loader) in a block sized like the content it stands in for,
 * so the page doesn't jump when data arrives.
 */
export function SkeletonBlock({ variant = 'panel', lines = 4 }: SkeletonBlockProps) {
  const count = Math.max(1, lines);
  const perLine = variant === 'list' ? 44 : variant === 'tiles' ? 28 : 24;
  const minHeight = Math.max(160, Math.min(420, 48 + count * perLine));
  return <LoaderBlock minHeight={minHeight} className="tc-loading-block" />;
}

export interface SpinnerProps {
  size?: 16 | 24 | 32;
  /** Announced to screen readers; defaults to "Loading…". */
  label?: string;
}

/** Inline loader for buttons and small areas — the same mark, small. */
export function Spinner({ size = 24, label }: SpinnerProps) {
  const { t } = useTranslation();
  return <LoadingMark size={size} label={label ?? t('studentUi.loading', 'Loading…')} />;
}
