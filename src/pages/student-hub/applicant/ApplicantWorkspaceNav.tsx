import { useVisiblePollingInterval } from 'src/hooks/useVisiblePollingInterval';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { universityApi } from 'src/app/services/universities';
import {
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  Circle,
  ClipboardList,
  Compass,
  CreditCard,
  FileText,
  FlaskConical,
  Gift,
  GraduationCap,
  Headphones,
  Heart,
  House,
  Layers,
  LayoutDashboard,
  List,
  ListChecks,
  Lock,
  Mail,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  PenLine,
  Rss,
  Search,
  Shield,
  Sparkle,
  Star,
  Target,
  Trophy,
  User,
  UserCheck,
  UserPlus,
  Users,
  Bell,
  Signpost,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGetMyMentoringProgramsQuery } from 'src/app/services/studentProgramsApi';
import {
  ACCOUNT_SETTINGS_PATH,
  EXPERIENCE_SETTINGS_PATH,
  MEMBERSHIP_BILLING_PATH,
  REFERRALS_SETTINGS_PATH,
  SCHOOL_SETTINGS_PATH,
  canSwitchExperience,
  settingsSection,
} from 'src/lib/accountNavigation';
import { applicantLinks, isOverviewLocation } from 'src/lib/applicantWorkspace';
import { useJourneyExperience } from 'src/contexts/JourneyExperienceContext';
import { useSchoolCounselor } from './SchoolCounselor';
import { canShowSchoolCounselor, programNavigation } from '../my-programs/programModel';
import OrgMembershipSidebar from '../components/OrgMembershipSidebar';
import { applicantDegree } from './applicantOverviewModel';
import { useApplicantOverview } from './ApplicantOverviewContext';
import { useTypedSelector } from 'src/app/store';
import { useCanUseSatPrep } from 'src/lib/satPrepAccess';
import { salesMailto } from '../full-support/fullSupportSales';
import { expandWorkspacePanel, PANEL_OPENS_FOR } from './applicantNavState';
import './applicantNavigation.scss';

type IconComponent = LucideIcon;

type NavLinkItem = {
  key: string;
  label: string;
  to: string;
  /** Opens outside the app (mailto:, https:) instead of routing. */
  href?: string;
  Icon: IconComponent;
  active: boolean;
  locked?: boolean;
  meta?: ReactNode;
};
type NavGroup = { key: string; label: string; links: NavLinkItem[] };
export type NavSection = {
  key: string;
  label: string;
  railLabel: string;
  /** Shorter label for the phone tab bar. */
  phoneLabel?: string;
  subtitle: string;
  RailIcon: IconComponent;
  to: string;
  groups: NavGroup[];
  bottom?: boolean;
  /** Left out of the phone tab bar; reachable from the header menu or the Home page. */
  phoneHidden?: boolean;
  /** Pages in this area use the full width (no section panel). */
  hidePanel?: boolean;
  /** Label the group even when it is the only one (Full Support). */
  groupLabels?: boolean;
  /** Content between the panel header and the links (e.g. the student card). */
  card?: ReactNode;
};

