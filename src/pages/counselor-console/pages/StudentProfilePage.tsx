import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  Button,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Spin,
  message,
} from 'antd';
import dayjs from 'dayjs';
import {
  ArrowLeft,
  GraduationCap,
  Files,
  FileText,
  Compass,
  Layers,
  AlertTriangle,
  Mail,
  MessageCircle,
  Plus,
  Target,
  LifeBuoy,
  FlaskConical,
  CheckCircle2,
  ChevronRight,
  Clock,
  Users,
  UserRound,
} from 'lucide-react';
import { useCounselorConsole } from '../CounselorConsoleContext';
import { CcStat } from '../components/CcStat';
import { CcPill, type CcPillVariant } from '../components/CcPill';
import { CcAvatar } from '../components/CcAvatar';
import { CcPageHead } from '../components/CcPageHead';
import { CcEmpty } from '../components/CcEmpty';
import { CC_PROGRAM_COLOR, CC_OTHER } from '../charts/ccEcharts';
import { useGetCounselorMeetingsQuery, type OrgMeeting } from 'src/app/services/orgMeetingsApi';
import { confirmedSlot, splitMeetings } from 'src/lib/orgMeetings';
import { ScheduleSessionButton, CounselorMeetings } from '../_journey/CounselorMeetings';
import { CollegeList, Documents, Essays } from '../_journey/StudentMaterials';
import {
  coachingInstructions, coachingTask, scoreTargets, validTarget, type CoachingTask,
} from '../_journey/coachingTask';
import type { StudentProfile } from 'src/app/services/student-hub/types';
import { useGetUserByIdQuery } from 'src/app/services/users';
import { useFindOrCreateCounselorConversationMutation } from 'src/app/services/chat/chatApi';
import ChatModal from 'src/components/chat/ChatModal';
import {
  useGetStudentJourneyDashboardQuery,
  useGetStudentJourneyMentorsQuery,
  useGetStudentJourneyMentorBookingsQuery,
  useGetStudentJourneyFullSupportSessionsQuery,
  useGetStudentJourneyTasksQuery,
} from 'src/app/services/student-hub/studentJourneyReadonlyApi';
import CounselorTasksPanel from '../_journey/CounselorTasksPanel';
import { useAssignStudentTaskMutation } from 'src/app/services/orgStudentActionsApi';
import {
  useGetStudentProgramsQuery,
  useGetStudentIeltsDetailQuery,
  useGetStudentFullSupportDetailQuery,
  useGetStudentSatDetailQuery,
  useGetStudentResearchDetailQuery,
  type StudentProgramsResponse,
} from 'src/app/services/counselorConsoleApi';
import { isProgramView, studentProgramRows } from '../_programs/programRows';
import { AcademicDetails, CommunityDetails } from '../_programs/EnrollmentDetails';
import { LoaderBlock } from 'src/components/loader';
import { schoolLabel, usesSchoolAliases } from 'src/lib/schoolDisplay';
import { walkthroughSchoolName } from 'src/lib/walkthroughLabels';
import './StudentProfilePage.scss';

const StudentReport = lazy(() => import('../_report/StudentReport'));
const IeltsPrepTab = lazy(() => import('../_programs/IeltsPrepTab'));
const SessionsTab = lazy(
  () => import('src/pages/counselor-console/_journey/StudentDataBookingsCard'),
);

const FullSupportTab = lazy(
  () => import('src/pages/counselor-console/_programs/FullSupportTab'),
);
const SatPrepTab = lazy(
  () => import('src/pages/counselor-console/_programs/SatPrepTab'),
);
const ResearchPrepTab = lazy(
  () => import('src/pages/counselor-console/_programs/ResearchPrepTab'),
);
const AdmissionsTab = lazy(
  () => import('src/pages/counselor-console/_programs/AdmissionsTab'),
);
const MajorMatchTab = lazy(
  () => import('src/pages/counselor-console/_programs/MajorMatchTab'),
);

// Flat read-only rendering of the student hub profile. Deliberately not the
// student-facing ProfilePage: that one owns `?tab=` URL state which would
// collide with this page's own tab state, and it renders its own header chrome.
const ProfileDetailTab = lazy(
  () => import('src/pages/counselor-console/_profile/StudentProfileDetailTab'),
);

// ── status → pill variant maps ──────────────────────────────────────────────
const hiddenDemoLabelUserIds = new Set(
  import.meta.env.VITE_COUNSELOR_HIDE_DEMO_LABELS_FOR_USER_IDS?.toLowerCase().split(',').map((id: string) => id.trim()),
);

const PROFILE_STATUS_PILL: Record<string, CcPillVariant> = {
  complete: 'success',
  reviewed: 'accent',
  in_progress: 'info',
  incomplete: 'warning',
};

