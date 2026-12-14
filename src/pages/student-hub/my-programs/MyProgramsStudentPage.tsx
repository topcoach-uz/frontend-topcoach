/**
 * Full Support (`/student-hub?section=others&target=full-support`) and My
 * Programs (`/student-hub/my-programs`): one workspace per program enrollment
 * with Overview, Lessons, Tasks, Mentors and Programs tabs (Figma "Full
 * Support · Redesign").
 *
 * - On the Full Support route the student's Full Support enrollment opens
 *   directly; without one they see the sales / payment page.
 * - On My Programs a single current program opens directly; otherwise the
 *   program list shows until one is chosen (`?program=` / `?enrollment=`).
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import { ArrowRight, Download, MessageCircle } from 'lucide-react';
import { useGetMyMentoringProgramsQuery, type StudentProgram, type StudentPrograms } from 'src/app/services/studentProgramsApi';
import { downloadProgramReport } from 'src/app/services/programReports';
import { FullSupportPaymentGate } from '../full-support/FullSupportPaymentGate';
import { salesMailto } from '../full-support/fullSupportSales';
import { ProgramPayments } from './ProgramPayments';
import { latestPrograms, programDisplayName, programUrl, selectProgramEnrollment } from './programModel';
import { FsShell, ProgramSwitcher, useMentorChat, useNow } from './fsShell';
import { LessonsTab, MentorsTab, OverviewTab, ProgramsTab, TasksTab, type FsTab, type TabProps } from './fsTabs';
import { LessonRow, Pill, TaskRow } from './fsParts';
import { date, orderLessons, primaryMentor } from './fsModel';

const STATE: Record<StudentProgram['state'], [string, string]> = {
  active: ['Active', 'ok'],
  scheduled: ['Starts soon', 'info'],
  expired: ['Access ended', 'neutral'],
  revoked: ['Enrollment ended', 'neutral'],
};
const ALL_TOOLS = ['lessons', 'tasks', 'milestones', 'reports', 'progress'];

export default function MyProgramsStudentPage() {
  const q = useGetMyMentoringProgramsQuery(undefined, { pollingInterval: 30000, refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const now = useNow();
  const chat = useMentorChat();
  const [downloading, setDownloading] = useState(false);

  const { refetch } = q;
  const data = q.currentData?.data;
  const all = latestPrograms(data?.programs ?? []);
  const legacy = location.pathname !== '/student-hub/my-programs';
  const requested = params.get('program') || (legacy ? 'full_support' : null);
  const requestedEnrollment = params.get('enrollment');
  const program = selectProgramEnrollment(data?.programs ?? [], requested, requestedEnrollment);

  // Back from CLICK: poll until the enrollment turns active (2 minutes at most).
  const returned = params.get('programPayment') === 'returned';
  useEffect(() => {
    if (!returned || program?.state === 'active') return;
    let checks = 0;
    const timer = window.setInterval(() => {
      void refetch();
      if (++checks >= 40) window.clearInterval(timer);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [returned, program?.state, refetch]);

  const canUse = (tool: string) => !program || (program.capabilities ?? program.enabledTools ?? ALL_TOOLS).includes(tool);
  const tabs: FsTab[] = program
    ? (['overview', 'programs', 'lessons', 'tasks', 'mentors'] as FsTab[]).filter((t) => (t === 'lessons' || t === 'tasks' ? canUse(t) : true))
    : [];
  const asked = params.get('tab') as FsTab | null;
  const tab: FsTab = asked && tabs.includes(asked) ? asked : 'overview';
  const goTab = (t: FsTab) => {
    const next = new URLSearchParams(params);
    if (t === 'overview') next.delete('tab');
    else next.set('tab', t);
    setParams(next);
    window.scrollTo({ top: 0 });
  };

  const baseTitle = legacy ? 'Full Support' : 'My Programs';
  if (q.isLoading || (!data && q.isFetching))
    return (
      <FsShell title={baseTitle} trail={baseTitle}>
        <p role="status" className="satx-state">
          Loading your programs…
        </p>
      </FsShell>
    );
  if (q.isError || !data)
    return (
      <FsShell title={baseTitle} trail={baseTitle}>
        <div role="alert" className="satx-card fs-alert">
          <h2>We couldn’t load your programs.</h2>
          <p className="satx-muted">Check your connection and try again.</p>
          <button type="button" className="satx-btn satx-btn--outline" onClick={() => void q.refetch()}>
            Try again
          </button>
        </div>
      </FsShell>
    );

  // Full Support route, not enrolled in Full Support: sales and payment.
  if (legacy && !program) return <FullSupportPaymentGate programs={all} now={now} />;

  const shared = !!(data.unscopedSessions.length || data.unscopedTasks.length || data.unscopedMilestones?.length);
  const sharedSection = shared && <SharedHistory data={data} now={now} />;
  const paymentNotice = returned && program?.state !== 'active' && (
    <p role="status" className="satx-card fs-notice">
      Waiting for CLICK to confirm your payment. Returning here alone doesn’t confirm it.
      <button type="button" className="satx-mini-btn" onClick={() => void q.refetch()}>
        Check access
      </button>
    </p>
  );

  // My Programs with no program chosen: the list.
  if (!program)
    return (
      <FsShell title="My Programs" trail="My Programs">
        <div className="satx-page">
          <ProgramPayments />
          {paymentNotice}
          {(requested || requestedEnrollment) && (
            <p role="status" className="satx-card fs-notice">
              You don’t have an enrollment for that program. Your available programs are below.
            </p>
          )}
          <ProgramsTab programs={all} now={now} />
          {sharedSection}
        </div>
      </FsShell>
    );

  const name = programDisplayName(program);
  const mentor = primaryMentor(program, now);
  const contact = salesMailto(undefined);
  const tabProps: TabProps = { program, now, canUse, onMessage: chat.open, goTab, contact };
  const [stateLabel, stateTone] = STATE[program.state];
  const download = async () => {
    setDownloading(true);
    try {
      await downloadProgramReport(program.id, 'my', name);
    } catch {
      message.error('Could not download your program report. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <FsShell
      title={name}
      trail={`${name} · ${tab[0]!.toUpperCase() + tab.slice(1)}`}
      crumbs={legacy ? undefined : [{ label: 'My Programs', to: programUrl() }, { label: name }]}
      switcher={
        <ProgramSwitcher
          value={program.id}
          stateLabel={stateLabel}
          stateTone={stateTone}
          label={`since ${date(program.startsAt)}`}
          options={data.programs.map((p) => ({ id: p.id, name: programDisplayName(p), meta: `Since ${date(p.startsAt)}`, stateLabel: STATE[p.state][0], stateTone: STATE[p.state][1] }))}
          onChange={(id) => {
            const target = data.programs.find((p) => p.id === id);
            if (target) navigate(`${programUrl(target.program)}&enrollment=${encodeURIComponent(id)}`);
          }}
        />
      }
      actions={
        <>
          {canUse('reports') && (
            <button type="button" className="satx-btn satx-btn--outline" disabled={downloading} onClick={() => void download()}>
              <Download size={16} aria-hidden /> {downloading ? 'Preparing…' : <><span className="fs-hide-phone">Download report</span><span className="fs-only-phone">Report</span></>}
            </button>
          )}
          {mentor && (
            <button type="button" className="satx-btn satx-btn--primary" disabled={chat.opening} onClick={() => void chat.open(mentor)}>
              <MessageCircle size={16} aria-hidden /> Message mentor
            </button>
          )}
        </>
      }
      tabs={tabs}
      active={tab}
    >
      <div className="satx-page" key={tab}>
        <ProgramPayments />
        {paymentNotice}
        {program.state === 'scheduled' && (
          <p className="satx-card fs-notice">Your program starts {date(program.startsAt)}. Your mentors and schedule are below.</p>
        )}
        {(program.state === 'expired' || program.state === 'revoked') && (
          <p className="satx-card fs-notice">
            This enrollment has ended. Your lessons and notes stay available here.
            <a className="satx-link" href={contact}>
              Ask about renewal <ArrowRight size={14} aria-hidden />
            </a>
          </p>
        )}
        {tab === 'overview' && <OverviewTab {...tabProps} />}
        {tab === 'lessons' && <LessonsTab {...tabProps} />}
        {tab === 'tasks' && <TasksTab {...tabProps} />}
        {tab === 'mentors' && <MentorsTab {...tabProps} />}
        {tab === 'programs' && <ProgramsTab programs={all} now={now} currentId={program.id} />}
        {tab === 'overview' && sharedSection}
      </div>
      {chat.modal}
    </FsShell>
  );
}

/** Older lessons and tasks that were never linked to a program. */
function SharedHistory({ data, now }: { data: StudentPrograms; now: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const lessons = orderLessons(data.unscopedSessions, now).all;
  return (
    <section className="satx-card" aria-labelledby="fs-shared-title">
      <div className="satx-card-head">
        <div>
          <h2 id="fs-shared-title">Other mentoring work</h2>
          <p className="satx-muted">Earlier lessons and tasks that aren’t linked to a program. They stay together here.</p>
        </div>
      </div>
      <ul className="fs-list">
        {lessons.map((s) => (
          <LessonRow key={s.id} s={s} now={now} live={false} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} />
        ))}
        {data.unscopedTasks.map((t) => (
          <TaskRow key={t.id} task={t} />
        ))}
        {data.unscopedMilestones?.map((m) => (
          <li className="fs-row" key={m.id}>
            <div className="fs-row__main">
              <span className="fs-row__title">{m.label}</span>
              {m.date && <span className="fs-row__meta">{date(m.date)}</span>}
            </div>
            <Pill tone={m.done ? 'ok' : 'neutral'}>{m.done ? 'Completed' : 'In progress'}</Pill>
          </li>
        ))}
      </ul>
    </section>
  );
}