function useNavSections() {
  const { currentData: data } = useApplicantOverview();
  const { isCommunityEnrolled, isEntitlementLoading } = useJourneyExperience();
  const communityLocked = !isEntitlementLoading && !isCommunityEnrolled;
  const programs = useGetMyMentoringProgramsQuery(undefined, {
    pollingInterval: useVisiblePollingInterval(30000),
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  });
  const programNav = programNavigation(programs.currentData?.data.programs ?? []);
  const account = useTypedSelector((state) => state.auth.profile);
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const current = new URLSearchParams(search);
  const degree = applicantDegree(data?.profile?.targetDegree);

  const matches = (to: string, nested = false) => {
    const [path, query] = to.split('?');
    if (pathname !== path) return nested && pathname.startsWith(`${path}/`);
    return Array.from(new URLSearchParams(query)).every(([key, value]) => current.get(key) === value);
  };
  const settingsTab = current.get('target') === 'settings' ? settingsSection(current.get('tab')) : null;
  // ProfilePage opens Personal when the link has no tab.
  const profileTab = current.get('section') === 'others' && current.get('target') === 'profile'
    ? current.get('tab') ?? 'personal'
    : null;
  const taskSource = current.get('source') ?? (current.get('mentorTask') ? 'assigned' : 'all');
  const taskStatus = current.get('status') ?? 'open';
  const onTasks = pathname === applicantLinks.tasks;
  const locked = (on: boolean) => on && communityLocked;
  // Same rule as the SAT route gate: testers and admins have SAT without Community.
  const canUseSat = useCanUseSatPrep(account?.managementRole as string | undefined, account?.email);
  const count = (value: number | undefined, accent = false) =>
    value ? <span className={`applicant-section-panel-meta${accent ? ' is-accent' : ''}`}>{value}</span> : undefined;
  const applications = data?.applications.state === 'ready' ? data.applications.data.total : undefined;
  const completion = data?.profile?.completionPercentage;
  const notificationsPath = '/student-hub?section=account&target=settings&tab=notifications';

  const applicationLinks: NavLinkItem[] = degree === 'master'
    ? [
        { key: 'exploreDirection', label: t('applicant.exploreDirection'), to: applicantLinks.studyDirection, Icon: Signpost, active: matches(applicantLinks.studyDirection, true) },
        { key: 'explorePrograms', label: t('applicant.explorePrograms'), to: applicantLinks.universities, Icon: Search, active: matches(applicantLinks.universities, true) },
        { key: 'shortlist', label: t('applicant.applicationList'), to: applicantLinks.applications, Icon: List, active: matches(applicantLinks.applications, true), meta: count(applications, matches(applicantLinks.applications, true)) },
        { key: 'essays', label: t('applicant.essays'), to: applicantLinks.essays, Icon: PenLine, active: matches(applicantLinks.essays, true) },
        { key: 'documents', label: t('applicant.documents'), to: applicantLinks.documents, Icon: FileText, active: matches(applicantLinks.documents, true) },
      ]
    : [
        { key: 'majorMatch', label: t('applicant.majorMatch'), to: applicantLinks.majorMatch, Icon: Sparkle, active: matches(applicantLinks.majorMatch, true) },
        { key: 'findUniversities', label: t('applicant.findUniversities'), to: applicantLinks.universities, Icon: Search, active: matches(applicantLinks.universities, true) },
        { key: 'collegeList', label: t('applicant.applicationList'), to: applicantLinks.applications, Icon: List, active: matches(applicantLinks.applications, true), meta: count(applications, matches(applicantLinks.applications, true)) },
        { key: 'essays', label: t('applicant.essays'), to: applicantLinks.essays, Icon: PenLine, active: matches(applicantLinks.essays, true) },
        { key: 'documents', label: t('applicant.documents'), to: applicantLinks.documents, Icon: FileText, active: matches(applicantLinks.documents, true) },
      ];

  const learningLinks: NavLinkItem[] = [
    { key: 'myProgress', label: t('applicant.myLearning', 'My learning'), to: applicantLinks.learning, Icon: Target, active: matches(applicantLinks.learning) || matches(applicantLinks.sessions, true) },
    { key: 'admissions', label: t('applicant.admissions'), to: applicantLinks.admissions, Icon: GraduationCap, active: matches(applicantLinks.admissions), locked: locked(true) },
    { key: 'researchPrep', label: t('applicant.researchPrepShort'), to: '/student-hub/research-prep', Icon: FlaskConical, active: matches('/student-hub/research-prep', true) || current.get('section') === 'research-program', locked: locked(true) },
    ...(degree === 'master'
      ? []
      : [{ key: 'satTestPrep', label: t('applicant.satTestPrep'), to: applicantLinks.satCourse, Icon: Target, active: matches(applicantLinks.satCourse) || matches(applicantLinks.satPrep, true), locked: locked(!canUseSat) }]),
    { key: 'ieltsTestPrep', label: t('applicant.ieltsTestPrep'), to: '/student-hub/ielts-prep', Icon: Headphones, active: matches('/student-hub/ielts-prep', true) },
  ];

  const fullSupportActive = pathname === '/student-hub/full-support' || current.get('target') === 'full-support';
  const programsActive = pathname === '/student-hub/my-programs';
  const fullSupportEnrolled = (programs.currentData?.data.programs ?? []).some((p) => p.program === 'full_support' && (p.state === 'active' || p.state === 'scheduled'));
  const { counselor } = useSchoolCounselor();
  const schoolSupport = counselor && programs.currentData?.data.programs.some(p => p.program === 'full_support' && canShowSchoolCounselor(p));

  const sections: NavSection[] = [
    {
      key: 'overview',
      hidePanel: true,
      phoneLabel: t('applicant.nav.home', 'Home'),
      label: t('applicant.overview'),
      railLabel: t('applicant.overview'),
      subtitle: degree === 'master'
        ? t('applicant.nav.masterWorkspace', 'Master’s workspace')
        : t('applicant.nav.bachelorWorkspace', 'Bachelor’s workspace'),
      RailIcon: House,
      to: applicantLinks.overview,
      groups: [{
        key: 'overview',
        label: t('applicant.overview'),
        links: [
          { key: 'dashboard', label: t('applicant.nav.dashboard', 'Dashboard'), to: applicantLinks.overview, Icon: LayoutDashboard, active: isOverviewLocation(pathname, search) },
          { key: 'studyProfile', label: t('applicant.nav.studyProfile', 'Study profile'), to: applicantLinks.profile, Icon: User, active: false, meta: completion !== undefined ? <span className="applicant-section-panel-meta">{completion}%</span> : undefined },
          { key: 'notifications', label: t('applicant.nav.notifications', 'Notifications'), to: notificationsPath, Icon: Bell, active: false },
        ],
      }],
    },
    {
      key: 'application',
      phoneLabel: t('applicant.nav.apply', 'Apply'),
      label: t('applicant.nav.applicationsTitle', 'Applications'),
      railLabel: t('applicant.nav.applicationsTitle', 'Applications'),
      subtitle: '',
      RailIcon: ClipboardList,
      to: applicationLinks[0].to,
      groups: [{ key: 'application', label: t('applicant.nav.applicationsTitle', 'Applications'), links: applicationLinks }],
    },
    {
      key: 'learning',
      phoneLabel: t('applicant.nav.learning', 'Learning'),
      label: t('applicant.myLearning'),
      railLabel: t('applicant.myLearning'),
      subtitle: t('applicant.nav.learningSubtitle', 'Courses and test prep'),
      RailIcon: GraduationCap,
      to: learningLinks[0].to,
      groups: [{ key: 'learning', label: t('applicant.myLearning'), links: learningLinks }],
    },
    {
      key: 'tasks',
      hidePanel: true,
      label: t('applicant.tasks', 'Tasks'),
      railLabel: t('applicant.tasks', 'Tasks'),
      subtitle: t('applicant.nav.tasksSubtitle', 'Assigned and personal'),
      RailIcon: ListChecks,
      to: applicantLinks.tasks,
      groups: [
        {
          key: 'tasks',
          label: t('applicant.tasks', 'Tasks'),
          links: [
            { key: 'all', label: t('applicant.nav.allTasks', 'All'), to: `${applicantLinks.tasks}?source=all`, Icon: ListChecks, active: onTasks && taskSource === 'all' },
            { key: 'assigned', label: t('applicant.nav.assignedTasks', 'Assigned to you'), to: `${applicantLinks.tasks}?source=assigned`, Icon: UserCheck, active: onTasks && taskSource === 'assigned' },
            { key: 'personal', label: t('applicant.nav.personalTasks', 'Personal'), to: `${applicantLinks.tasks}?source=personal`, Icon: User, active: onTasks && taskSource === 'personal' },
          ],
        },
        {
          key: 'status',
          label: t('applicant.nav.status', 'Status'),
          links: [
            { key: 'open', label: t('applicant.nav.openTasks', 'Open'), to: `${applicantLinks.tasks}?source=${taskSource}&status=open`, Icon: Circle, active: false },
            { key: 'completed', label: t('applicant.nav.completedTasks', 'Completed'), to: `${applicantLinks.tasks}?source=${taskSource}&status=completed`, Icon: Check, active: onTasks && taskStatus === 'completed' },
          ],
        },
      ],
    },
    {
      key: 'fullSupport',
      phoneHidden: true,
      label: t('applicant.nav.fullSupport', 'Full Support'),
      railLabel: t('applicant.nav.fullSupport', 'Full Support'),
      subtitle: schoolSupport ? 'School counseling' : t('applicant.nav.fullSupportSubtitle', '1:1 mentorship program'),
      RailIcon: Heart,
      to: applicantLinks.fullSupport,
      groupLabels: true,
      // Full Support pages carry their own tab bar; a panel would repeat it.
      hidePanel: true,
      card: <StudentCard name={data?.profile?.name || account?.profile?.name || account?.email || ''} degree={data?.profile?.targetDegree ?? null} intakeTerm={data?.profile?.intakeTerm ?? null} intakeYear={data?.profile?.intakeYear ?? null} />,
      groups: [{
        key: 'fullSupport',
        label: t('applicant.nav.fullSupport', 'Full Support'),
        links: [
          // Enrolled: the program's own sections. Not enrolled: how to start.
          ...(fullSupportEnrolled
            ? [{ key: 'fsPrograms', label: t('applicant.nav.yourPrograms', 'Your programs'), to: applicantLinks.fullSupport, Icon: Layers, active: fullSupportActive }]
            : [
                { key: 'fsOverview', label: t('applicant.overview'), to: applicantLinks.fullSupport, Icon: Compass, active: fullSupportActive },
                { key: 'fsContactSales', label: t('applicant.nav.contactSales', 'Contact sales'), to: applicantLinks.fullSupport, href: salesMailto(account?.email), Icon: Mail, active: false },
                { key: 'programs', label: programNav.label, to: programNav.url, Icon: Layers, active: programsActive },
              ]),
        ],
      }],
    },
    {
      key: 'community',
      label: t('applicant.community'),
      railLabel: t('applicant.community'),
      subtitle: communityLocked
        ? t('applicant.nav.communityLocked', 'Free access · read only')
        : t('applicant.nav.communityMember', 'Community member'),
      RailIcon: Users,
      to: applicantLinks.feed,
      groups: [{
        key: 'community',
        label: t('applicant.community'),
        links: [
          { key: 'feed', label: t('applicant.feed'), to: applicantLinks.feed, Icon: Rss, active: matches(applicantLinks.feed), locked: locked(true) },
          { key: 'buddies', label: t('applicant.buddies'), to: applicantLinks.buddies, Icon: UserPlus, active: matches(applicantLinks.buddies), locked: locked(true) },
          { key: 'messages', label: t('applicant.messages'), to: applicantLinks.messages, Icon: MessageCircle, active: matches(applicantLinks.messages), locked: locked(true) },
        ],
      }],
    },
    {
      key: 'billing',
      hidePanel: true,
      bottom: true,
      phoneHidden: true,
      label: t('accountNav.membership', 'Membership & billing'),
      railLabel: t('applicant.nav.billing', 'Billing'),
      subtitle: t('applicant.nav.billingSubtitle', 'Plan and payments'),
      RailIcon: CreditCard,
      to: MEMBERSHIP_BILLING_PATH,
      groups: [{
        key: 'billing',
        label: t('applicant.nav.billing', 'Billing'),
        links: [
          { key: 'plan', label: t('applicant.nav.plan', 'Plan'), to: MEMBERSHIP_BILLING_PATH, Icon: Star, active: settingsTab === 'subscription' },
        ],
      }],
    },
    {
      key: 'settings',
      bottom: true,
      label: t('applicant.nav.settings', 'Settings'),
      railLabel: t('applicant.nav.settings', 'Settings'),
      subtitle: t('applicant.nav.settingsSubtitle', 'Profile and preferences'),
      RailIcon: Settings,
      to: applicantLinks.personal,
      groups: [
        {
          key: 'studentProfile',
          label: t('applicant.nav.studentProfile', 'My student profile'),
          links: [
            { key: 'personal', label: t('applicant.nav.personalProfile', 'Personal profile'), to: applicantLinks.personal, Icon: User, active: profileTab === 'personal' },
            { key: 'academic', label: t('applicant.nav.academicProfile', 'Academic profile'), to: applicantLinks.profile, Icon: BookOpen, active: profileTab === 'academic' },
            { key: 'activities', label: t('applicant.nav.activities', 'Activities & achievements'), to: '/student-hub?section=others&target=profile&tab=activities', Icon: Trophy, active: profileTab === 'activities' },
          ],
        },
        {
          key: 'account',
          label: t('accountNav.account', 'Account'),
          links: [
            { key: 'account', label: t('accountNav.accountConnections', 'Account & connections'), to: ACCOUNT_SETTINGS_PATH, Icon: Shield, active: settingsTab === 'profile' },
            { key: 'school', label: t('studentHub.orgMembership.settingsTitle', 'School & counselors'), to: SCHOOL_SETTINGS_PATH, Icon: Building2, active: settingsTab === 'school' },
            { key: 'notifications', label: t('applicant.nav.notifications', 'Notifications'), to: notificationsPath, Icon: Bell, active: settingsTab === 'notifications' },
            { key: 'referrals', label: t('settings.referrals.tab', 'Referrals'), to: REFERRALS_SETTINGS_PATH, Icon: Gift, active: settingsTab === 'referrals' },
            ...(canSwitchExperience(account?.managementRole as string | undefined)
              ? [{ key: 'experience', label: t('studentHub.settingsMock.experience', 'Experience'), to: EXPERIENCE_SETTINGS_PATH, Icon: Compass, active: settingsTab === 'experience' }]
              : []),
          ],
        },
      ],
    },
  ];

  const hubSection = current.get('section');
  const hubTarget = current.get('target');
  const sectionFromParams: Record<string, string> = {
    'research-program': 'learning',
    'sat-course': 'learning',
    'my-learning': 'learning',
    'admissions-program': 'learning',
    'ai-major-match': 'application',
    feed: 'community',
    buddies: 'community',
    messages: 'community',
    mentors: 'community',
  };
  const sectionActive = (section: NavSection) => {
    if (hubSection && sectionFromParams[hubSection]) return sectionFromParams[hubSection] === section.key;
    if (hubSection === 'others' && hubTarget === 'programs') return section.key === 'fullSupport';
    if (hubSection === 'account' && hubTarget === 'rewards') return section.key === 'settings';
    if (section.key === 'tasks') return onTasks;
    if (section.key === 'settings') return Boolean(profileTab) || (settingsTab !== null && settingsTab !== 'subscription');
    if (section.key === 'billing') return settingsTab === 'subscription';
    return section.groups.some((group) => group.links.some((link) => link.active));
  };
  const active = sections.find(sectionActive) ?? sections[0];
  return { sections, active };
}

