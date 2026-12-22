/**
 * Derived numbers for the Full Support / My Programs workspace. Pure: every
 * function takes `now` so tests and renders agree on "today".
 *
 * All calendar maths is in Tashkent time (UTC+5, no DST), because that's the
 * time every lesson and deadline is shown in.
 */
import type { SessionLogDto, MilestoneDto } from 'src/app/services/fullSupportApi';
import type { ProgramTask, StudentProgram } from 'src/app/services/studentProgramsApi';
import { lessonEnd, nextLesson, plannedMinutes } from '../full-support/fullSupportOverviewModel';

export const TZ = 'Asia/Tashkent';
const TZ_OFFSET_MS = 5 * 3600_000;

/** Days since epoch for the Tashkent calendar date of `ms`. */
export const tashkentDay = (ms: number) => Math.floor((ms + TZ_OFFSET_MS) / 86_400_000);

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts });
const fDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
const fShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const fDayMonth = fmt({ day: 'numeric', month: 'short' });
const fTime = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fWeekday = fmt({ weekday: 'short' });
const fMonth = fmt({ month: 'short' });
const fDay = fmt({ day: 'numeric' });

const valid = (iso?: string | null) => !!iso && Number.isFinite(Date.parse(iso));
/** "10 Nov 2026" */
export const date = (iso?: string | null) => (valid(iso) ? fDate.format(new Date(iso!)) : '');
/** "Thu 17 Dec" */
export const shortDate = (iso: string) => (valid(iso) ? fShort.format(new Date(iso)).replace(',', '') : '');
/** "17 Dec" */
export const dayMonth = (iso: string) => (valid(iso) ? fDayMonth.format(new Date(iso)) : '');
/** "16:00" */
export const time = (iso: string) => (valid(iso) ? fTime.format(new Date(iso)) : '');
export const weekday = (iso: string) => (valid(iso) ? fWeekday.format(new Date(iso)) : '');
/** Month and day for a date tile: { month: "DEC", day: "17" }. */
export const dateTile = (iso: string) =>
  valid(iso) ? { month: fMonth.format(new Date(iso)).toUpperCase(), day: fDay.format(new Date(iso)) } : { month: '—', day: '' };

/** "16:00–17:00" from start and planned duration. */
export const timeRange = (s: SessionLogDto) => {
  const mins = plannedMinutes(s.duration);
  return mins ? `${time(s.dateTime)}–${time(new Date(Date.parse(s.dateTime) + mins * 60_000).toISOString())}` : time(s.dateTime);
};

