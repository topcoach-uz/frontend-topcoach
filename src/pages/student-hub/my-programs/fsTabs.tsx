/** Program overview, lessons, tasks, mentors and the enrollment list. */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CalendarDays, Check, Circle, GraduationCap, Heart, Layers, ListChecks, MessageCircle, Video } from 'lucide-react';
import { applicantLinks } from 'src/lib/applicantWorkspace';
import { confirmedSlot, slotLabel } from 'src/lib/orgMeetings';
import type { StudentProgram } from 'src/app/services/studentProgramsApi';
import type { SessionLogDto } from 'src/app/services/fullSupportApi';
import { Meter } from 'src/components/sat-prep/satx/primitives';
import { ViewTabs } from 'src/components/student-hub/ui';
import { nextLesson, plannedMinutes } from '../full-support/fullSupportOverviewModel';
import { SchoolCounselorCard } from '../applicant/SchoolCounselor';
import type { SchoolContact } from '../applicant/schoolContact';
import { canShowSchoolCounselor, programDisplayName, programUrl, safeWebUrl } from './programModel';
import { ProgramsEmpty } from '../full-support/FullSupportPaymentGate';
import {
  Avatar,
  DateTile,
  FsRing,
  HoursRing,
  LessonRow,
  MatchingCard,
  MentorCard,
  Pill,
  TaskRow,
  Tile,
  roleLabel,
} from './fsParts';
import {
  date,
  dayMonth,
  dueIn,
  dueSoon,
  firstName,
  isOpenTask,
  lessonStats,
  mentorSlots,
  orderGoals,
  orderLessons,
  orderTasks,
  plural,
  roleAccent,
  shortDate,
  startsIn,
  taskCounts,
  taskFilter,
  time,
  timeRange,
  weekday,
  type TaskFilter,
} from './fsModel';

type Mentor = StudentProgram['mentors'][number];
export type FsTab = 'overview' | 'lessons' | 'tasks' | 'mentors' | 'counselor' | 'programs';

export interface TabProps {
  program: StudentProgram;
  now: number;
  canUse: (tool: string) => boolean;
  onMessage: (m: Mentor) => void;
  goTab: (tab: FsTab) => void;
  contact: string;
  counselor?: SchoolContact | null;
}

const mentorRole = (p: StudentProgram, mentorUserId?: string) => {
  const m = p.mentors.find((x) => x.id === mentorUserId);
  return m ? roleLabel(m.role) : undefined;
};

const assignedTasks = applicantLinks.tasks + '?source=assigned';
const schoolSessions = ({ meeting }: SchoolContact) =>
  applicantLinks.sessions + (meeting ? '?meeting=' + encodeURIComponent(meeting.id) : '');

// Counselor assignments and meetings live outside the program's own logs.
export function SchoolActivity({ counselor, tab }: { counselor: SchoolContact; tab: 'tasks' | 'lessons' }) {
  const tasks = tab === 'tasks';
  const slot = counselor.meeting && confirmedSlot(counselor.meeting);
  const proposed = counselor.meeting?.status === 'proposed';
  return (
    <section className="satx-card fs-banner" aria-labelledby="fs-school-title">
      <Tile icon={tasks ? ListChecks : CalendarDays} />
      <div className="fs-banner__text">
        <h2 id="fs-school-title">{tasks ? 'School assignments' : 'School sessions'}</h2>
        <p>{tasks ? 'Check deadlines, submit work and read feedback from your counselor.'
          : slot ? `${counselor.name || counselor.school} · ${slotLabel(slot)}`
          : proposed ? 'Your counselor has proposed meeting times.' : 'Review your upcoming and past counselor sessions.'}</p>
      </div>
      <Link className="satx-btn satx-btn--primary" to={tasks ? assignedTasks : schoolSessions(counselor)}>
        {tasks ? 'View assigned tasks' : proposed ? 'Choose a time' : 'View counselor sessions'} <ArrowRight size={15} aria-hidden />
      </Link>
    </section>
  );
}

// ─── Next lesson banner ──────────────────────────────────────────────