/** Student card at the top of the Full Support panel: initial, name, degree and intake. */
function StudentCard({ name, degree, intakeTerm, intakeYear }: { name: string; degree: 'bachelor' | 'master' | null; intakeTerm: string | null; intakeYear: number | null }) {
  const { t } = useTranslation();
  const intake = [intakeTerm, intakeYear].filter(Boolean).join(' ');
  const degreeLabel = degree === 'master'
    ? t('applicant.nav.masterApplicant', 'Master’s applicant')
    : degree === 'bachelor'
      ? t('applicant.nav.bachelorApplicant', 'Bachelor’s applicant')
      : t('applicant.nav.applicant', 'Applicant');
  return (
    <div className="applicant-section-panel-card">
      <span className="applicant-section-panel-card__avatar" aria-hidden>
        {(name.trim()[0] || '?').toUpperCase()}
      </span>
      <span className="applicant-section-panel-card__text">
        <strong>{name || t('applicant.nav.student', 'Student')}</strong>
        <small>{degreeLabel}</small>
        <small>{intake ? t('applicant.nav.intake', 'Intake {{intake}}', { intake }) : t('applicant.nav.intakeNotSet', 'Intake not set')}</small>
      </span>
    </div>
  );
}

// Start loading the university catalogue as soon as the pointer or keyboard reaches the link,
// so the page often opens with data already cached.
function useCataloguePrefetch(link: NavLinkItem) {
  const prefetchCatalogue = universityApi.usePrefetch('getReviewedUniversities');
  const prefetchFilters = universityApi.usePrefetch('getUniversityFilters');
  const enabled = link.key === 'findUniversities';
  return enabled ? () => { prefetchCatalogue({}); prefetchFilters(); } : undefined;
}

