import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export interface BackButtonProps {
  /** A route: renders a link. Without it, a button that calls `onClick`. */
  to?: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}

/**
 * The workspace Back control: a thin-glass pill with a left arrow, the same
 * look as "Back to My learning" on the program overview pages.
 */
export function BackButton({ to, onClick, children, className }: BackButtonProps) {
  const cls = ['tc-back', className].filter(Boolean).join(' ');
  const content = (
    <>
      <ArrowLeft size={14} aria-hidden />
      <span>{children}</span>
    </>
  );
  return to ? (
    <Link to={to} className={cls} onClick={onClick}>
      {content}
    </Link>
  ) : (
    <button type="button" className={cls} onClick={onClick}>
      {content}
    </button>
  );
}
