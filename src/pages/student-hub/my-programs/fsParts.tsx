/**
 * Building blocks of the Full Support / My Programs workspace (Figma "Full
 * Support · Redesign"). Cards, buttons, meters and pills are the SAT Prep
 * `satx` primitives so both sections read as one system; what's specific to
 * mentoring (date tiles, lesson and task rows, mentor cards, the hours ring)
 * lives here.
 */
import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  FlaskConical,
  GraduationCap,
  ListChecks,
  MessageCircle,
  PenLine,
  Sparkles,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';
import type { SessionLogDto } from 'src/app/services/fullSupportApi';
import type { ProgramTask, StudentProgram } from 'src/app/services/studentProgramsApi';
import { SessionRecording } from 'src/components/session-recording/SessionRecording';
import { useDrawn } from 'src/components/sat-prep/satx/primitives';
import { lessonLabel, mentorTaskLink, plannedMinutes } from '../full-support/fullSupportOverviewModel';
import { roleNames, safeWebUrl, taskStatus } from './programModel';
import { useStudentSchoolLabel } from '../useStudentSchoolLabel';
import {
  dateTile,
  dayMonth,
  hours,
  initials,
  isUpcoming,
  mentorStats,
  roleAccent,
  shortDate,
  time,
  timeRange,
  type Accent,
} from './fsModel';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

export const roleLabel = (role: string) => roleNames[role] || role;
const roleIcon: Record<Accent, LucideIcon> = { brand: PenLine, info: ListChecks, amber: Sparkles, ok: FlaskConical };
export const RoleIcon = ({ role, size = 13 }: { role: string; size?: number }) => {
  const Icon = /essay/i.test(role) ? PenLine : roleIcon[roleAccent(role)];
  return <Icon size={size} strokeWidth={2} aria-hidden />;
};

// ─── Pills ───────────────────────────────────────────────────────────

export type PillTone = 'brand' | 'ok' | 'warn' | 'info' | 'neutral';
export function Pill({ tone = 'neutral', dot = true, children }: { tone?: PillTone; dot?: boolean; children: ReactNode }) {
  return <span className={cx('fs-pill', `fs-pill--${tone}`, dot && 'fs-pill--dot')}>{children}</span>;
}

const taskTone: Record<ProgramTask['status'], PillTone> = {
  revision_requested: 'brand',
  assigned: 'warn',
  submitted: 'info',
  approved: 'ok',
};
export const TaskPill = ({ status }: { status: ProgramTask['status'] }) => <Pill tone={taskTone[status]}>{taskStatus[status]}</Pill>;

export function LessonPill({ s, now }: { s: SessionLogDto; now?: number }) {
  const label = lessonLabel(s, now);
  const tone: PillTone =
    s.outcome === 'held' ? 'ok' : label === 'Upcoming' || label === 'In progress' ? 'info' : s.outcome === 'scheduled' ? 'warn' : 'neutral';
  return <Pill tone={tone}>{label === 'Upcoming' ? 'Scheduled' : label}</Pill>;
}

// ─── Tiles ───────────────────────────────────────────────────────────

export function DateTile({ iso, hot }: { iso: string; hot?: boolean }) {
  const t = dateTile(iso);
  return (
    <span className={cx('fs-date', hot && 'fs-date--hot')} aria-hidden>
      <small>{t.month}</small>
      <b>{t.day}</b>
    </span>
  );
}

export function Tile({ icon: Icon, tone = 'brand', size = 'md' }: { icon: LucideIcon; tone?: Accent | 'muted'; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={cx('fs-tile', `fs-tile--${tone}`, `fs-tile--${size}`)} aria-hidden>
      <Icon size={size === 'lg' ? 20 : 17} strokeWidth={1.9} />
    </span>
  );
}

export function Avatar({ name, role, size = 'md', ring }: { name?: string; role?: string; size?: 'sm' | 'md' | 'lg'; ring?: boolean }) {
  return (
    <span className={cx('fs-avatar', `fs-avatar--${size}`, `fs-accent--${role ? roleAccent(role) : 'brand'}`, ring && 'fs-avatar--ring')} aria-hidden>
      {name ? initials(name) : <Users size={size === 'lg' ? 22 : 16} strokeWidth={1.8} />}
    </span>
  );
}