function PanelLink({ link, onNavigate }: { link: NavLinkItem; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const prefetch = useCataloguePrefetch(link);
  if (link.href) {
    return (
      <a href={link.href} onClick={onNavigate} className="applicant-section-panel-link">
        <link.Icon size={18} strokeWidth={1.75} aria-hidden />
        <span className="applicant-section-panel-link__label">{link.label}</span>
      </a>
    );
  }
  return (
    <Link
      to={link.to}
      onClick={onNavigate}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      aria-current={link.active ? 'page' : undefined}
      className={`applicant-section-panel-link${link.active ? ' is-active' : ''}`}
    >
      <link.Icon size={18} strokeWidth={1.75} aria-hidden />
      <span className="applicant-section-panel-link__label">{link.label}</span>
      {link.locked ? (
        <span className="applicant-section-panel-meta">
          <Lock size={11} strokeWidth={2} aria-hidden />
          {t('applicant.nav.locked', 'Locked')}
        </span>
      ) : (
        link.meta
      )}
    </Link>
  );
}

function PanelGroups({ groups, onNavigate, labels }: { groups: NavGroup[]; onNavigate?: () => void; labels?: boolean }) {
  return (
    <>
      {groups.map((group) => (
        <div key={group.key} className="applicant-section-panel-group">
          {/* A lone group repeats the panel heading ("Application" / "APPLICATION"), so only label groups when there are several (or the area asks for it). */}
          {(labels || groups.length > 1) && <p className="applicant-section-panel-group__label">{group.label}</p>}
          {group.links.map((link) => (
            <PanelLink key={link.key} link={link} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </>
  );
}

/** Primary icon rail: one entry per workspace area. */
export function ApplicantRail() {
  const { sections, active } = useNavSections();
  const { t } = useTranslation();
  const railRef = useRef<HTMLElement>(null);
  const [lens, setLens] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [lensReady, setLensReady] = useState(false);

  // The glass lens glides to the active item (and follows layout changes).
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const measure = () => {
      const target = rail.querySelector<HTMLElement>('.applicant-rail__item.is-active');
      if (!target || target.offsetWidth === 0) {
        setLens(null);
        return;
      }
      setLens({ x: target.offsetLeft, y: target.offsetTop, w: target.offsetWidth, h: target.offsetHeight });
    };
    measure();
    // Place the lens instantly on first paint; animate only later moves.
    const frame = requestAnimationFrame(() => setLensReady(true));
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [active.key]);

  const item = (section: NavSection) => {
    const isActive = section.key === active.key;
    return (
      <Link
        key={section.key}
        to={section.to}
        aria-label={section.railLabel}
        // Choosing Applications or My learning opens their panel, even from inside the section.
        onClick={PANEL_OPENS_FOR.has(section.key) ? expandWorkspacePanel : undefined}
        aria-current={isActive ? 'page' : undefined}
        className={`applicant-rail__item${isActive ? ' is-active' : ''}${section.phoneHidden ? ' is-phone-hidden' : ''}`}
      >
        <section.RailIcon size={22} strokeWidth={1.75} aria-hidden />
        <span className={section.phoneLabel ? 'applicant-rail__label--wide' : undefined}>{section.railLabel}</span>
        {section.phoneLabel && (
          <span className="applicant-rail__label--phone" aria-hidden>{section.phoneLabel}</span>
        )}
      </Link>
    );
  };
  return (
    <nav ref={railRef} className="applicant-rail" aria-label={t('applicant.workspaceNavigation')}>
      <span
        className={`applicant-rail__lens${lensReady ? ' is-ready' : ''}`}
        aria-hidden
        style={
          lens
            ? { width: lens.w, height: lens.h, transform: `translate3d(${lens.x}px, ${lens.y}px, 0)` }
            : { opacity: 0 }
        }
      />
      <div className="applicant-rail__items">{sections.filter((s) => !s.bottom).map(item)}</div>
      <div className="applicant-rail__items applicant-rail__items--bottom">
        {sections.filter((s) => s.bottom).map(item)}
      </div>
    </nav>
  );
}

/** Secondary panel: the links of the active rail area, with an edge handle to fold it away. */
export function ApplicantPanel({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { active } = useNavSections();
  const { t } = useTranslation();
  // Arriving in Applications or My learning reopens a folded panel: there the
  // panel is how you move around the section.
  const shownFor = useRef<string | null>(null);
  useEffect(() => {
    if (shownFor.current === active.key) return;
    shownFor.current = active.key;
    if (collapsed && PANEL_OPENS_FOR.has(active.key)) expandWorkspacePanel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active.key]);
  if (active.hidePanel) return null;
  const ToggleIcon = collapsed ? ChevronRight : ChevronLeft;
  return (
    <div className={`applicant-panel-slot${collapsed ? ' is-collapsed' : ''}`}>
      <aside
        id="applicant-section-panel"
        className="applicant-section-panel"
        aria-label={active.label}
        hidden={collapsed}
      >
        <div className="applicant-section-panel__header">
          <h2>{active.label}</h2>
          {active.subtitle && <p>{active.subtitle}</p>}
        </div>
        {active.card}
        <PanelGroups groups={active.groups} labels={active.groupLabels} />
        {/* Settings already lists School & counselors. */}
        {active.key !== 'settings' && <OrgMembershipSidebar />}
      </aside>
      <button
        type="button"
        className="applicant-panel-toggle"
        onClick={onToggle}
        aria-expanded={!collapsed}
        aria-controls="applicant-section-panel"
        aria-label={collapsed ? t('applicant.nav.expand', 'Show menu') : t('applicant.nav.collapse', 'Hide menu')}
      >
        <ToggleIcon size={16} strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Settings has too many sections for a chip row: one native select lists them
 * all, plus Billing. Shown whenever the Settings panel isn't on screen.
 */
function SettingsSectionPicker({ sections, active, collapsed }: { sections: NavSection[]; active: NavSection; collapsed: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const settings = sections.find((section) => section.key === 'settings');
  const billing = sections.find((section) => section.key === 'billing');
  const groups = settings?.groups ?? [];
  const links = groups.flatMap((group) => group.links);
  const value = active.key === 'billing' ? 'billing' : links.find((link) => link.active)?.key ?? '';
  const open = (key: string) => {
    const to = key === 'billing' ? billing?.to : links.find((link) => link.key === key)?.to;
    if (to) navigate(to);
  };
  return (
    <nav
      className={`settings-picker${collapsed && active.key === 'settings' ? ' is-shown' : ''}`}
      aria-label={t('accountNav.sections', 'Settings sections')}
    >
      <select
        className="settings-picker__select"
        aria-label={t('accountNav.sections', 'Settings sections')}
        value={value}
        onChange={(event) => open(event.target.value)}
      >
        {!value && <option value="" disabled>{t('applicant.nav.settings', 'Settings')}</option>}
        {groups.map((group) => (
          <optgroup key={group.key} label={group.label}>
            {group.links.map((link) => <option key={link.key} value={link.key}>{link.label}</option>)}
          </optgroup>
        ))}
        {billing && <option value="billing">{billing.label}</option>}
      </select>
      <ChevronDown size={18} strokeWidth={1.75} aria-hidden />
    </nav>
  );
}

/**
 * Below 1200px the section panel is hidden, so the active area's links show as a
 * compact horizontally scrollable chip row at the top of the content.
 */
export function ApplicantSectionTabs({ collapsed = false }: { collapsed?: boolean }) {
  const { sections, active } = useNavSections();
  const { t } = useTranslation();
  const listRef = useRef<HTMLDivElement>(null);
  const seen = new Set<string>();
  const links = active.hidePanel
    ? []
    : active.groups
        .flatMap((group) => group.links)
        .filter((link) => { const key = link.href ?? link.to; return seen.has(key) ? false : (seen.add(key), true); });
  const activeKey = links.find((link) => link.active)?.key;

  // Keep the active chip in view by scrolling only the row (scrollIntoView also
  // scrolled the page, and centring it cut the first chip in half).
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    let cancelled = false;
    const reveal = () => {
      const target = list.querySelector<HTMLElement>('.is-active');
      if (cancelled || !target) return;
      const pad = parseFloat(getComputedStyle(list).paddingLeft) || 0;
      const box = list.getBoundingClientRect();
      const chip = target.getBoundingClientRect();
      if (chip.left < box.left + pad) list.scrollLeft -= box.left + pad - chip.left;
      else if (chip.right > box.right - pad) list.scrollLeft += chip.right - (box.right - pad);
    };
    reveal();
    // Chip widths change once the web font arrives; measure again then.
    document.fonts?.ready.then(reveal);
    return () => {
      cancelled = true;
    };
  }, [active.key, activeKey]);

  if (active.key === 'settings' || active.key === 'billing') {
    return <SettingsSectionPicker sections={sections} active={active} collapsed={collapsed} />;
  }
  if (links.length < 2) return null;
  return (
    <nav className="applicant-section-tabs" aria-label={active.label}>
      <div className="applicant-section-tabs__list" ref={listRef}>
        {links.map((link) => link.href ? (
          <a key={link.key} href={link.href} className="applicant-section-tabs__link">
            <link.Icon size={15} strokeWidth={1.75} aria-hidden />
            <span>{link.label}</span>
          </a>
        ) : (
          <Link
            key={link.key}
            to={link.to}
            aria-current={link.active ? 'page' : undefined}
            className={`applicant-section-tabs__link${link.active ? ' is-active' : ''}`}
          >
            <link.Icon size={15} strokeWidth={1.75} aria-hidden />
            <span>{link.label}</span>
            {link.locked && (
              <Lock size={11} strokeWidth={2} aria-label={t('applicant.nav.locked', 'Locked')} />
            )}
          </Link>
        ))}
      </div>
    </nav>
  );
}