function prettify(status?: string): string {
  if (!status) return 'Unknown';
  return status.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function TabFallback() {
  return (
    <div className="cc-profile-tab-loading">
      <Spin />
    </div>
  );
}

/* Thin wrapper so this page's many `<EmptyState>Nothing here yet.</EmptyState>`
   call sites keep reading naturally. It used to render a bare left-aligned
   paragraph; it is now the console's one empty state. */
function EmptyState({
  children,
  icon,
}: {
  children: ReactNode;
  icon?: ReactNode;
}) {
  return <CcEmpty icon={icon ?? <Layers size={20} />} title={children} />;
}

interface SectionProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}
function Section({ title, children, action }: SectionProps) {
  return (
    <section className="cc-profile-card">
      <div className="cc-profile-card-head">
        <h2 className="cc-profile-card-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const sections = [
  ['profile', 'Profile'],
  ['colleges', 'College list'],
  ['programs', 'Programs involved'],
  ['mentor', 'Mentor assigned'],
  ['tests', 'Test preps'],
  ['essays', 'Essays'],
  ['documents', 'Documents'],
  ['report', 'Report'],
] as const;

// Keep existing roster links and browser history useful after regrouping the page.
function sectionFor(view: string) {
  if (view === 'overview' || isProgramView(view)) return 'programs';
  if (['sat', 'ielts'].includes(view)) return 'tests';
  if (view === 'sessions') return 'mentor';
  return sections.find(([key]) => key === view)?.[0] ?? 'profile';
}

export default function CounselorConsoleStudentProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const { orgId, org } = useCounselorConsole();
  if (!userId || !orgId) return <div className="cc-profile"><BackLink /><CcEmpty title="Select a school and a student" /></div>;

  // Discard open dialogs, cached form state and selected files when switching students.
  return <StudentDetails key={`${orgId}:${userId}`} userId={userId} orgId={orgId} school={org?.name ?? ''} />;
}