// ─── Hours ring ──────────────────────────────────────────────────────

/**
 * Glass dial with a gradient arc and a knob at its end: used for mentoring
 * hours and task completion. `value` 0–1; the middle shows `label`/`caption`.
 */
export function FsRing({
  value,
  label,
  caption,
  size = 150,
  tone = 'brand',
  ariaLabel,
}: {
  value: number;
  label: ReactNode;
  caption?: ReactNode;
  size?: number;
  tone?: Accent;
  ariaLabel: string;
}) {
  const drawn = useDrawn();
  const id = useId().replace(/:/g, '');
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const stroke = Math.max(8, Math.round(size * 0.075));
  const r = size / 2 - stroke / 2 - 2;
  const c = size / 2;
  const p = drawn ? v : 0;
  return (
    <span className={cx('fs-ring', `fs-accent--${tone}`)} style={{ ['--fs-ring' as string]: `${size}px` }} role="img" aria-label={ariaLabel}>
      <svg viewBox={`0 0 ${size} ${size}`} width="100%" height="100%" aria-hidden>
        <defs>
          <linearGradient id={`fs-ring-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--fs-accent-light)" />
            <stop offset="1" stopColor="var(--fs-accent)" />
          </linearGradient>
        </defs>
        <circle className="fs-ring__track" cx={c} cy={c} r={r} strokeWidth={stroke} />
        <circle className="fs-ring__dial" cx={c} cy={c} r={r - stroke * 1.15} />
        {v > 0 && (
          <circle
            className="fs-ring__arc"
            cx={c}
            cy={c}
            r={r}
            strokeWidth={stroke}
            stroke={`url(#fs-ring-${id})`}
            pathLength={100}
            strokeDasharray="100 100"
            strokeDashoffset={100 - p * 100}
            transform={`rotate(-90 ${c} ${c})`}
          />
        )}
        {v > 0 && (
          <g className="fs-ring__knob" style={{ transform: `rotate(${p * 360}deg)` }}>
            <circle cx={c} cy={c - r} r={stroke * 0.62} />
          </g>
        )}
      </svg>
      <span className="fs-ring__disc" style={{ inset: `${((stroke * 2.1) / size) * 100}%` }} />
      <span className="fs-ring__label">
        <b>{label}</b>
        {caption && <small>{caption}</small>}
      </span>
    </span>
  );
}

/** Hours used of the allocation; without an allocation just the hours taught. */
export function HoursRing({ used, allocated, size }: { used: number; allocated: number | null; size?: number }) {
  return (
    <FsRing
      size={size}
      value={allocated ? used / allocated : 0}
      label={hours(used)}
      caption={allocated ? `of ${hours(allocated)}` : 'taught'}
      ariaLabel={allocated ? `${hours(used)} of ${hours(allocated)} used` : `${hours(used)} taught`}
    />
  );
}

// ─── Rows ────────────────────────────────────────────────────────────

const taskIcon: Record<ProgramTask['status'], [LucideIcon, Accent | 'muted']> = {
  revision_requested: [PenLine, 'brand'],
  assigned: [ListChecks, 'amber'],
  submitted: [FileText, 'info'],
  approved: [CheckCircle2, 'ok'],
};
const taskAction: Record<ProgramTask['status'], string> = {
  revision_requested: 'Review feedback',
  assigned: 'Open task',
  submitted: 'View submission',
  approved: 'View',
};

