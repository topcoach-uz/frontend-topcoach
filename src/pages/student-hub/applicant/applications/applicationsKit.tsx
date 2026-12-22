/**
 * Shared shell and pieces for the redesigned Applications area
 * (Figma: Akb page → "My applications · Redesign" / "· Mobile").
 *
 * Built on the same glass system as Full Support and SAT (satx.scss + fs.scss):
 * pages render inside `.satx.fs.apx`, cards use `satx-card`, buttons
 * `satx-btn`, pills `fs-pill` (via <Pill>), dates `<DateTile>`.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import { useSegmentLens } from 'src/hooks/useSegmentLens';
import type { CollegeApplication } from 'src/app/services/student-hub/types';
import { Pill, type PillTone } from '../../my-programs/fsParts';
import { applicationStatusLabels } from '../ApplicantPage';
import { ApplicantMobileTrail } from '../ApplicantTopBarContext';
import 'src/components/sat-prep/satx/satx.scss';
import '../../my-programs/fs.scss';
import './applications.scss';

export interface AppsTab {
  key: string;
  label: string;
  to: string;
  icon: LucideIcon;
  count?: number;
}

/**
 * Page shell: back link or breadcrumb, title + subtitle, actions, and optional
 * underline tabs (Applications · Saved · Scholarships). Matches FsShell.
 */
export function AppsPage({
  title,
  subtitle,
  back,
  crumbs,
  actions,
  tabs,
  activeTab,
  titleAside,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { label: string; to: string; state?: unknown };
  crumbs?: { label: string; to?: string; state?: unknown }[];
  actions?: ReactNode;
  tabs?: AppsTab[];
  activeTab?: string;
  /** Sits beside the title (e.g. a status pill). */
  titleAside?: ReactNode;
  children: ReactNode;
}) {
  const ink = useSegmentLens<HTMLElement>('[aria-current="page"]', [activeTab, tabs?.map((t) => `${t.key}:${t.count ?? ''}`).join()]);
  return (
    <div className="satx fs apx">
      <ApplicantMobileTrail>{typeof title === 'string' ? title : 'Applications'}</ApplicantMobileTrail>
      <header className={tabs?.length ? 'satx-head' : 'satx-head fs-head--plain'}>
        {back && (
          <Link className="fs-back" to={back.to} state={back.state}>
            <ArrowLeft size={16} aria-hidden /> {back.label}
          </Link>
        )}
        {!back && crumbs && (
          <nav className="fs-crumbs" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <span key={i}>
                {i > 0 && <ChevronRight size={14} aria-hidden />}
                {c.to ? <Link to={c.to} state={c.state}>{c.label}</Link> : <b aria-current="page">{c.label}</b>}
              </span>
            ))}
          </nav>
        )}
        <div className="satx-head__row fs-head__row">
          <div className="apx-head__title">
            <div className="fs-head__title">
              <h1 className="satx-head__title">{title}</h1>
              {titleAside}
            </div>
            {subtitle && <p className="apx-head__sub">{subtitle}</p>}
          </div>
          {actions && <div className="satx-head__actions fs-head__actions">{actions}</div>}
        </div>
        {tabs && tabs.length > 1 && (
          <div className="satx-tabs__scroller">
            <nav ref={ink.ref} className="satx-tabs" aria-label="Application views">
              {tabs.map(({ key, label, to, icon: Icon, count }) => {
                const on = key === activeTab;
                return (
                  <Link key={key} to={to} className={`satx-tabs__tab${on ? ' is-active' : ''}`} aria-current={on ? 'page' : undefined}>
                    <Icon size={16} strokeWidth={1.9} aria-hidden />
                    {label}
                    {count != null && <span className="apx-count">{count}</span>}
                  </Link>
                );
              })}
              <span className="satx-tabs__ink" style={ink.lensStyle} aria-hidden />
            </nav>
          </div>
        )}
      </header>
      <div className="satx-body">{children}</div>
    </div>
  );
}

/** Main column + 344px side column; stacks on narrow screens. */
export function AppsColumns({ main, side }: { main: ReactNode; side?: ReactNode }) {
  return (
    <div className={side ? 'apx-cols' : 'apx-cols apx-cols--single'}>
      <div className="apx-main">{main}</div>
      {side && <aside className="apx-side">{side}</aside>}
    </div>
  );
}

/** Glass card with an optional title row. */
export function AppsCard({
  title,
  meta,
  action,
  className,
  children,
  labelledBy,
}: {
  title?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
  labelledBy?: string;
}) {
  return (
    <section className={['satx-card apx-card', className].filter(Boolean).join(' ')} aria-labelledby={labelledBy}>
      {(title || action) && (
        <div className="satx-card-head apx-card__head">
          <div>
            {title && <h2 id={labelledBy}>{title}</h2>}
            {meta && <p className="satx-muted">{meta}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Application status → pill tone, using the app's real statuses and labels. */
export const applicationStatusTone: Record<CollegeApplication['status'], PillTone> = {
  researching: 'neutral',
  applying: 'brand',
  submitted: 'ok',
  under_review: 'info',
  accepted: 'ok',
  rejected: 'neutral',
  waitlisted: 'warn',
  deferred: 'warn',
};

export function ApplicationStatusPill({ status }: { status: CollegeApplication['status'] }) {
  return <Pill tone={applicationStatusTone[status] ?? 'neutral'}>{applicationStatusLabels[status] ?? status}</Pill>;
}

/** University monogram tile (logo fallback). */
export function Monogram({ name, size = 'md', tone = 'brand' }: { name?: string; size?: 'sm' | 'md' | 'lg'; tone?: 'brand' | 'ok' | 'muted' }) {
  return (
    <span className={`apx-mono apx-mono--${size} apx-mono--${tone}`} aria-hidden>
      {monogram(name)}
    </span>
  );
}

const STOP = new Set(['of', 'the', 'and', 'for', 'de', 'at', 'in', '&', '-']);
export function monogram(name?: string) {
  if (!name) return '·';
  const paren = name.match(/\(([A-Z][A-Za-z]{1,5})\)/);
  if (paren) return paren[1].toUpperCase();
  const words = name.replace(/[^\p{L}\s&-]/gu, ' ').split(/\s+/).filter((w) => w && !STOP.has(w.toLowerCase()));
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
}

/** "in 19 days" / "today" / "3 days ago" relative to now. */
export function daysFrom(iso?: string | null, now = Date.now()) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const day = 86_400_000;
  const d = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / day);
  if (d === 0) return { days: 0, label: 'today' };
  if (d === 1) return { days: 1, label: 'tomorrow' };
  if (d > 0) return { days: d, label: `in ${d} days` };
  return { days: d, label: d === -1 ? 'yesterday' : `${-d} days ago` };
}