function NextLessonBanner({ program, now, onMessage, goTab, counselor }: TabProps) {
  const next = nextLesson(program.sessions, now);
  const link = next && program.state === 'active' ? safeWebUrl(next.meetingLink) : undefined;
  if (!next) {
    if (counselor) return null;
    const m = program.mentors[0];
    return (
      <section className="satx-card fs-banner" aria-label="Next lesson">
        <Tile icon={CalendarDays} tone="muted" />
        <div className="fs-banner__text">
          <h2>Your schedule is coming soon</h2>
          <p>Your mentor’s next program lesson will appear here.</p>
        </div>
        {m && (
          <button type="button" className="satx-btn satx-btn--outline" onClick={() => onMessage(m)}>
            <MessageCircle size={16} aria-hidden /> Message {firstName(m.name)}
          </button>
        )}
      </section>
    );
  }
  const label = startsIn(next, now);
  return (
    <section className="satx-card fs-banner" aria-label="Next lesson">
      <Tile icon={Video} />
      <div className="fs-banner__text">
        <h2>Next lesson · {next.description || 'Program lesson'}</h2>
        <p>
          {shortDate(next.dateTime)} · {timeRange(next)} Tashkent{next.mentorName ? ` · with ${next.mentorName}` : ''}
        </p>
      </div>
      <Pill tone={label === 'In progress' ? 'ok' : 'warn'}>{label === 'In progress' ? label : `Starts ${label.toLowerCase()}`}</Pill>
      {link ? (
        <a className="satx-btn satx-btn--primary" href={link} target="_blank" rel="noopener noreferrer">
          <Video size={16} aria-hidden /> Join lesson
        </a>
      ) : (
        <button type="button" className="satx-btn satx-btn--outline" onClick={() => goTab('lessons')}>
          Lesson details
        </button>
      )}
    </section>
  );
}

// ─── Overview ────────────────────────────────────────────────────────

