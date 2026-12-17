/**
 * Full Support / My Programs page shell, the same header as SAT Prep: title,
 * page actions and the underlined tab bar. Tabs are links that change only
 * `?tab=`, so the browser's back button walks between them.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import { CalendarDays, Check, ChevronDown, ChevronRight, Compass, Layers, ListChecks, Users, type LucideIcon } from 'lucide-react';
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
  counselor: { label: 'Counselor', Icon: Users },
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

/**
 * Program switcher: the current enrollment as a glass pill. With more than one
 * enrollment it opens a menu of programs (name, start date, state). Keyboard:
 * arrows / Home / End move, Enter or Space picks, Escape closes.
 */
export interface SwitcherOption {
  id: string;
  name: string;
  meta: string;
  stateLabel: string;
  stateTone: string;
}
export function ProgramSwitcher({
  value,
  options,
  label,
  stateLabel,
  stateTone,
  onChange,
}: {
  value: string;
  options: SwitcherOption[];
  label: string;
  stateLabel: string;
  stateTone: string;
  onChange: (id: string) => void;
}) {
  const many = options.length > 1;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => {
    if (open) items.current[active]?.focus();
  }, [open, active]);

  const pill = (
    <>
      <span className={`fs-pill fs-pill--${stateTone} fs-pill--dot`}>{stateLabel}</span>
      <span className="fs-switch__label">{label}</span>
    </>
  );
  if (!many) return <div className="fs-switch">{pill}</div>;

  const openMenu = () => {
    setActive(Math.max(0, options.findIndex((o) => o.id === value)));
    setOpen(true);
  };
  const pick = (id: string) => {
    setOpen(false);
    button.current?.focus();
    if (id !== value) onChange(id);
  };
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const last = options.length - 1;
    if (e.key === 'ArrowDown') setActive((i) => (i >= last ? 0 : i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => (i <= 0 ? last : i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') pick(options[active]!.id);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      if (e.key === 'Escape') button.current?.focus();
      return;
    } else return;
    e.preventDefault();
  };

  return (
    <div className="fs-switch-wrap" ref={root}>
      <button
        ref={button}
        type="button"
        className={`fs-switch is-select${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Switch program. Current: ${options.find((o) => o.id === value)?.name ?? ''}, ${stateLabel}, ${label}`}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            openMenu();
          }
        }}
      >
        {pill}
        <ChevronDown className="fs-switch__chev" size={16} aria-hidden />
      </button>
      {open && (
        <ul className="fs-menu" id={listId} role="listbox" aria-label="Your programs" onKeyDown={onKey}>
          <li className="fs-menu__title" role="presentation">
            Your programs
          </li>
          {options.map((o, i) => {
            const selected = o.id === value;
            return (
              <li
                key={o.id}
                ref={(el) => (items.current[i] = el)}
                role="option"
                aria-selected={selected}
                tabIndex={i === active ? 0 : -1}
                className={`fs-menu__item${selected ? ' is-selected' : ''}`}
                onClick={() => pick(o.id)}
                onPointerMove={() => setActive(i)}
              >
                <span className="fs-menu__text">
                  <strong>{o.name}</strong>
                  <small>{o.meta}</small>
                </span>
                <span className={`fs-pill fs-pill--${o.stateTone} fs-pill--dot`}>{o.stateLabel}</span>
                <Check className="fs-menu__check" size={16} strokeWidth={2.4} aria-hidden />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Counselor threads are supplied by the school. Only mentors use find-or-create. */
export function useProgramChat() {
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
  return { open, openExisting: setConversation, opening: isLoading, modal };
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
