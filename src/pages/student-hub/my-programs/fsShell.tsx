/**
 * Full Support / My Programs page shell, the same header as SAT Prep: title,
 * page actions and the underlined tab bar. Tabs are links that change only
 * `?tab=`, so the browser's back button walks between them.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import { CalendarDays, ChevronDown, ChevronRight, Compass, Layers, ListChecks, Users, type LucideIcon } from 'lucide-react';
import { useSegmentLens } from 'src/hooks/useSegmentLens';
import { useTypedSelector } from 'src/app/store';
import ChatModal from 'src/components/chat/ChatModal';
import { useFindOrCreateConversationMutation } from 'src/app/services/chat/chatApi';
import { ApplicantMobileTrail } from '../applicant/ApplicantTopBarContext';
import type { FsTab } from './fsTabs';
import 'src/components/sat-prep/satx/satx.scss';
import './fs.scss';

export const TAB_META: Record<FsTab, { label: string; Icon: LucideIcon }> = {
  overview: { label: 'Overview', Icon: Compass },
  lessons: { label: 'Lessons', Icon: CalendarDays },
  tasks: { label: 'Tasks', Icon: ListChecks },
  mentors: { label: 'Mentors', Icon: Users },
  programs: { label: 'Programs', Icon: Layers },
};

export function useTabHref() {
  const [params] = useSearchParams();
  return (tab: FsTab) => {
    const next = new URLSearchParams(params);
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    return '?' + next.toString();
  };
}

export function FsShell({
  title,
  crumbs,
  switcher,
  actions,
  tabs,
  active,
  trail,
  children,
}: {
  title: ReactNode;
  crumbs?: { label: string; to?: string }[];
  switcher?: ReactNode;
  actions?: ReactNode;
  tabs?: FsTab[];
  active?: FsTab;
  /** Phone top bar breadcrumb. */
  trail: string;
  children: ReactNode;
}) {
  const href = useTabHref();
  const ink = useSegmentLens<HTMLElement>('[aria-current="page"]', [active, tabs?.join()]);
  return (
    <div className="satx fs">
      <ApplicantMobileTrail>{trail}</ApplicantMobileTrail>
      <header className={tabs?.length ? 'satx-head' : 'satx-head fs-head--plain'}>
        {crumbs && (
          <nav className="fs-crumbs" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <span key={c.label}>
                {i > 0 && <ChevronRight size={14} aria-hidden />}
                {c.to ? <Link to={c.to}>{c.label}</Link> : <b aria-current="page">{c.label}</b>}
              </span>
            ))}
          </nav>
        )}
        <div className="satx-head__row fs-head__row">
          <div className="fs-head__title">
            <h1 className="satx-head__title">{title}</h1>
            {switcher}
          </div>
          {actions && <div className="satx-head__actions fs-head__actions">{actions}</div>}
        </div>
        {tabs && tabs.length > 1 && (
          <div className="satx-tabs__scroller">
            <nav ref={ink.ref} className="satx-tabs" aria-label="Program sections">
              {tabs.map((key) => {
                const { label, Icon } = TAB_META[key];
                const on = key === active;
                return (
                  <Link key={key} to={href(key)} className={`satx-tabs__tab${on ? ' is-active' : ''}`} aria-current={on ? 'page' : undefined} replace={false}>
                    <Icon size={16} strokeWidth={1.9} aria-hidden />
                    {label}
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

/** Program switcher: the current enrollment as a pill; a native select underneath when there's more than one. */
export function ProgramSwitcher({
  value,
  options,
  label,
  stateLabel,
  stateTone,
  onChange,
}: {
  value: string;
  options: { id: string; label: string }[];
  label: string;
  stateLabel: string;
  stateTone: string;
  onChange: (id: string) => void;
}) {
  const many = options.length > 1;
  return (
    <label className={many ? 'fs-switch is-select' : 'fs-switch'}>
      <span className={`fs-pill fs-pill--${stateTone} fs-pill--dot`}>{stateLabel}</span>
      <span className="fs-switch__label">{label}</span>
      {many && (
        <>
          <ChevronDown size={16} aria-hidden />
          <select aria-label="Switch program" value={value} onChange={(e) => onChange(e.target.value)}>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </>
      )}
    </label>
  );
}

/** Opens (or creates) the chat with a mentor in the chat modal. */
export function useMentorChat() {
  const me = useTypedSelector((state) => state.auth.profile);
  const [find, { isLoading }] = useFindOrCreateConversationMutation();
  const [conversation, setConversation] = useState<string | null>(null);
  const open = async (mentor: { id: string; name: string }) => {
    if (!me?.id || !mentor.id) {
      message.error('Could not open the chat. Please try again.');
      return;
    }
    try {
      const result = await find({ mentorId: mentor.id, studentId: me.id }).unwrap();
      if (result.conversation?.id) setConversation(result.conversation.id);
      else message.error(`Could not open the chat with ${mentor.name}.`);
    } catch {
      message.error(`Could not open the chat with ${mentor.name}.`);
    }
  };
  const modal = conversation ? (
    <ChatModal conversationId={conversation} open onClose={() => setConversation(null)} openToGeneralConversation onConversationChange={setConversation} />
  ) : null;
  return { open, opening: isLoading, modal };
}

/** "Now", refreshed every minute so "Starts in…" and "In progress" stay right on an open page. */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
