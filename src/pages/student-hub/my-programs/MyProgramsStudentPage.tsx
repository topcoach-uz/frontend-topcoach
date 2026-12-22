import { useVisiblePollingInterval } from 'src/hooks/useVisiblePollingInterval';
/**
 * Full Support (`/student-hub?section=others&target=full-support`) and My
 * Programs (`/student-hub/my-programs`): one workspace per program enrollment
 * with Overview, Lessons, program contacts (mentors or the school counselor)
 * and Programs tabs.
 *
 * - On the Full Support route the student first sees the list of their
 *   programs; a card opens that program (`?program=` + `?enrollment=`) with
 *   its Overview, Lessons and Mentors. Without a Full Support enrollment they
 *   see the sales / payment page.
 * - On My Programs a single current program opens directly; otherwise the
 *   program list shows until one is chosen (`?program=` / `?enrollment=`).
 */
import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import { ArrowRight, Download, MessageCircle } from 'lucide-react';
import { useGetMyMentoringProgramsQuery, type StudentProgram, type StudentPrograms } from 'src/app/services/studentProgramsApi';
import { downloadProgramReport } from 'src/app/services/programReports';
import { LoaderBlock } from 'src/components/loader';
import { FullSupportGatePage } from './FullSupportGatePage';
import { SchoolCounselorCard, useSchoolCounselor } from '../applicant/SchoolCounselor';
import { salesMailto } from '../full-support/fullSupportSales';
import { ProgramPayments } from './ProgramPayments';
import { canShowSchoolCounselor, latestPrograms, programDisplayName, programUrl, selectProgramEnrollment } from './programModel';
import { FsShell, ProgramStatus, useProgramChat, useNow } from './fsShell';
import { LessonsTab, MentorsTab, OverviewTab, ProgramsTab, SchoolActivity, type FsTab, type TabProps } from './fsTabs';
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
  const q = useGetMyMentoringProgramsQuery(undefined, { pollingInterval: useVisiblePollingInterval(30000), refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const now = useNow();
  const chat = useProgramChat();
  const school = useSchoolCounselor();
  const [downloading, setDownloading] = useState(false);

  const { refetch } = q;
  const data = q.currentData?.data;
  const all = latestPrograms(data?.programs ?? []);
  const legacy = location.pathname !== '/student-hub/my-programs';
  const requested = params.get('program');
  const requestedEnrollment = params.get('enrollment');
  // Full Support opens on the program list; a program opens only when chosen.
  const chosen = !legacy || !!(requested || requestedEnrollment);
  const program = chosen ? selectProgramEnrollment(data?.programs ?? [], requested, requestedEnrollment) : undefined;
  const fullSupport = legacy ? selectProgramEnrollment(data?.programs ?? [], 'full_support') : undefined;
  // Full Support URLs keep the workspace route; My Programs uses its own.
  const listHref = (() => {
    if (!legacy) return programUrl();
    const next = new URLSearchParams(params);
    ['program', 'enrollment', 'tab', 'programPayment'].forEach((k) => next.delete(k));
    const q = next.toString();
    return location.pathname + (q ? `?${q}` : '');
  })();
  const openHref = (p: StudentProgram) => {
    if (!legacy) return `${programUrl(p.program)}&enrollment=${encodeURIComponent(p.id)}`;
    const next = new URLSearchParams(listHref.split('?')[1] ?? '');
    next.set('program', p.program);
    next.set('enrollment', p.id);
    return `${location.pathname}?${next.toString()}`;
  };
  const counselor = program && canShowSchoolCounselor(program) ? school.counselor : null;
  const counselorChat = counselor?.conversationId;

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
    ? ((legacy ? ['overview', 'lessons', counselor ? 'counselor' : 'mentors'] : ['overview', 'programs', 'lessons', counselor ? 'counselor' : 'mentors']) as FsTab[]).filter((t) => (t === 'lessons' ? canUse(t) : true))
    : [];
  const requestedTab = params.get('tab') as FsTab | null;
  // Old bookmarks to the team tab should open the student's current contact.
  const asked = requestedTab === 'mentors' && counselor ? 'counselor' : requestedTab;
  const tab: FsTab = asked && tabs.includes(asked) ? asked : 'overview';
  const goTab = (t: FsTab) => {
    const next = new URLSearchParams(params);
    if (t === 'overview') next.delete('tab');
    else next.set('tab', t);
    setParams(next);
    window.scrollTo({ top: 0 });
  };

  const baseTitle = legacy ? 'Full Support' : 'My Programs';
  const resolvingContact = school.loading && !school.counselor &&
    (program && tab !== 'programs' ? canShowSchoolCounselor(program) : all.some(canShowSchoolCounselor));
  if (q.isLoading || (!data && q.isFetching) || resolvingContact)
    return (
      <FsShell title={baseTitle} trail={baseTitle}>
        <LoaderBlock minHeight={360} text="Loading your programs…" />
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
  if (legacy && !fullSupport) return <FullSupportGatePage programs={all} now={now} counselor={school.counselor} />;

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

  // No program chosen (always first on Full Support): the program list.
  if (!program)
    return (
      <FsShell title={baseTitle} trail={baseTitle}>
        <div className="satx-page">
          <ProgramPayments />
          {paymentNotice}
          {chosen && (requested || requestedEnrollment) && (
            <p role="status" className="satx-card fs-notice">
              You don’t have an enrollment for that program. Your available programs are below.
            </p>
          )}
          <ProgramsTab programs={all} now={now} counselor={school.counselor} hrefFor={openHref} />
          {sharedSection}
        </div>
      </FsShell>
    );

  const name = programDisplayName(program);
  const mentor = primaryMentor(program, now);
  const contact = salesMailto(undefined);
  const tabProps: TabProps = { program, now, canUse, onMessage: chat.open, goTab, contact, counselor };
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
      // Back to the program list (My Programs with one program opens it directly, so no list to return to).
      back={legacy || all.length > 1 ? { label: legacy ? 'All programs' : 'My Programs', to: listHref } : undefined}
      switcher={<ProgramStatus stateLabel={stateLabel} stateTone={stateTone} label={`since ${date(program.startsAt)}`} />}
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
          {counselorChat && tab !== 'counselor' && tab !== 'overview' && (
            <button type="button" className="satx-btn satx-btn--primary" onClick={() => chat.openExisting(counselorChat)}>
              <MessageCircle size={16} aria-hidden /> Message counselor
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
          <p className="satx-card fs-notice">Your program starts {date(program.startsAt)}. {!counselor && 'Your mentors and schedule are below.'}</p>
        )}
        {(program.state === 'expired' || program.state === 'revoked') && (
          <p className="satx-card fs-notice">
            This enrollment has ended. Your lessons and notes stay available here.
            <a className="satx-link" href={contact}>
              Ask about renewal <ArrowRight size={14} aria-hidden />
            </a>
          </p>
        )}
        {tab === 'overview' && <OverviewTab {...tabProps} sharedTasks={data.unscopedTasks} />}
        {counselor && tab === 'lessons' && <SchoolActivity counselor={counselor} tab={tab} />}
        {tab === 'lessons' && (!counselor || program.sessions.length > 0) && <LessonsTab {...tabProps} />}
        {tab === 'mentors' && <MentorsTab {...tabProps} />}
        {tab === 'counselor' && counselor && <SchoolCounselorCard counselor={counselor} />}
        {tab === 'programs' && <ProgramsTab programs={all} now={now} currentId={program.id} counselor={school.counselor} hrefFor={openHref} />}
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
          <h2 id="fs-shared-title">Other lessons and tasks</h2>
          <p className="satx-muted">These items aren’t linked to a specific program.</p>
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