export function OverviewTab(props: TabProps & { sharedTasks?: StudentProgram['tasks'] }) {
  const { program, now, canUse, onMessage, goTab, counselor } = props;
  const ls = lessonStats(program.sessions, now);
  const schoolMeeting = counselor?.meeting;
  const slot = schoolMeeting && confirmedSlot(schoolMeeting);
  const contactTasks = schoolMeeting && !program.tasks.length
    ? props.sharedTasks?.filter(t => t.mentorUserId === schoolMeeting.counselorUserId) : undefined;
  const tc = taskCounts(contactTasks?.length ? contactTasks : program.tasks);
  const goals = orderGoals(program.milestones);
  const goalsDone = goals.filter((g) => g.done).length;
  const useGoals = counselor && !program.allocatedMinutes && !program.usedMinutes && goals.length > 0 && canUse('milestones');
  const steps = orderTasks(program.tasks.filter((t) => t.status !== 'approved')).slice(0, 3);
  const slots = mentorSlots(program);
  const assigned = slots.filter((s) => s.mentor).length;
  const progress = canUse('progress') ? (program.progress ?? []) : [];
  const roadmap = safeWebUrl(program.roadmapUrl);
  return (
    <div className="satx-page">
      {canUse('lessons') && <NextLessonBanner {...props} />}
      <div className="satx-grid fs-grid">
        <section className="satx-card fs-progress" aria-labelledby="fs-progress-title" style={{ ['--satx-i' as string]: 1 }}>
          <div className="satx-card-head">
            <div>
              <h2 id="fs-progress-title">Program progress</h2>
              <p className="satx-muted">
                {programDisplayName(program)} · Enrolled {date(program.startsAt)} ·{' '}
                {program.accessEndsAt ? `Access until ${date(program.accessEndsAt)}` : 'No end date set'}
              </p>
            </div>
            {roadmap && (
              <a className="satx-link" href={roadmap} target="_blank" rel="noopener noreferrer">
                Open roadmap <ArrowUpRight size={15} aria-hidden />
              </a>
            )}
          </div>
          <div className="fs-progress__body">
            <figure className="fs-progress__ring">
              {useGoals ? (
                <FsRing value={goalsDone / goals.length} label={Math.round(100 * goalsDone / goals.length) + '%'}
                  ariaLabel={goalsDone + ' of ' + goals.length + ' goals met'} />
              ) : <HoursRing used={program.usedMinutes} allocated={program.allocatedMinutes} />}
              <figcaption>{useGoals ? 'Goals met' : counselor ? 'Lesson hours' : 'Mentoring hours used'}</figcaption>
            </figure>
            <div className="fs-progress__side">
              <dl className="fs-stats">
                <div>
                  {slot && !program.sessions.length ? (
                    <><dt>Next meeting</dt><dd>{dayMonth(slot.startsAt)}</dd></>
                  ) : (
                    <><dt>Lessons held</dt><dd>{ls.held} <small>of {ls.booked} booked</small></dd></>
                  )}
                </div>
                <div>
                  <dt>{contactTasks?.length ? 'Counselor tasks done' : 'Tasks done'}</dt>
                  <dd>
                    {tc.approved} <small>of {tc.total} assigned</small>
                  </dd>
                </div>
                <div>
                  <dt>Goals met</dt>
                  <dd>
                    {goalsDone} <small>of {plural(goals.length, 'goal')}</small>
                  </dd>
                </div>
              </dl>
              {progress.length > 0 && (
                <ul className="fs-bars" aria-label="Progress by area">
                  {progress.map((item) => (
                    <li key={item.key}>
                      <span>{item.key}</span>
                      <Meter value={item.percent / 100} tone={roleAccent(item.key) === 'amber' || roleAccent(item.key) === 'ok' ? 'amber' : 'brand'} label={`${item.key} ${item.percent}%`} />
                      <b>{item.percent}%</b>
                      {item.target && <small>{item.target}</small>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {counselor ? <SchoolCounselorCard counselor={counselor} /> : (
          <section className="satx-card fs-team" aria-labelledby="fs-team-title" style={{ ['--satx-i' as string]: 2 }}>
            <div className="satx-card-head">
              <h2 id="fs-team-title">Your mentor team</h2>
              <span className="satx-count">
                {assigned} of {slots.length} assigned
              </span>
            </div>
            <ul className="fs-list">
              {slots.map(({ role, mentor }) => (
                <li className="fs-row" key={role + (mentor?.id ?? '')}>
                  <Avatar name={mentor?.name} role={role} />
                  <div className="fs-row__main">
                    <span className={mentor ? 'fs-row__title' : 'fs-row__title is-muted'}>{mentor?.name || 'Not assigned yet'}</span>
                    <span className="fs-row__meta">{roleLabel(role)} mentor</span>
                  </div>
                  <div className="fs-row__end">
                    {mentor ? (
                      <button type="button" className="satx-mini-btn" onClick={() => onMessage(mentor)} aria-label={`Message ${mentor.name}`}>
                        <MessageCircle size={14} aria-hidden /> <span className="fs-hide-phone">Message</span>
                      </button>
                    ) : (
                      <Pill tone="neutral">Pending</Pill>
                    )}
                  </div>
                </li>
              ))}
              {!slots.length && <li className="satx-empty">Your mentors appear here once they’re assigned.</li>}
            </ul>
          </section>
        )}

        {canUse('tasks') && (
          <section className="satx-card" aria-labelledby="fs-steps-title" style={{ ['--satx-i' as string]: 3 }}>
            <div className="satx-card-head">
              <div>
                <h2 id="fs-steps-title">Your next steps</h2>
                <p className="satx-muted">Open a task to submit work or read {counselor ? 'feedback' : 'your mentor’s feedback'}.</p>
              </div>
              {counselor ? (
                <Link className="satx-link" to={assignedTasks}>View assigned tasks <ArrowRight size={15} aria-hidden /></Link>
              ) : (
                <button type="button" className="satx-link" onClick={() => goTab('tasks')}>
                  View all tasks <ArrowRight size={15} aria-hidden />
                </button>
              )}
            </div>
            {steps.length ? (
              <ul className="fs-list">
                {steps.map((t) => (
                  <TaskRow key={t.id} task={t} />
                ))}
              </ul>
            ) : !counselor && (
              <p className="satx-empty">You’re all caught up. New tasks from your mentors will appear here.</p>
            )}
          </section>
        )}

        {canUse('milestones') && (
          <section className="satx-card fs-goals" aria-labelledby="fs-goals-title" style={{ ['--satx-i' as string]: 4 }}>
            <div className="satx-card-head">
              <h2 id="fs-goals-title">{counselor ? 'Program goals' : 'Mentoring goals'}</h2>
              {goals.length > 0 && (
                <span className="satx-count">
                  {goalsDone} of {goals.length} done
                </span>
              )}
            </div>
            {goals.length > 0 && <Meter value={goalsDone / goals.length} tone="ok" label={`${goalsDone} of ${goals.length} goals done`} />}
            {goals.length ? (
              <ul className="fs-goal-list">
                {goals.map((g) => {
                  const overdue = !g.done && g.date && Date.parse(g.date) < now;
                  return (
                    <li key={g.id} className={g.done ? 'is-done' : undefined}>
                      {g.done ? <Check className="fs-goal__icon" size={14} strokeWidth={2.6} aria-hidden /> : <Circle className="fs-goal__icon" size={18} aria-hidden />}
                      <span className="fs-goal__label">
                        {g.label}
                        {g.description && <small>{g.description}</small>}
                      </span>
                      {g.date && (
                        <span className={overdue ? 'fs-goal__date is-late' : g.done ? 'fs-goal__date' : 'fs-goal__date is-due'}>
                          {g.done ? 'Done' : overdue ? 'Was due' : 'Due'} {dayMonth(g.date)}
                        </span>
                      )}
                      <span className="satx-sr">{g.done ? 'Completed' : 'In progress'}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="satx-empty">{counselor ? 'No goals yet.' : 'Your mentor hasn’t added goals yet.'}</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

// ─── Lessons ─────────────────────────────────────────────────────────

type LessonFilter = 'upcoming' | 'past' | 'all';

export function LessonsTab({ program, now, onMessage, counselor }: TabProps) {
  const groups = useMemo(() => orderLessons(program.sessions, now), [program.sessions, now]);
  const [filter, setFilter] = useState<LessonFilter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const list = groups[filter];
  const next = groups.upcoming[0];
  const ls = lessonStats(program.sessions, now);
  const mentor = next && program.mentors.find((m) => (next.mentorUserId ? m.id === next.mentorUserId : m.name === next.mentorName));
  const link = next && program.state === 'active' ? safeWebUrl(next.meetingLink) : undefined;
  return (
    <div className="satx-grid satx-grid--practice fs-grid-side">
      <section className="satx-card" aria-labelledby="fs-lessons-title">
        <div className="satx-card-head fs-head-wrap">
          <div>
            <h2 id="fs-lessons-title">Lessons &amp; shared notes</h2>
            <p className="satx-muted">Attendance, teaching time and {counselor ? 'shared notes' : 'your mentor’s notes'} stay with each lesson.</p>
          </div>
          <ViewTabs
            className="satx-seg"
            ariaLabel="Show lessons"
            value={filter}
            onChange={(k) => {
              setFilter(k as LessonFilter);
              setOpen(null);
            }}
            items={[
              { key: 'upcoming', label: 'Upcoming', count: groups.upcoming.length },
              { key: 'past', label: 'Past', count: groups.past.length },
              { key: 'all', label: 'All' },
            ]}
          />
        </div>
        {list.length ? (
          <ul className="fs-list fs-lessons">
            {list.map((s) => (
              <LessonRow key={s.id} s={s} now={now} live={program.state === 'active'} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} />
            ))}
          </ul>
        ) : (
          <p className="satx-empty">
            {filter === 'upcoming' ? 'No lessons are scheduled yet.' : filter === 'past' ? 'Lessons you’ve had will appear here.' : 'No lessons recorded for this program yet.'}
          </p>
        )}
      </section>

      <div className="satx-col">
        <section className="satx-card" aria-labelledby="fs-next-title" style={{ ['--satx-i' as string]: 1 }}>
          <div className="satx-card-head">
            <h2 id="fs-next-title">Next lesson</h2>
            {next && <Pill tone="warn">{startsIn(next, now)}</Pill>}
          </div>
          {next ? (
            <div className="fs-next">
              <div className="fs-row">
                <DateTile iso={next.dateTime} hot />
                <div className="fs-row__main">
                  <span className="fs-row__title">{next.description || 'Program lesson'}</span>
                  <span className="fs-row__meta">
                    {shortDate(next.dateTime)} · {timeRange(next)} Tashkent
                  </span>
                </div>
              </div>
              {(mentor || next.mentorName) && (
                <div className="fs-inset fs-row">
                  <Avatar name={mentor?.name || next.mentorName} role={mentor?.role} size="sm" />
                  <div className="fs-row__main">
                    <span className="fs-row__title">{mentor?.name || next.mentorName}</span>
                    {mentor && <span className="fs-row__meta">{roleLabel(mentor.role)} mentor</span>}
                  </div>
                  {mentor && (
                    <button type="button" className="satx-mini-btn" onClick={() => onMessage(mentor)} aria-label={`Message ${mentor.name}`}>
                      <MessageCircle size={14} aria-hidden />
                    </button>
                  )}
                </div>
              )}
              {link ? (
                <a className="satx-btn satx-btn--primary satx-btn--lg satx-btn--block" href={link} target="_blank" rel="noopener noreferrer">
                  <Video size={17} aria-hidden /> Join lesson
                </a>
              ) : (
                <p className="satx-muted">{program.state === 'active' ? 'The meeting link will appear here before the lesson.' : 'Meeting links are available while your program is active.'}</p>
              )}
            </div>
          ) : counselor ? (
            <p className="satx-muted">School meetings are listed separately in Sessions.</p>
          ) : (
            <p className="satx-empty">Nothing scheduled yet. Your next lesson will appear here when your mentor books it.</p>
          )}
        </section>

        <section className="satx-card" aria-labelledby="fs-time-title" style={{ ['--satx-i' as string]: 2 }}>
          <div className="satx-card-head">
            <h2 id="fs-time-title">Teaching time</h2>
            <span className="satx-count">This program</span>
          </div>
          <div className="fs-time">
            <HoursRing used={program.usedMinutes} allocated={program.allocatedMinutes} size={118} />
            <dl className="fs-kv">
              <div>
                <dt>Lessons held</dt>
                <dd>
                  {ls.held} of {ls.booked}
                </dd>
              </div>
              <div>
                <dt>Attendance</dt>
                <dd>{ls.attendancePct == null ? '—' : `${ls.attendancePct}%`}</dd>
              </div>
              <div>
                <dt>Average length</dt>
                <dd>{ls.averageMinutes == null ? '—' : `${ls.averageMinutes} min`}</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>
    </div>
  );
}

// ─── Tasks ───────────────────────────────────────────────────────────

export function TasksTab({ program, now, counselor }: TabProps) {
  const [filter, setFilter] = useState<TaskFilter>('all');
  const c = taskCounts(program.tasks);
  const ordered = orderTasks(program.tasks);
  const list = filter === 'all' ? ordered : ordered.filter(taskFilter[filter]);
  const soon = dueSoon(program.tasks);
  return (
    <div className="satx-grid satx-grid--practice fs-grid-side">
      <section className="satx-card" aria-labelledby="fs-tasks-title">
        <div className="satx-card-head fs-head-wrap">
          <div>
            <h2 id="fs-tasks-title">Assignments &amp; feedback</h2>
            <p className="satx-muted">Opening an assignment takes you to your shared Tasks workspace.</p>
          </div>
          <ViewTabs
            className="satx-seg"
            ariaLabel="Show tasks"
            value={filter}
            onChange={(k) => setFilter(k as TaskFilter)}
            items={[
              { key: 'todo', label: 'To do', count: c.todo },
              { key: 'review', label: 'In review', count: c.review },
              { key: 'approved', label: 'Approved', count: c.approved },
              { key: 'all', label: 'All' },
            ]}
          />
        </div>
        {list.length ? (
          <ul className="fs-list">
            {list.map((t) => (
              <TaskRow key={t.id} task={t} extra={mentorRole(program, t.mentorUserId)} />
            ))}
          </ul>
        ) : (
          <p className="satx-empty">
            {filter === 'todo'
              ? 'Nothing to do right now.'
              : filter === 'review'
                ? 'Nothing is waiting for review.'
                : filter === 'approved'
                  ? 'Approved work will collect here.'
                  : 'No program assignments yet.'}
          </p>
        )}
        {!counselor && (
          <Link className="satx-link fs-foot-link" to={assignedTasks}>
            Open all mentor tasks in Tasks <ArrowRight size={15} aria-hidden />
          </Link>
        )}
      </section>

      <div className="satx-col">
        <section className="satx-card" aria-labelledby="fs-taskprog-title" style={{ ['--satx-i' as string]: 1 }}>
          <div className="satx-card-head">
            <h2 id="fs-taskprog-title">Your progress</h2>
            <span className="satx-count">{c.total} assigned</span>
          </div>
          <div className="fs-time">
            <FsRing
              size={118}
              tone="ok"
              value={c.total ? c.approved / c.total : 0}
              label={c.approved}
              caption={`of ${c.total} done`}
              ariaLabel={`${c.approved} of ${c.total} tasks approved`}
            />
            <dl className="fs-kv fs-kv--legend">
              <div>
                <dt>
                  <i className="fs-dot fs-dot--warn" /> To do
                </dt>
                <dd>{c.todo}</dd>
              </div>
              <div>
                <dt>
                  <i className="fs-dot fs-dot--info" /> In review
                </dt>
                <dd>{c.review}</dd>
              </div>
              <div>
                <dt>
                  <i className="fs-dot fs-dot--ok" /> Approved
                </dt>
                <dd>{c.approved}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="satx-card" aria-labelledby="fs-due-title" style={{ ['--satx-i' as string]: 2 }}>
          <div className="satx-card-head">
            <h2 id="fs-due-title">Due soon</h2>
          </div>
          {soon.length ? (
            <ul className="fs-list fs-list--tight">
              {soon.map((t) => {
                const late = Date.parse(t.deadline) < now && dueIn(t.deadline, now).includes('overdue');
                return (
                  <li className="fs-row" key={t.id}>
                    <DateTile iso={t.deadline} hot={late || dueIn(t.deadline, now) === 'today'} />
                    <div className="fs-row__main">
                      <Link className="fs-row__title" to={`/student-hub/tasks?mentorTask=${encodeURIComponent(t.id)}&source=assigned`}>
                        {t.task}
                      </Link>
                      <span className={late ? 'fs-row__meta is-late' : 'fs-row__meta'}>
                        {weekday(t.deadline)} · {dueIn(t.deadline, now)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="satx-empty">No open deadlines.</p>
          )}
        </section>
      </div>
    </div>
  );
}

// ─── Mentors ─────────────────────────────────────────────────────────

export function MentorsTab({ program, now, onMessage, goTab, contact }: TabProps) {
  const slots = mentorSlots(program);
  const assigned = slots.filter((s) => s.mentor).length;
  return (
    <div className="satx-page">
      <div className="fs-bar">
        <h2>
          Your program team <small>One mentor for each part of your program.</small>
        </h2>
        <span className="satx-count">
          {assigned} of {slots.length} assigned
        </span>
      </div>
      {slots.length ? (
        <div className="fs-mentors">
          {slots.map(({ role, mentor }, i) =>
            mentor ? (
              <MentorCard key={role + mentor.id} program={program} mentor={mentor} role={role} now={now} onMessage={onMessage} onLessons={() => goTab('lessons')} index={i} />
            ) : (
              <MatchingCard key={role} role={role} startsAt={program.startsAt} contact={contact} index={i} />
            ),
          )}
        </div>
      ) : (
        <p className="satx-empty">Your mentors appear here once they’re assigned.</p>
      )}
    </div>
  );
}

// ─── Programs ────────────────────────────────────────────────────────

const programIcon = (key: string) => (key === 'full_support' ? Heart : key === 'admissions' ? GraduationCap : Layers);

export function ProgramCard({ p, now, current, index, counselor }: { p: StudentProgram; now: number; current?: boolean; index: number; counselor?: SchoolContact | null }) {
  const next = nextLesson(p.sessions, now);
  const todo = p.tasks.filter(isOpenTask).length;
  const assigned = mentorSlots(p).filter((s) => s.mentor).length;
  const url = programUrl(p.program) + '&enrollment=' + encodeURIComponent(p.id);
  const state = { active: ['Active', 'ok'], scheduled: ['Starts soon', 'info'], expired: ['Access ended', 'neutral'], revoked: ['Enrollment ended', 'neutral'] } as const;
  const [label, tone] = state[p.state];
  return (
    <article className="satx-card fs-program" style={{ ['--satx-i' as string]: index }} aria-label={programDisplayName(p)}>
      <div className="fs-program__head">
        <Tile icon={programIcon(p.program)} size="lg" />
        <div className="fs-row__main">
          <h3>
            {programDisplayName(p)} <Pill tone={tone}>{label}</Pill>
          </h3>
          {p.description && <p className="fs-row__meta">{p.description}</p>}
        </div>
        <Link className="fs-icon-link" to={url} aria-label={`Open ${programDisplayName(p)}`}>
          <ArrowUpRight size={18} aria-hidden />
        </Link>
      </div>
      <div className="fs-program__body">
        <HoursRing used={p.usedMinutes} allocated={p.allocatedMinutes} size={96} />
        <dl className="fs-stats fs-stats--sm">
          <div>
            <dt>{counselor ? 'Counselor' : 'Mentors'}</dt>
            <dd>{counselor ? counselor.name || counselor.school : `${assigned} of ${p.roles.length || assigned}`}</dd>
          </div>
          <div>
            <dt>To do</dt>
            <dd>{plural(todo, 'task')}</dd>
          </div>
          <div>
            <dt>Next lesson</dt>
            <dd>{next ? shortDate(next.dateTime) : 'Not scheduled'}</dd>
          </div>
        </dl>
      </div>
      <div className="fs-program__foot">
        <span className="satx-muted">
          <CalendarDays size={14} aria-hidden /> Enrolled {date(p.startsAt)} · {p.accessEndsAt ? `Access until ${date(p.accessEndsAt)}` : 'No end date set'}
        </span>
        <Link className={current ? 'satx-btn satx-btn--primary satx-btn--sm' : 'satx-btn satx-btn--outline satx-btn--sm'} to={url}>
          Open program <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

export function ProgramsTab({ programs, now, currentId, counselor }: { programs: StudentProgram[]; now: number; currentId?: string; counselor?: SchoolContact | null }) {
  const current = programs.filter((p) => p.state === 'active' || p.state === 'scheduled');
  const lessons = current
    .flatMap((p) => p.sessions.filter((s) => nextLesson([s], now)).map((s) => ({ p, s })))
    .sort((a, b) => Date.parse(a.s.dateTime) - Date.parse(b.s.dateTime))
    .slice(0, 4);
  const tasks = current
    .flatMap((p) => p.tasks.filter(isOpenTask).map((t) => ({ p, t })))
    .sort((a, b) => (Date.parse(a.t.deadline) || Infinity) - (Date.parse(b.t.deadline) || Infinity))
    .slice(0, 4);
  return (
    <div className="satx-page">
      <div className="fs-bar">
        <h2>
          My Programs <small>Your next lessons and tasks across your programs.</small>
        </h2>
        <span className="satx-count">All times in Tashkent (UTC+5)</span>
      </div>
      {programs.length ? (
        <div className="fs-programs">
          {programs.map((p, i) => (
            <ProgramCard key={p.id} p={p} now={now} current={p.id === currentId} index={i} counselor={canShowSchoolCounselor(p) ? counselor : null} />
          ))}
        </div>
      ) : (
        <ProgramsEmpty />
      )}
      {current.length > 0 && (
        <div className="satx-grid fs-grid">
          <section className="satx-card" aria-labelledby="fs-all-lessons" style={{ ['--satx-i' as string]: 2 }}>
            <div className="satx-card-head">
              <h2 id="fs-all-lessons">Next lessons</h2>
            </div>
            {lessons.length ? (
              <ul className="fs-list">
                {lessons.map(({ p, s }, i) => (
                  <ProgramLessonRow key={s.id} p={p} s={s} hot={i === 0} />
                ))}
              </ul>
            ) : (
              <p className="satx-empty">No upcoming program lessons.</p>
            )}
          </section>
          <section className="satx-card" aria-labelledby="fs-all-tasks" style={{ ['--satx-i' as string]: 3 }}>
            <div className="satx-card-head">
              <h2 id="fs-all-tasks">Tasks needing attention</h2>
              <Link className="satx-link" to="/student-hub/tasks?source=assigned">
                All tasks <ArrowRight size={15} aria-hidden />
              </Link>
            </div>
            {tasks.length ? (
              <ul className="fs-list">
                {tasks.map(({ p, t }) => (
                  <TaskRow key={t.id} task={{ ...t, mentorName: programDisplayName(p) }} compact />
                ))}
              </ul>
            ) : (
              <p className="satx-empty">You’re caught up on program tasks.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function ProgramLessonRow({ p, s, hot }: { p: StudentProgram; s: SessionLogDto; hot: boolean }) {
  return (
    <li className="fs-row">
      <DateTile iso={s.dateTime} hot={hot} />
      <div className="fs-row__main">
        <Link className="fs-row__title" to={programUrl(p.program) + '&enrollment=' + encodeURIComponent(p.id) + '&tab=lessons'}>
          {s.description || 'Program lesson'}
        </Link>
        <span className="fs-row__meta">
          {weekday(s.dateTime)} · {time(s.dateTime)} · {plannedMinutes(s.duration)} min{s.mentorName ? ` · ${s.mentorName}` : ''}
        </span>
      </div>
      <Pill tone="neutral" dot={false}>
        {programDisplayName(p)}
      </Pill>
    </li>
  );
}