export function TaskRow({ task, extra, compact }: { task: ProgramTask; extra?: string; compact?: boolean }) {
  const [Icon, tone] = taskIcon[task.status];
  const when = shortDate(task.deadline);
  // The API labels unassigned template tasks “Mentor” even without an author.
  const schoolName = useStudentSchoolLabel();
  const author = !task.mentorUserId && task.mentorName === 'Mentor' ? null : schoolName(task.mentorName);
  return (
    <li className="fs-row fs-task">
      <Tile icon={Icon} tone={tone} />
      <div className="fs-row__main">
        <Link className="fs-row__title" to={mentorTaskLink(task.id)}>
          {task.task}
        </Link>
        <p className="fs-row__meta">{[when && `Due ${when}`, author, extra].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="fs-row__end">
        <TaskPill status={task.status} />
        {!compact && (
          <Link
            className={cx('satx-btn satx-btn--sm', task.status === 'revision_requested' ? 'satx-btn--primary' : 'satx-btn--outline')}
            to={mentorTaskLink(task.id)}
            aria-label={`${taskAction[task.status]}: ${task.task}`}
          >
            {taskAction[task.status]}
          </Link>
        )}
      </div>
    </li>
  );
}

const attendance: Record<SessionLogDto['attendance'], string> = {
  unknown: 'not recorded',
  present: 'present',
  late: 'late',
  absent: 'absent',
  excused: 'excused',
};

/** A lesson with its notes, recording and homework behind a disclosure. */
export function LessonRow({
  s,
  open,
  onToggle,
  now,
  live,
}: {
  s: SessionLogDto;
  open: boolean;
  onToggle: () => void;
  now?: number;
  /** Meeting links are only shared while the program is active. */
  live: boolean;
}) {
  const up = isUpcoming(s, now);
  const length =
    s.actualDurationMinutes != null && s.outcome === 'held'
      ? `${s.actualDurationMinutes} min actual`
      : `${plannedMinutes(s.duration)} min`;
  const link = up && live ? safeWebUrl(s.meetingLink) : undefined;
  const panel = `fs-lesson-${s.id}`;
  return (
    <li className={cx('fs-lesson', open && 'is-open')}>
      <button type="button" className="fs-row fs-lesson__head" aria-expanded={open} aria-controls={panel} onClick={onToggle}>
        <DateTile iso={s.dateTime} hot={up} />
        <span className="fs-row__main">
          <span className="fs-row__title">{s.description || 'Program lesson'}</span>
          <span className="fs-row__meta">{[shortDate(s.dateTime), time(s.dateTime), s.mentorName, length].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="fs-row__end">
          <LessonPill s={s} now={now} />
          <ChevronDown className="fs-lesson__chev" size={17} aria-hidden />
        </span>
      </button>
      {open && (
        <div className="fs-lesson__body" id={panel}>
          <span className="satx-eyebrow">Shared notes</span>
          <p className="fs-lesson__notes">{s.sharedNotes.trim() || (up ? 'Notes appear here after the lesson.' : 'No shared notes recorded for this lesson.')}</p>
          <div className="fs-lesson__foot">
            <div className="fs-lesson__actions">
              {link && (
                <a className="satx-btn satx-btn--primary satx-btn--sm" href={link} target="_blank" rel="noopener noreferrer">
                  <Video size={15} aria-hidden /> Join lesson
                </a>
              )}
              <span className="fs-recording">
                <SessionRecording source="full-support" sessionId={s.id} />
              </span>
              {s.homework?.map((h) => (
                <Link key={h.id} className="fs-chip fs-chip--brand" to={mentorTaskLink(h.id)}>
                  <PenLine size={13} aria-hidden /> Homework: {h.title}
                </Link>
              ))}
            </div>
            <span className="satx-muted">
              {s.outcome === 'held'
                ? `Attendance: ${attendance[s.attendance]} · ${s.actualDurationMinutes ?? '—'} of ${plannedMinutes(s.duration)} min`
                : up
                  ? `${timeRange(s)} Tashkent`
                  : lessonLabel(s, now)}
            </span>
          </div>
        </div>
      )}
    </li>
  );
}

// ─── Mentor card ─────────────────────────────────────────────────────

type Mentor = StudentProgram['mentors'][number];

export function MentorCard({
  program,
  mentor,
  role,
  now,
  onMessage,
  onLessons,
  index,
}: {
  program: StudentProgram;
  mentor: Mentor;
  role: string;
  now?: number;
  onMessage: (m: Mentor) => void;
  onLessons: () => void;
  index: number;
}) {
  const st = mentorStats(program, mentor, now);
  const accent = roleAccent(role);
  return (
    <article className={cx('satx-card fs-mentor', `fs-accent--${accent}`)} style={{ ['--satx-i' as string]: index }} aria-label={`${mentor.name}, ${roleLabel(role)} mentor`}>
      <div className="fs-mentor__top">
        <Avatar name={mentor.name} role={role} size="lg" ring />
        <div className="fs-mentor__id">
          <div className="fs-mentor__name">
            <h3>{mentor.name}</h3>
            <span className="fs-role">
              <RoleIcon role={role} /> {roleLabel(role)} mentor
            </span>
          </div>
          <p className="fs-mentor__sub">
            <GraduationCap size={14} aria-hidden />
            {st.firstLessonAt ? `Working together since ${dayMonth(st.firstLessonAt)}` : 'No lessons yet'}
          </p>
        </div>
        {st.next ? (
          <div className="fs-mentor__next">
            <span className="satx-eyebrow">Next lesson</span>
            <strong>
              <CalendarDays size={15} aria-hidden /> {shortDate(st.next.dateTime)}
            </strong>
            <small>
              {time(st.next.dateTime)} · {plannedMinutes(st.next.duration)} min
            </small>
          </div>
        ) : (
          <div className="fs-mentor__next is-empty">
            <span className="satx-eyebrow">Next lesson</span>
            <strong>
              <Calendar size={15} aria-hidden /> Not scheduled
            </strong>
            <small>Your mentor will book it</small>
          </div>
        )}
      </div>
      <dl className="fs-strip">
        <div>
          <dt>Lessons held</dt>
          <dd>{st.lessonsHeld}</dd>
        </div>
        <div>
          <dt>Teaching time</dt>
          <dd>{hours(st.taughtMinutes)}</dd>
        </div>
        <div>
          <dt>Tasks reviewed</dt>
          <dd>{st.tasksReviewed}</dd>
        </div>
      </dl>
      {st.lastNote ? (
        <blockquote className="fs-note">
          <span>Last shared note · {dayMonth(st.lastNote.at)}</span>
          <p>“{st.lastNote.text}”</p>
        </blockquote>
      ) : (
        <p className="fs-note is-empty">Notes your mentor shares after lessons will show here.</p>
      )}
      <div className="fs-mentor__actions">
        <button type="button" className="satx-btn satx-btn--primary" onClick={() => onMessage(mentor)}>
          <MessageCircle size={16} aria-hidden /> Message
        </button>
        <button type="button" className="satx-btn satx-btn--outline" onClick={onLessons}>
          <Calendar size={16} aria-hidden /> View lessons
        </button>
        {st.openTasks > 0 && (
          <span className="satx-muted fs-mentor__hint">
            <Clock size={14} aria-hidden /> {st.openTasks} open {st.openTasks === 1 ? 'task' : 'tasks'} from {mentor.name.split(/\s+/)[0]}
          </span>
        )}
      </div>
    </article>
  );
}

/** A role with no mentor yet: what's happening and what comes next. */
export function MatchingCard({ role, startsAt, contact, index }: { role: string; startsAt: string; contact: string; index: number }) {
  const accent = roleAccent(role);
  return (
    <article className={cx('satx-card fs-mentor fs-mentor--matching', `fs-accent--${accent}`)} style={{ ['--satx-i' as string]: index }} aria-label={`${roleLabel(role)} mentor, matching`}>
      <div className="fs-mentor__top">
        <Avatar role={role} size="lg" />
        <div className="fs-mentor__id">
          <div className="fs-mentor__name">
            <h3>{roleLabel(role)} mentor</h3>
            <Pill tone="warn">Matching</Pill>
          </div>
          <p className="fs-mentor__sub">We’re finding a mentor for this part of your program.</p>
        </div>
      </div>
      <ol className="fs-track">
        <li className="is-done">
          <span className="fs-track__dot">
            <Check size={13} strokeWidth={2.4} aria-hidden />
          </span>
          <span>
            <strong>Enrolled</strong>
            <small>{dayMonth(startsAt)}</small>
          </span>
        </li>
        <li className="is-current" aria-current="step">
          <span className="fs-track__dot" />
          <span>
            <strong>Matching</strong>
            <small>In progress</small>
          </span>
        </li>
        <li>
          <span className="fs-track__dot" />
          <span>
            <strong>Intro lesson</strong>
            <small>Up next</small>
          </span>
        </li>
      </ol>
      <p className="satx-muted fs-mentor__hint">
        <Clock size={14} aria-hidden /> Your program team will introduce your mentor here once they’re assigned.
      </p>
      <div className="fs-mentor__actions">
        <a className="satx-btn satx-btn--outline" href={contact}>
          Ask about matching <ArrowUpRight size={15} aria-hidden />
        </a>
      </div>
    </article>
  );
}