/** Calendar days from today to `iso` in Tashkent (negative = past). */
export const daysUntil = (iso: string, now = Date.now()) => tashkentDay(Date.parse(iso)) - tashkentDay(now);

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** "Today", "Tomorrow", "In 3 days" or "In progress" for an upcoming lesson. */
export function startsIn(s: SessionLogDto, now = Date.now()) {
  if (Date.parse(s.dateTime) <= now && lessonEnd(s) >= now) return 'In progress';
  const d = daysUntil(s.dateTime, now);
  if (d <= 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  return `In ${d} days`;
}

/** "in 4 days", "today", "tomorrow", "2 days overdue" for a deadline. */
export function dueIn(iso: string, now = Date.now()) {
  const d = daysUntil(iso, now);
  if (d < 0) return `${plural(-d, 'day')} overdue`;
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  return `in ${d} days`;
}

/** "14.5 h", "40 h", "45 min". */
export function hours(minutes: number) {
  if (!Number.isFinite(minutes) || minutes <= 0) return '0 h';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.round((minutes / 60) * 10) / 10;
  return `${h.toLocaleString('en-US', { maximumFractionDigits: 1 })} h`;
}

export const initials = (name?: string) =>
  (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => s[0]!.toUpperCase())
    .slice(0, 2)
    .join('') || '?';
export const firstName = (name?: string) => (name || '').trim().split(/\s+/)[0] || '';

// ─── Lessons ─────────────────────────────────────────────────────────

/** A lesson that's scheduled and hasn't ended yet. */
export const isUpcoming = (s: SessionLogDto, now = Date.now()) => s.outcome === 'scheduled' && lessonEnd(s) >= now;

/** Upcoming soonest first, then past lessons newest first. */
export function orderLessons(sessions: SessionLogDto[], now = Date.now()) {
  const up = sessions.filter((s) => isUpcoming(s, now)).sort((a, b) => Date.parse(a.dateTime) - Date.parse(b.dateTime));
  const past = sessions.filter((s) => !isUpcoming(s, now)).sort((a, b) => Date.parse(b.dateTime) - Date.parse(a.dateTime));
  return { upcoming: up, past, all: [...up, ...past] };
}

const held = (s: SessionLogDto) => s.outcome === 'held';
/** Minutes actually taught (the backend counts held lessons' actual length). */
const taught = (s: SessionLogDto) => (held(s) ? Number(s.actualDurationMinutes || 0) : 0);

/** Lessons that happened or still will: everything except cancellations and reschedules. */
const counts = (s: SessionLogDto) => s.outcome !== 'cancelled' && s.outcome !== 'rescheduled';

export function lessonStats(sessions: SessionLogDto[], now = Date.now()) {
  const heldLessons = sessions.filter(held);
  const withActual = heldLessons.filter((s) => s.actualDurationMinutes != null && s.actualDurationMinutes > 0);
  const recorded = heldLessons.filter((s) => s.attendance !== 'unknown');
  const attended = recorded.filter((s) => s.attendance === 'present' || s.attendance === 'late');
  return {
    held: heldLessons.length,
    booked: sessions.filter(counts).length,
    upcoming: sessions.filter((s) => isUpcoming(s, now)).length,
    taughtMinutes: sessions.reduce((n, s) => n + taught(s), 0),
    /** null when no attendance has been recorded yet. */
    attendancePct: recorded.length ? Math.round((attended.length / recorded.length) * 100) : null,
    /** null when no held lesson has an actual length. */
    averageMinutes: withActual.length
      ? Math.round(withActual.reduce((n, s) => n + Number(s.actualDurationMinutes), 0) / withActual.length)
      : null,
  };
}

// ─── Tasks ───────────────────────────────────────────────────────────

export type TaskFilter = 'todo' | 'review' | 'approved' | 'all';
export const isOpenTask = (t: ProgramTask) => t.status === 'assigned' || t.status === 'revision_requested';
export const taskFilter: Record<Exclude<TaskFilter, 'all'>, (t: ProgramTask) => boolean> = {
  todo: isOpenTask,
  review: (t) => t.status === 'submitted',
  approved: (t) => t.status === 'approved',
};

export function taskCounts(tasks: ProgramTask[]) {
  return {
    todo: tasks.filter(taskFilter.todo).length,
    review: tasks.filter(taskFilter.review).length,
    approved: tasks.filter(taskFilter.approved).length,
    total: tasks.length,
  };
}

const rank: Record<ProgramTask['status'], number> = { revision_requested: 0, assigned: 1, submitted: 2, approved: 3 };
const deadline = (t: ProgramTask) => (valid(t.deadline) ? Date.parse(t.deadline) : Infinity);

/** Needs-action first (revisions, then to-dos), each by deadline; approved last, newest first. */
export function orderTasks(tasks: ProgramTask[]) {
  return [...tasks].sort((a, b) => {
    const r = rank[a.status] - rank[b.status];
    if (r) return r;
    return a.status === 'approved' ? deadline(b) - deadline(a) : deadline(a) - deadline(b);
  });
}

/** Open tasks with a deadline, soonest (or most overdue) first. */
export const dueSoon = (tasks: ProgramTask[], limit = 3) =>
  tasks
    .filter((t) => isOpenTask(t) && valid(t.deadline))
    .sort((a, b) => deadline(a) - deadline(b))
    .slice(0, limit);

// ─── Goals ───────────────────────────────────────────────────────────

export function orderGoals(goals: MilestoneDto[]) {
  const when = (m: MilestoneDto) => (valid(m.date) ? Date.parse(m.date!) : Infinity);
  return [...goals].sort((a, b) => Number(b.done) - Number(a.done) || when(a) - when(b));
}

// ─── Mentors ─────────────────────────────────────────────────────────

type Mentor = StudentProgram['mentors'][number];

/** Lessons, teaching time, reviews, next lesson and latest note for one mentor. */
export function mentorStats(program: StudentProgram, mentor: Mentor, now = Date.now()) {
  const mine = (s: { mentorUserId?: string; mentorName?: string }) =>
    s.mentorUserId ? s.mentorUserId === mentor.id : s.mentorName === mentor.name;
  const sessions = program.sessions.filter(mine);
  const tasks = program.tasks.filter(mine);
  const notes = sessions
    .filter((s) => held(s) && s.sharedNotes.trim())
    .sort((a, b) => Date.parse(b.dateTime) - Date.parse(a.dateTime));
  const first = sessions.filter(counts).sort((a, b) => Date.parse(a.dateTime) - Date.parse(b.dateTime))[0];
  return {
    lessonsHeld: sessions.filter(held).length,
    taughtMinutes: sessions.reduce((n, s) => n + taught(s), 0),
    tasksReviewed: tasks.filter((t) => t.status === 'approved' || t.status === 'revision_requested').length,
    openTasks: tasks.filter(isOpenTask).length,
    next: nextLesson(sessions, now),
    lastNote: notes[0] ? { text: notes[0].sharedNotes.trim(), at: notes[0].dateTime } : null,
    firstLessonAt: first?.dateTime ?? null,
  };
}

/** Roles in the program's order, each with its mentor (or none yet), plus any legacy mentors. */
export function mentorSlots(program: StudentProgram) {
  const slots = program.roles.map((role) => ({ role, mentor: program.mentors.find((m) => m.role === role) }));
  const legacy = program.mentors.filter((m) => !program.roles.includes(m.role)).map((m) => ({ role: m.role, mentor: m as Mentor | undefined }));
  return [...slots, ...legacy];
}

/** The mentor "Message mentor" should reach: next lesson's mentor, else the first assigned. */
export function primaryMentor(program: StudentProgram, now = Date.now()): Mentor | undefined {
  const next = nextLesson(program.sessions, now);
  return (
    (next && program.mentors.find((m) => (next.mentorUserId ? m.id === next.mentorUserId : m.name === next.mentorName))) ||
    program.mentors[0]
  );
}

/** Role → visual accent and copy. Unknown roles fall back to brand. */
export type Accent = 'brand' | 'info' | 'amber' | 'ok';
export const roleAccent = (role: string): Accent =>
  /essay/i.test(role) ? 'brand' : /appl/i.test(role) ? 'info' : /^ec$|activit|extracur/i.test(role) ? 'amber' : /research/i.test(role) ? 'ok' : 'brand';