function StudentDetails({ orgId, userId, school }: { orgId: string; userId: string; school: string }) {
  const [params, setParams] = useSearchParams();
  const view = params.get('tab') ?? params.get('section') ?? 'profile';
  const active = sectionFor(view);
  const navigation = useRef<HTMLElement>(null);
  const navigate = (tab: string) => {
    const next = new URLSearchParams(params);
    next.delete('section');
    next.delete('essayId');
    next.delete('recommendationId');
    next.delete('taskId');
    next.delete('documentId');
    next.set('tab', tab);
    setParams(next, { preventScrollReset: true });
  };

  const scope = { orgId, userId };
  const programs = useGetStudentProgramsQuery(scope);
  const dashboard = useGetStudentJourneyDashboardQuery(userId);
  const tasks = useGetStudentJourneyTasksQuery(userId);
  const assignments = useGetStudentJourneyMentorsQuery(userId, { refetchOnMountOrArgChange: 30 });
  const meetings = useGetCounselorMeetingsQuery(scope, { refetchOnMountOrArgChange: 30, pollingInterval: 60000 });
  const schoolMeetings = meetings.isError ? undefined : meetings.currentData?.filter(
    m => m.orgId === orgId && m.studentUserId === userId && !!m.counselorUserId,
  );
  const schoolOnly = !assignments.isError && assignments.currentData?.data.mentors.length === 0 &&
    !!schoolMeetings?.some(m => m.status === 'scheduled' || m.status === 'proposed');
  const historyOptions = { skip: !schoolOnly || active !== 'mentor' };
  const bookings = useGetStudentJourneyMentorBookingsQuery(userId, historyOptions);
  const lessons = useGetStudentJourneyFullSupportSessionsQuery(userId, historyOptions);
  const showSessions = !schoolOnly || bookings.isError || lessons.isError ||
    !!bookings.currentData?.data.length || !!lessons.currentData?.data.length;
  const visibleSections = sections.map(([key, label]) =>
    key === 'mentor' && schoolOnly ? [key, 'Counselor'] as const : [key, label] as const);
  const ielts = useGetStudentIeltsDetailQuery(scope, { skip: active !== 'programs', refetchOnMountOrArgChange: 60 });
  const data = dashboard.currentData?.data;
  const pageReady = Boolean(data) && !programs.isLoading;
  const openItemId = params.get('recommendationId') ?? params.get('essayId');
  useEffect(() => {
    if (!pageReady || (active !== 'programs' && active !== 'essays')) return;
    // Position the section before lazy program content changes the document height.
    // The site's smooth scrolling can otherwise be interrupted by the loading state.
    const frame = requestAnimationFrame(() => {
      const nav = navigation.current;
      if (nav && (nav.getBoundingClientRect().top < 80 || window.innerWidth <= 680)) {
        nav.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [active, view, pageReady, openItemId]);
  const profile = data?.profile;
  const summary = programs.currentData;
  const studentName = data?.student?.name || profile?.profile?.name || data?.student?.email || 'Student';
  const studentEmail = data?.student?.email;
  const account = useGetUserByIdQuery(userId, { skip: !data || dashboard.isError || programs.isError });
  const identity = !account.isError && account.currentData?.id === userId ? account.currentData.profile : null;
  const handle = identity && 'username' in identity && typeof identity.username === 'string'
    ? identity.username.trim().replace(/^@/, '') : '';
  const { curriculum, graduationYear } = profile?.academicProfile ?? {};
  const profileStatus = profile?.profileStatus;
  const meetingProps = { ...scope, studentName };
  const demo = (profile?.settings?.demo === true && profile?.preferences?.demo === true) ||
    profile?.settings?.demoWalkthrough?.sample === true;
  const demoLabels = !demo ? undefined : hiddenDemoLabelUserIds.has(userId.toLowerCase()) ? 'hidden' : 'visible';
  const aliases = usesSchoolAliases(userId);
  const hideSchoolLabel = demoLabels === 'hidden' && ['report', 'ielts', 'program-ielts'].includes(view);
  const displaySchool = aliases ? schoolLabel(school) : hideSchoolLabel ? walkthroughSchoolName(school) : school;
  const rows = useMemo(() => studentProgramRows(summary, assignments.currentData?.data.programs ?? [],
    assignments.isError, ielts.currentData), [summary, assignments.currentData, assignments.isError, ielts.currentData]);

  if (dashboard.isError || programs.isError) {
    const denied = [programs.error, dashboard.error].some(error =>
      error && 'status' in error && (error.status === 403 || error.status === 404));
    if (denied || !data) {
      return <div className="cc-profile"><BackLink />
        <CcEmpty tone="danger" title={denied ? 'Student unavailable in this school or branch' : 'Student details could not load'}
          action={!denied && <Button onClick={() => { dashboard.refetch(); programs.refetch(); }}>Try again</Button>} />
      </div>;
    }
  }
  if (!data || programs.isLoading) {
    return <div className="cc-profile"><BackLink /><LoaderBlock minHeight={420} /></div>;
  }

  const selected = rows.find(row => row.tab === view);
  const programDetail = view === 'admissions' ? <AdmissionsTab {...scope} />
    : view === 'research' && summary?.research ? <ResearchPrepTab {...scope} />
    : view === 'major-match' && summary?.majorMatch ? <MajorMatchTab userId={userId} onExit={() => navigate('programs')} />
    : view === 'program-sat' && summary?.sat ? <SatPrepTab {...scope} />
    : view === 'program-ielts' && ielts.currentData?.recent.length ? <IeltsPrepTab {...scope} showDemoLabel={demoLabels === 'visible'} />
    : view === 'community' && summary?.community.active ? <CommunityDetails {...scope} />
    : view === 'full-support' && summary?.fullSupport ? <FullSupportTab {...scope} /> : null;
  const openTasks = tasks.currentData?.data.filter(t => t.status !== 'approved').length;
  const taskCount = tasks.currentData?.total;
  const assignmentsData = assignments.currentData?.data;
  const back = (tab: string, title: string) => <button type="button" className="cc-detail-link" onClick={() => navigate(tab)}>
    <ArrowLeft size={15} /> {title}
  </button>;

  function followUp(context: CoachingTask) {
    return <AssignTaskButton {...meetingProps} context={context} onAssigned={() => navigate('tasks')} />;
  }

  function content() {
    switch (active) {
      case 'profile':
        return view === 'tasks' ? <>
          {back('profile', 'Back to profile')}
          <Section title="Student tasks"><CounselorTasksPanel {...scope} taskId={params.get('taskId')} /></Section>
        </> : <ProfileDetailTab userId={userId} />;
      case 'colleges':
        return <CollegeList userId={userId} action={(row, school) => followUp({
          type: 'college', school: school === 'University name unavailable' ? 'this university' : school,
          major: row.program?.programName || row.major, deadline: row.deadline,
        })} />;
      case 'programs':
        if (programs.isError) return <Button onClick={() => programs.refetch()}>Retry loading programs</Button>;
        if (assignments.isLoading || ielts.isLoading) return <LoaderBlock minHeight={160} />;
        return <>
          {assignments.isError && <Button onClick={() => assignments.refetch()}>Retry loading academic enrollments</Button>}
          {ielts.isError && <Button onClick={() => ielts.refetch()}>Retry loading IELTS activity</Button>}
          {isProgramView(view) ? <>
            {back('programs', 'All programs')}
            {selected ? <>
              <div className="cc-program-heading">
                <h2>{selected.name}</h2>
                <CcPill variant={selected.status === 'Involved' ? 'success' : selected.status === 'Available' ? 'info' : 'neutral'}>
                  {selected.status}
                </CcPill>
                {selected.status === 'Involved' && (view === 'program-sat' || view === 'program-ielts'
                  ? followUp({ type: 'test', exam: view === 'program-sat' ? 'SAT' : 'IELTS' })
                  : followUp({ type: 'program', name: selected.name }))}
              </div>
              {selected.academicCode && <AcademicDetails {...scope} program={selected.academicCode}
                summaryOnly={view === 'full-support' && !!summary?.fullSupport} />}
              {programDetail}
              {!programDetail && !selected.academicCode && selected.status !== 'Unknown' &&
                <EmptyState>{selected.status === 'Available' ? selected.name + ' is available through this school. No coursework has started yet.'
                  : studentName + ' has no active ' + selected.name + ' enrollment.'}</EmptyState>}
            </> : !assignments.isError && !ielts.isError && <EmptyState>No current activity for this program</EmptyState>}
          </> : <OverviewTab {...scope} schoolMeetings={schoolMeetings} schoolOnly={schoolOnly} profile={profile} programs={summary} displayRows={rows}
            assignmentsError={assignments.isError || ielts.isError} onOpenTab={navigate} />}
        </>;
      case 'mentor':
        return <>
          {!schoolOnly && <Section title="Assigned mentors">
            {assignments.isError ? <Button onClick={() => assignments.refetch()}>Retry loading mentors</Button>
              : !assignmentsData ? <LoaderBlock minHeight={56} size={32} />
              : assignmentsData.mentors.length === 0 ? <EmptyState icon={<UserRound size={20} />}>No mentor assigned yet</EmptyState>
              : assignmentsData.mentors.map(mentor => (
                <div className="cc-detail-row" key={mentor.id}>
                  <CcAvatar name={mentor.name} src={mentor.photoUrl} size={42} />
                  <div className="cc-detail-copy">
                    <strong>{mentor.name}</strong>
                    {mentor.assignments.map((a) => <span key={a.program}>
                      {prettify(a.program)}{a.roles.length ? ' · ' + a.roles.map(prettify).join(', ') : ''}
                    </span>)}
                  </div>
                  <CcPill>{mentor.lessonsHeld} {mentor.lessonsHeld === 1 ? 'lesson' : 'lessons'}</CcPill>
                  {followUp({ type: 'mentor', name: mentor.name })}
                </div>
              ))}
          </Section>}
          <div className="cc-profile-card"><CounselorMeetings {...meetingProps} /></div>
          {showSessions && <Section title={schoolOnly ? 'Other sessions' : 'Mentor sessions'}><SessionsTab studentUserId={userId} /></Section>}
        </>;
      case 'tests':
        return <>
          <div className="cc-program-heading">
            <div className="cc-detail-switch" role="group" aria-label="Test preparation">
              {['sat', 'ielts'].map(exam => <button type="button" key={exam}
                aria-pressed={(view === 'ielts' ? 'ielts' : 'sat') === exam}
                onClick={() => navigate(exam)}>{exam.toUpperCase()}</button>)}
            </div>
            {followUp({ type: 'test', exam: view === 'ielts' ? 'IELTS' : 'SAT' })}
          </div>
          {view === 'ielts' ? <IeltsPrepTab {...scope} showDemoLabel={demoLabels === 'visible'} /> : <SatPrepTab {...scope} />}
        </>;
      case 'essays':
        return <Essays {...meetingProps} />;
      case 'documents':
        return <>
          <div className="cc-program-heading">{followUp({ type: 'document' })}</div>
          <Documents {...meetingProps} />
        </>;
      case 'report':
        return <StudentReport {...meetingProps} school={displaySchool} demoLabels={demoLabels} />;
    }
  }

  return (
    <div className="cc-profile">
      {params.get('from') === 'reviews' ? <Link className="cc-profile-back" to={'/counselor-console/reviews?org=' + encodeURIComponent(orgId)}>
        <ArrowLeft size={15} /> Review inbox
      </Link> : <BackLink />}
      <CcPageHead
        eyebrow="Student"
        orgName={displaySchool}
        title={studentName}
        actions={<>
          <MessageButton userId={userId} />
          <AssignTaskButton {...meetingProps} onAssigned={() => navigate('tasks')} />
          <ScheduleSessionButton {...meetingProps} />
        </>}
        meta={<>
          {handle && <span className="cc-profile-headmeta-item">@{handle}</span>}
          {studentEmail && studentName !== studentEmail && <span className="cc-profile-headmeta-item">
            <Mail size={13} /> {studentEmail}
          </span>}
          {graduationYear && <span className="cc-profile-headmeta-item">
            <GraduationCap size={13} /> Class of {graduationYear}{curriculum ? ` · ${curriculum}` : ''}
          </span>}
          {demoLabels === 'visible' && <CcPill variant="warning">
            {aliases ? 'Fictional sample data' : 'Demo student · Fictional sample data'}
          </CcPill>}
          {profileStatus && <CcPill variant={PROFILE_STATUS_PILL[profileStatus] ?? 'neutral'}>
            {prettify(profileStatus)}
          </CcPill>}
        </>}
      />
      <div className="cc-stat-grid cc-student-stats">
        <CcStat icon={<GraduationCap size={15} />} label="College list" value={data.stats.totalApplications}
          onClick={() => navigate('colleges')} />
        <CcStat icon={<CheckCircle2 size={15} />} label="Open tasks" value={openTasks ?? '—'}
          meta={taskCount != null ? `${taskCount} total` : undefined} cta="All tasks" onClick={() => navigate('tasks')} />
        <CcStat icon={<FileText size={15} />} label="Essays" value={data.stats.totalEssays}
          onClick={() => navigate('essays')} />
        <CcStat icon={<Files size={15} />} label="Documents" value={data.stats.totalDocuments}
          onClick={() => navigate('documents')} />
      </div>
      <nav ref={navigation} className="cc-detail-nav" aria-label="Student details">
        <select aria-label="Student section" value={view === 'tasks' ? 'tasks' : active}
          onChange={event => navigate(event.target.value)}>
          {visibleSections.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          <option value="tasks">Student tasks</option>
        </select>
        {visibleSections.map(([key, label]) => <button key={key} type="button"
          aria-current={key === active ? 'page' : undefined}
          onClick={() => navigate(key)}>{label}</button>)}
      </nav>
      <div className="cc-detail-body" data-section={active}>
        <Suspense fallback={<TabFallback />}>{content()}</Suspense>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/counselor-console/students" className="cc-profile-back">
      <ArrowLeft size={15} /> Back to students
    </Link>
  );
}

function bestProgramProgress(
  p?: StudentProgramsResponse,
): { progress: number; name: string } | null {
  if (!p) return null;
  const entries: { progress: number; name: string }[] = [];
  if (p.admissions) entries.push({ progress: p.admissions.progress, name: 'Admissions' });
  if (p.sat) entries.push({ progress: p.sat.lessonsProgress, name: 'SAT' });
  if (p.research) entries.push({ progress: p.research.progress, name: 'Research Prep' });
  if (p.fullSupport)
    entries.push({ progress: p.fullSupport.milestones.progress, name: 'Full Support' });
  if (entries.length === 0) return null;
  return entries.reduce((a, b) => (b.progress > a.progress ? b : a));
}

const INACTIVE_DAYS_THRESHOLD = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

function programIcon(program: string, size = 15) {
  switch (program) {
    case 'Full Support':
      return <LifeBuoy size={size} />;
    case 'Early Admissions':
    case 'Admissions':
      return <GraduationCap size={size} />;
    case 'IELTS':
    case 'SAT':
      return <Target size={size} />;
    case 'Research Prep':
      return <FlaskConical size={size} />;
    case 'Major Match':
      return <Compass size={size} />;
    default:
      return <Users size={size} />;
  }
}

function formatDateTime(d: Date): string {
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Coarse relative label; falls back to an absolute date past ~4 weeks. */
function relativeDate(d: Date, now = Date.now()): string {
  const diff = now - d.getTime();
  const days = Math.round(diff / DAY_MS);
  if (diff < 0) {
    const ahead = Math.abs(days);
    if (ahead === 0) return 'Today';
    if (ahead === 1) return 'Tomorrow';
    return `In ${ahead} days`;
  }
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) {
    const w = Math.floor(days / 7);
    return `${w} week${w > 1 ? 's' : ''} ago`;
  }
  return formatDate(d.toISOString());
}

interface FeedItem {
  id: string;
  date: Date;
  program: string;
  title: string;
  meta?: string;
}

interface AttentionSignal {
  reason: string;
  detail: string;
}

interface OverviewTabProps {
  schoolMeetings?: OrgMeeting[];
  schoolOnly: boolean;
  orgId: string | null;
  userId: string;
  profile?: StudentProfile | null;
  programs?: StudentProgramsResponse;
  displayRows: ReturnType<typeof studentProgramRows>;
  assignmentsError: boolean;
  onOpenTab: (key: string) => void;
}

function OverviewTab({
  schoolMeetings,
  schoolOnly,
  orgId,
  userId,
  profile,
  programs,
  displayRows,
  assignmentsError,
  onOpenTab,
}: OverviewTabProps) {
  const canScope = !!orgId && !!userId;

  // Per-program detail is fetched ONLY for programs the student is enrolled in,
  // and shares its cache entry with the matching program tab — so opening that
  // tab afterwards is instant rather than a second round-trip.
  const {
    data: fullSupport,
    isLoading: fsLoading,
    isError: fsError,
  } = useGetStudentFullSupportDetailQuery(
    { orgId: orgId ?? '', userId },
    { skip: !canScope || !programs?.fullSupport },
  );

  const {
    data: satDetail,
    isLoading: satLoading,
    isError: satError,
  } = useGetStudentSatDetailQuery(
    { orgId: orgId ?? '', userId },
    { skip: !canScope || !programs?.sat },
  );

  const {
    data: research,
    isLoading: researchLoading,
    isError: researchError,
  } = useGetStudentResearchDetailQuery(
    { orgId: orgId ?? '', userId },
    { skip: !canScope || !programs?.research },
  );

  const {
    data: bookingsRes,
    isLoading: bookingsLoading,
    isError: bookingsError,
  } = useGetStudentJourneyMentorBookingsQuery(userId, { skip: !userId });

  const {
    data: tasksRes,
    isLoading: tasksLoading,
    isError: tasksError,
  } = useGetStudentJourneyTasksQuery(userId, { skip: !userId });

  // ── Feed ──────────────────────────────────────────────────────────────────
  // Only sources that carry a real timestamp make it in. Mentor tasks are
  // deliberately absent: the task payload has a deadline but no submitted/
  // reviewed timestamp, so they cannot be placed on a timeline honestly.
  const feed = useMemo<FeedItem[]>(() => {
    const now = Date.now();
    const out: FeedItem[] = [];

    for (const s of fullSupport?.sessions ?? []) {
      const date = new Date(s.dateTime);
      if (Number.isNaN(date.getTime()) || date.getTime() > now) continue;
      out.push({
        id: `fs-${s.id}`,
        date,
        program: 'Full Support',
        title: s.description?.trim() || 'Full Support session',
        meta: s.done ? 'Session completed' : 'Session logged',
      });
    }

    for (const b of (bookingsRes?.data ?? []) as any[]) {
      const date = new Date(b?.date);
      if (Number.isNaN(date.getTime()) || date.getTime() > now) continue;
      if (b?.cancelStatus) continue;
      const mentorName = b?.mentor?.profile?.name as string | undefined;
      out.push({
        id: `booking-${b?.id}`,
        date,
        program: 'Mentor session',
        title: mentorName ? `Mentor session with ${mentorName}` : 'Mentor session',
        meta: 'Past booking',
      });
    }

    for (const sub of research?.submissions ?? []) {
      const date = new Date(sub.submittedAt);
      if (Number.isNaN(date.getTime())) continue;
      out.push({
        id: `research-${sub.id}`,
        date,
        program: 'Research Prep',
        title: `Submitted Week ${sub.weekNumber}: ${sub.weekTitle}`,
        meta: prettify(sub.status),
      });
    }

    for (const s of satDetail?.recentSessions ?? []) {
      const date = new Date(s.completedAt);
      if (Number.isNaN(date.getTime())) continue;
      // estimatedScore is a 200–800 PER-SECTION score — never a composite.
      const score =
        s.estimatedScore != null ? ` · Est. ${s.estimatedScore} section score` : '';
      out.push({
        id: `sat-${s.id}`,
        date,
        program: 'SAT',
        title: s.title || `SAT ${prettify(s.mode)}`,
        meta: `${s.correctQ}/${s.totalQ} correct${score}`,
      });
    }

    return out.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [fullSupport, bookingsRes, research, satDetail]);

  // ── Attention signals ─────────────────────────────────────────────────────
  // Mirrors the org dashboard's needs-attention rules, derived for this one
  // student from the data already on the page.
  const overdueTasks = useMemo(() => {
    const today = dayjs().format('YYYY-MM-DD');
    return (tasksRes?.data ?? []).filter((t) => {
      // A submission is text OR files — the student app always writes text, but
      // counting files too keeps us from telling a counselor "nothing submitted"
      // when the student uploaded their work.
      const submitted = !!t.submissionText?.trim() || !!t.submissionFileUrls?.length;
      if (submitted) return false;
      if (!t.deadline) return false;
      return t.status === 'assigned' && t.deadline < today;
    }).length;
  }, [tasksRes]);

  const bestProgram = bestProgramProgress(programs);
  const progress = bestProgram?.progress ?? null;

  // Last activity = the profile timestamp OR the newest real event in the feed,
  // whichever is later. `lastWatchedAt` is deliberately not used: it is
  // fabricated as `now` for students with no course progress rows.
  const lastActive = useMemo(() => {
    const candidates: number[] = [];
    const p = profile?.lastActiveAt ? new Date(profile.lastActiveAt).getTime() : NaN;
    if (!Number.isNaN(p)) candidates.push(p);
    if (feed[0]) candidates.push(feed[0].date.getTime());
    if (candidates.length === 0) return null;
    return new Date(Math.max(...candidates));
  }, [profile, feed]);

  const signalsLoading =
    (tasksLoading && !tasksRes) ||
    (fsLoading && !fullSupport) ||
    (satLoading && !satDetail) ||
    (researchLoading && !research) ||
    (bookingsLoading && !bookingsRes);

  const signals = useMemo<AttentionSignal[]>(() => {
    const out: AttentionSignal[] = [];
    const inactiveDays = lastActive
      ? Math.floor((Date.now() - lastActive.getTime()) / DAY_MS)
      : null;
    const enrolled = displayRows.some(row => row.status === 'Involved');

    // NEVER claim "Never signed in" here. This page has no sign-in signal at
    // all: it infers activity from `user_daily_activity` and
    // `studentProfile.lastActiveAt`, both of which are sparse and frequently
    // null for people who are demonstrably using the product. The backend
    // makes this claim only when membership status is INVITED (see
    // org-students.service.ts), which is the one trustworthy signal, and this
    // page does not have it. Inferring it from missing rows told counselors a
    // signed-in student had never logged in.
    if (!enrolled && !assignmentsError) {
      out.push({
        reason: 'Not enrolled in a program',
        detail:
          'Nothing to track yet. Enrol them in a program to see progress here.',
      });
    } else if (progress === 0 && !programs?.sat?.questionsAttempted && !displayRows.some(row => row.tab === 'program-ielts')) {
      out.push({
        reason: 'Hasn’t started any coursework',
        detail: 'Enrolled, but no program shows any progress yet.',
      });
    } else if (inactiveDays !== null && inactiveDays >= INACTIVE_DAYS_THRESHOLD) {
      out.push({
        reason: `No activity in ${inactiveDays} days`,
        detail: `Last seen ${formatDate(lastActive!.toISOString())}.`,
      });
    }

    if (overdueTasks > 0) {
      out.push({
        reason: `${overdueTasks} overdue task${overdueTasks > 1 ? 's' : ''}`,
        detail: 'Past the deadline with nothing submitted.',
      });
    }
    return out;
  }, [lastActive, progress, displayRows, assignmentsError, programs?.sat?.questionsAttempted, overdueTasks]);

  // ── Support: assigned mentor + next session ───────────────────────────────
  const nextSession = useMemo<FeedItem | null>(() => {
    const now = Date.now();
    const upcoming: FeedItem[] = [];
    for (const meeting of splitMeetings(schoolMeetings ?? [], now).upcoming) {
      const slot = confirmedSlot(meeting);
      if (!slot || Date.parse(slot.startsAt) <= now) continue;
      upcoming.push({
        id: 'school-' + meeting.id,
        date: new Date(slot.startsAt),
        program: usesSchoolAliases(meeting.studentUserId) ? schoolLabel(meeting.counselorName) : meeting.counselorName,
        title: meeting.title,
      });
    }

    for (const s of fullSupport?.sessions ?? []) {
      const date = new Date(s.dateTime);
      if (Number.isNaN(date.getTime()) || date.getTime() <= now || s.done) continue;
      upcoming.push({
        id: `next-fs-${s.id}`,
        date,
        program: 'Full Support',
        title: s.description?.trim() || 'Full Support session',
      });
    }
    for (const b of (bookingsRes?.data ?? []) as any[]) {
      const date = new Date(b?.date);
      if (Number.isNaN(date.getTime()) || date.getTime() <= now) continue;
      if (b?.cancelStatus) continue;
      const mentorName = b?.mentor?.profile?.name as string | undefined;
      upcoming.push({
        id: `next-booking-${b?.id}`,
        date,
        program: 'Mentor session',
        title: mentorName ? `With ${mentorName}` : 'Mentor session',
      });
    }
    upcoming.sort((a, b) => a.date.getTime() - b.date.getTime());
    return upcoming[0] ?? null;
  }, [fullSupport, bookingsRes, schoolMeetings]);

  const feedError = fsError || satError || researchError || bookingsError;
  const feedLoading =
    (fsLoading && !fullSupport) ||
    (satLoading && !satDetail) ||
    (researchLoading && !research) ||
    (bookingsLoading && !bookingsRes);

  return (
    <div className="cc-profile-overview">
      {/* 1. Needs-attention banner */}
      {signalsLoading ? (
        <div className="cc-attention cc-attention--loading">
          <LoaderBlock minHeight={56} size={32} />
        </div>
      ) : (tasksError || assignmentsError || feedError) && signals.length === 0 ? (
        <div className="cc-attention cc-attention--unknown">
          <span className="cc-attention-ico">
            <AlertTriangle size={18} />
          </span>
          <div className="cc-attention-body">
            <div className="cc-attention-eyebrow">Attention</div>
            <h2 className="cc-attention-headline">Couldn’t check for flags</h2>
            <p className="cc-attention-detail">
              Some of this student’s data failed to load, so this banner may be
              incomplete.
            </p>
          </div>
        </div>
      ) : signals.length > 0 ? (
        <div className="cc-attention cc-attention--warn">
          <span className="cc-attention-ico">
            <AlertTriangle size={18} />
          </span>
          <div className="cc-attention-body">
            <div className="cc-attention-eyebrow">Needs attention</div>
            <h2 className="cc-attention-headline">{signals[0].reason}</h2>
            <p className="cc-attention-detail">{signals[0].detail}</p>
            {signals.length > 1 && (
              <div className="cc-attention-extra">
                {signals.slice(1).map((s) => (
                  <CcPill key={s.reason} variant="warning">
                    {s.reason}
                  </CcPill>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Program snapshot */}
      <Section title="Programs involved">
        <ul className="cc-snapshot">
            {displayRows.map((row) => {
              const tab = row.tab;
              const color = CC_PROGRAM_COLOR[row.name] ?? CC_OTHER;
              return (
                <li key={tab}>
                  <button
                    type="button"
                    className="cc-snapshot-row"
                    onClick={() => onOpenTab(tab)}
                  >
                    <span
                      className="cc-snapshot-ico"
                      style={{ color, background: `${color}1f` }}
                    >
                      {programIcon(row.name)}
                    </span>
                    <span className="cc-snapshot-text">
                      {/* Colour is never the only signal — the program is always
                          named, for CVD readers and everyone else. */}
                      <span className="cc-snapshot-name">{row.name}</span>
                      {row.meta && <span className="cc-snapshot-meta">{row.meta}</span>}
                    </span>
                    {row.progress != null ? (
                      <span className="cc-snapshot-progress">
                        <span className="cc-snapshot-pct">
                          {Math.round(row.progress)}%
                        </span>
                        <span className="cc-snapshot-track">
                          <span
                            className="cc-snapshot-fill"
                            style={{
                              width: `${Math.min(100, Math.max(0, row.progress))}%`,
                              background: color,
                            }}
                          />
                        </span>
                      </span>
                    ) : (
                      <CcPill variant={row.status === 'Involved' ? 'success' : row.status === 'Available' ? 'info' : 'neutral'}>
                        {row.status}
                      </CcPill>
                    )}
                    <ChevronRight size={15} className="cc-snapshot-chev" />
                  </button>
                </li>
              );
            })}
          </ul>
      </Section>

      <div className="cc-profile-overview-cols">
        {/* 2. Activity feed */}
        <Section title="Recent activity">
          {feedLoading ? (
            <LoaderBlock minHeight={140} size={40} />
          ) : feedError && feed.length === 0 ? (
            <CcEmpty tone="danger"
              title="Couldn’t load activity"
              text="This student’s sessions and submissions failed to load."
            />
          ) : feed.length === 0 ? (
            <EmptyState>
              No recent sessions or submissions recorded.
            </EmptyState>
          ) : (
            <>
              <ol className="cc-feed">
                {feed.slice(0, 8).map((item) => {
                  const color = CC_PROGRAM_COLOR[item.program] ?? CC_OTHER;
                  return (
                    <li className="cc-feed-row" key={item.id}>
                      <span
                        className="cc-feed-ico"
                        style={{ color, background: `${color}1f` }}
                      >
                        {programIcon(item.program, 14)}
                      </span>
                      <span className="cc-feed-body">
                        <span className="cc-feed-title">{item.title}</span>
                        <span className="cc-feed-meta">
                          {item.program}
                          {item.meta ? ` · ${item.meta}` : ''}
                        </span>
                      </span>
                      <time
                        className="cc-feed-date"
                        dateTime={item.date.toISOString()}
                        title={formatDateTime(item.date)}
                      >
                        {relativeDate(item.date)}
                      </time>
                    </li>
                  );
                })}
              </ol>
              {feed.length > 8 && (
                <p className="cc-feed-more">
                  Showing the 8 most recent of {feed.length} events.
                </p>
              )}
            </>
          )}
        </Section>

        {/* Support: assigned mentor + next session */}
        <Section title="Support">
          {feedLoading ? (
            <LoaderBlock minHeight={110} size={40} />
          ) : (
            <div className="cc-support">
              <button className="cc-detail-link" onClick={() => onOpenTab('mentor')}>
                {schoolOnly ? 'View counselor sessions' : 'View mentors and sessions'} <ChevronRight size={15} />
              </button>

              <div className="cc-support-block">
                <div className="cc-support-eyebrow">Next session</div>
                {nextSession ? (
                  <div className="cc-support-next">
                    <span className="cc-support-next-date">
                      {formatDateTime(nextSession.date)}
                    </span>
                    <span className="cc-support-next-meta">
                      <Clock size={12} /> {relativeDate(nextSession.date)} ·{' '}
                      {nextSession.program}
                    </span>
                    <span className="cc-support-next-title">
                      {nextSession.title}
                    </span>
                  </div>
                ) : (
                  <div className="cc-support-none">Nothing scheduled</div>
                )}
              </div>

              {profile?.profileStatus ? (
                <div className="cc-support-block">
                  <div className="cc-support-eyebrow">Profile</div>
                  <div className="cc-support-profile">
                    <CcPill
                      variant={PROFILE_STATUS_PILL[profile.profileStatus] ?? 'neutral'}
                    >
                      {prettify(profile.profileStatus)}
                    </CcPill>
                    <span className="cc-support-profile-pct">
                      {profile?.completionPercentage ?? 0}% complete
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}


// ── Message button: opens a DM with the student ──────────────────────────────
// Reuses the app's existing counselor↔student chat: `find-or-create-counselor`
// resolves (or lazily creates) the conversation server-side from the JWT +
// studentId, then the shared ChatModal is opened to the general conversation.
function MessageButton({ userId }: { userId: string }) {
  const [findOrCreate, { isLoading }] =
    useFindOrCreateCounselorConversationMutation();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const handleClick = async () => {
    // Reuse the resolved conversation on subsequent opens.
    if (conversationId) {
      setOpen(true);
      return;
    }
    try {
      const res = await findOrCreate({ studentId: userId }).unwrap();
      const id = res?.conversation?.id ?? null;
      if (!id) {
        message.error('Could not open the conversation.');
        return;
      }
      setConversationId(id);
      setOpen(true);
    } catch {
      message.error('Could not start a conversation with this student.');
    }
  };

  return (
    <>
      <Button
        loading={isLoading}
        onClick={handleClick}
        icon={<MessageCircle size={15} />}
      >
        Message
      </Button>
      {conversationId && (
        <ChatModal
          conversationId={conversationId}
          open={open}
          onClose={() => setOpen(false)}
          openToGeneralConversation
          onConversationChange={(id) => setConversationId(id)}
        />
      )}
    </>
  );
}

type AssignTaskProps = {
  userId: string;
  studentName: string;
  orgId: string;
  onAssigned: () => void;
  context?: CoachingTask;
};

function AssignTaskButton(props: AssignTaskProps) {
  const [open, setOpen] = useState(false);
  const { context } = props;
  return <>
    <Button icon={<Plus size={15} />} onClick={() => setOpen(true)}>
      {context ? coachingTask(context).label : 'Assign a task'}
    </Button>
    {open && <TaskDialog {...props} close={() => setOpen(false)} />}
  </>;
}

function TaskDialog({
  onAssigned, userId, studentName, orgId, context, close,
}: AssignTaskProps & { close: () => void }) {
  const [assignTask, { isLoading }] = useAssignStudentTaskMutation();
  const [form] = Form.useForm<{
    title: string;
    description?: string;
    target?: number;
    documentName?: string;
    dueDate?: dayjs.Dayjs;
  }>();
  const preset = context && coachingTask(context);
  const exam = context?.type === 'test' ? context.exam : null;
  const target = exam && scoreTargets[exam];

  const firstName =
    studentName && studentName !== 'Student'
      ? studentName.split(' ')[0]
      : 'this student';

  const handleSubmit = async () => {
    if (!orgId || isLoading) return;
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return; // validation errors are surfaced inline by the form
    }
    try {
      await assignTask({
        orgId,
        userId,
        title: values.title.trim(),
        description: coachingInstructions(context, values),
        dueDate: values.dueDate ? values.dueDate.format('YYYY-MM-DD') + 'T00:00:00.000Z' : undefined,
      }).unwrap();
      message.success('Task assigned');
      close();
      onAssigned();
    } catch (error) {
      const status = (error as { status?: unknown } | null)?.status;
      message.error(
        status === 403
          ? 'Task not assigned. Check that you have organization access and that this student is an active member.'
          : 'Could not confirm the assignment. Refresh the task list before trying again.',
      );
    }
  };

  return (
      <Modal
        title={`Assign a task to ${firstName}`}
        open
        onOk={handleSubmit}
        onCancel={() => { if (!isLoading) close(); }}
        okText="Assign task"
        confirmLoading={isLoading}
        okButtonProps={{ className: 'cc-profile-action-btn' }}
        cancelButtonProps={{ disabled: isLoading }}
      >
        <Form form={form} layout="vertical" requiredMark={false} disabled={isLoading} initialValues={preset}>
          <Form.Item
            name="title"
            label="Title"
            rules={[
              { required: true, whitespace: true, message: 'Give the task a title' },
              { max: 160, message: 'Keep the title under 160 characters' },
            ]}
          >
            <Input placeholder="e.g. Finalize Common App personal statement" />
          </Form.Item>
          {exam && target && <Form.Item name="target" label={target.label}
            extra="The target is included in this task. The student’s profile stays unchanged."
            rules={[
              { required: true, message: 'Enter a target for the student' },
              { validator: (_, value) => value == null || validTarget(exam, value) ? Promise.resolve()
                : Promise.reject(new Error(`Use ${target.min} to ${target.max} in steps of ${target.step}`)) },
            ]}>
            <InputNumber step={target.step} placeholder={target.example} style={{ width: '100%' }} />
          </Form.Item>}
          {context?.type === 'document' && <Form.Item name="documentName" label="Document to request"
            rules={[{ required: true, whitespace: true, message: 'Enter the document name' }]}>
            <Input maxLength={160} placeholder="e.g. Latest school transcript" />
          </Form.Item>}
          <Form.Item name="description" label="Description">
            <Input.TextArea
              rows={3}
              maxLength={1000}
              placeholder="Optional details or context for the student…"
            />
          </Form.Item>
          <Form.Item name="dueDate" label="Due date"
            rules={context ? [{ required: true, message: 'Choose a due date' }] : []}>
            <DatePicker
              style={{ width: '100%' }}
              format="MMM D, YYYY"
              disabledDate={(d) => d && d < dayjs().startOf('day')}
            />
          </Form.Item>
        </Form>
      </Modal>
  );
}
