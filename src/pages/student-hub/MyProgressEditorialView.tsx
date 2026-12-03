/**
 * Editorial-style My Progress view.
 *
 * Mirrors the Claude-design reference: a serif welcome line, an
 * "Active track" card on the left, a "Nearest deadline" countdown on
 * the right, and a three-up row of mentor sessions / Top Coach
 * presents / AI recommendations underneath.
 *
 * Data sources are pulled from the same queries the legacy Dashboard
 * uses, so progress/deadlines/sessions stay in sync. Anything we
 * can't surface yet (deadline-day countdowns, Top Coach events feed)
 * is stubbed so the layout renders cleanly without empty holes.
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { App, Dropdown, Form, Input, Modal, Skeleton } from 'antd';
import {
  ArrowRight,
  Plus,
  Wand2,
  BookOpen,
  FlaskConical,
  GraduationCap,
  MoreVertical,
  Sparkles,
  Lock,
  CalendarDays,
} from 'lucide-react';
import { GoogleMeetingSvg } from 'src/assets/svg';
import { useCancelSessionAsStudentMutation } from 'src/app/services/sessions';
import { useInvalidateGetMeMutation } from 'src/app/services/users';
import dayjs from 'dayjs';
import { useGetCollegeApplicationsQuery } from 'src/app/services/student-hub/applicationTrackingApi';
import { useGetMeQuery } from 'src/app/services/users';
import { useTypedSelector } from 'src/app/store';
import { useJourneyExperience } from 'src/contexts/JourneyExperienceContext';
import {
  useGetEnrollmentStatusQuery,
  useGetUserProgressQuery,
} from 'src/app/services/courses';
import { useGetResearchProgressSummaryQuery } from 'src/app/services/research-prep';
import { canUseResearchPrepLive } from 'src/lib/researchPrepAccess';
import {
  useGetCaafForumApplicationsMeQuery,
  useGetCaafForumRegistrationConfigQuery,
} from 'src/app/services/caafForumApi';
import { useGetTopcoachLaunchEventMeQuery } from 'src/app/services/topcoachLaunchEventApi';
import { useLaunchEventPromoVisible } from 'src/lib/launchEventAccess';
import {
  REGISTRATION_FEE_USD_FALLBACK,
  formatCaafRegistrationFeeUsd,
  isPastCaafRegistrationDeadline,
} from 'src/pages/events/central-asian-admissions-forum/constants';
import { useMentorSessions } from 'src/hooks/useMentorSessions';
import { useMajorMatchPromptState } from 'src/hooks/useMajorMatchPrompt';
import { useStudentProfile } from 'src/hooks/useStudentHub';
import { ApplicantPage } from './applicant/ApplicantPage';
import { greetingName, joinNameParts, sanitizeName } from 'src/utils/displayName';
import {
  IVY_WORKSHOP_MEET_URL,
  isIvyWorkshopLive,
} from '../events/_components/ivyWorkshop';
import {
  IVY_ESSAY_WORKSHOP_JOIN_URL,
  isIvyEssayWorkshopLive,
  ivyEssayWorkshopHasJoinLink,
} from '../events/_components/ivyEssayWorkshop';
import { isAlmostThere, pickMostProgressed, unitsLeftText } from './learningTracks';
import { applicantLinks } from 'src/lib/applicantWorkspace';
import './MyProgressEditorialView.scss';
import { useSegmentThumb, SegmentThumb } from 'src/components/student-hub/ui/SegmentThumb';

interface TrackInfo {
  key: 'admissions' | 'sat' | 'research';
  title: string;
  icon: React.ReactNode;
  completed: number;
  total: number;
  progressPct: number;
  unitLabel: string; // "lessons" or "weeks"
  ctaPath: string;
}

interface AiRecItem {
  number: string;
  title: string;
  desc: string;
  minutes: number;
}

/**
 * Locked card shell for the two row-1 dashboard cards.
 *
 * While the student has not completed AI Major Match, the real card
 * content stays mounted (so the card keeps its natural height and the
 * grid row does not collapse) but is blurred, made non-interactive and
 * hidden from assistive tech — a keyboard user must not be able to tab
 * into buttons they cannot see. A lock veil sits on top of it.
 */
function LockedShell({
  locked,
  isMastersGoal,
  tone,
  className,
  onUnlock,
  children,
}: {
  locked: boolean;
  isMastersGoal: boolean;
  tone: 'light' | 'dark';
  className: string;
  onUnlock: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();

  if (!locked) return <article className={className}>{children}</article>;

  return (
    <article className={`${className} myprog__locked`}>
      {/* `inert` (not typed in React 18) also removes the hidden content from
          the tab order, which aria-hidden alone does not. */}
      <div
        className="myprog__locked-content"
        aria-hidden="true"
        {...{ inert: '' }}
      >
        {children}
      </div>
      <div className={`myprog__locked-veil myprog__locked-veil--${tone}`}>
        <Lock size={18} className="myprog__locked-icon" aria-hidden />
        <p className="myprog__locked-title">
          {t('studentHub.myProgress.lockedTitle', 'Complete AI Major Match to unlock')}
        </p>
        <button type="button" className="myprog__locked-cta" onClick={onUnlock}>
          {isMastersGoal
            ? t('studentHub.myProgress.lockedMastersCta', 'Explore graduate fields')
            : t('studentHub.myProgress.lockedCta', 'Find My Best-Fit Majors')}
          <ArrowRight size={13} aria-hidden />
        </button>
      </div>
    </article>
  );
}

const MyProgressEditorialView: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { data: me } = useGetMeQuery(undefined);
  const profile = useTypedSelector((s) => s.auth.profile);
  const { isCommunityEnrolled } = useJourneyExperience();
  // Major-Match hero (non-Community dashboard) — knows whether the
  // student has already completed the assessment and where the CTA
  // should route (assessment start, or the community gate destination
  // if their one free attempt is already used).
  const mm = useMajorMatchPromptState();
  // Same RTK Query as useMajorMatchPromptState (deduped). isLoading is true
  // only until the first response, so a failed profile query falls back to
  // today's behaviour instead of holding a skeleton forever.
  const { isLoading: profileResolving } = useStudentProfile();
  const isMastersGoal = mm.profile?.academicProfile?.targetDegree === 'master';
  /* AI Major Match is an undergraduate gate; graduate applicants can use
     their mentor and event cards without taking an unavailable assessment. */
  const mmLocked =
    !profileResolving && !isMastersGoal && !mm.hasCompletedAssessment;
  // Use the same source the profile sidebar card uses
  // (auth.profile.profile.name) so the greeting matches what the user
  // sees in the avatar card — e.g. "Sherali Ozodov" instead of the
  // email-derived "sheraliozodov6".
  // Every candidate goes through displayName/joinNameParts: legacy Google
  // profiles are stored as "Asila undefined", and the greeting is the most
  // visible place that ever showed it.
  const fullName: string =
    sanitizeName((profile as any)?.profile?.name) ||
    joinNameParts((profile as any)?.firstName, (profile as any)?.lastName) ||
    sanitizeName((me as any)?.profile?.name) ||
    sanitizeName((me as any)?.name) ||
    joinNameParts((me as any)?.firstName, (me as any)?.lastName) ||
    'there';

  // ── Real learning-progress queries (same ones the legacy
  // AdmissionsProgramProgressCard uses) so the active-track card
  // mirrors the user's actual enrolled programs. ────────────────────
  const { data: admissionsEnrollment, isLoading: admissionsEnrollmentLoading } =
    useGetEnrollmentStatusQuery('admissions');
  const { data: satEnrollment, isLoading: satEnrollmentLoading } =
    useGetEnrollmentStatusQuery('sat', { skip: isMastersGoal });
  const { data: admissionsProgress, isLoading: admissionsProgressLoading } =
    useGetUserProgressQuery('admissions', {
      skip: !admissionsEnrollment?.canAccessLearning,
    });
  const { data: satProgress, isLoading: satProgressLoading } = useGetUserProgressQuery('sat', {
    skip: isMastersGoal || !satEnrollment?.canAccessLearning,
  });
  // Research Prep is gated behind the same allowlist that renders its nav
  // item. Without this skip the endpoint 403s ("Research Prep is coming
  // soon") on every dashboard load for every student — a guaranteed-failing
  // round-trip. Mirrors AdmissionsProgramProgressCard, which already gates it.
  const researchPrepLive = useMemo(
    () =>
      canUseResearchPrepLive(
        profile?.email,
        profile?.managementRole as string | undefined,
        isCommunityEnrolled,
      ),
    [profile?.email, profile?.managementRole, isCommunityEnrolled],
  );
  const { data: researchSummary, isLoading: researchLoading } =
    useGetResearchProgressSummaryQuery(undefined, {
      skip: !researchPrepLive || !isCommunityEnrolled,
    });

  // Enrollment/progress queries still in flight. While true (and no track
  // data has landed yet) we hold skeletons in place of the tracks grid and
  // AI recommendations instead of computing "not enrolled" fallbacks from
  // empty data that swap to real content a beat later.
  const tracksLoading =
    admissionsEnrollmentLoading ||
    satEnrollmentLoading ||
    admissionsProgressLoading ||
    satProgressLoading ||
    researchLoading;

  /** Build a unified "track" entry for each enrolled program. */
  const tracks: TrackInfo[] = useMemo(() => {
    const list: TrackInfo[] = [];
    if (admissionsEnrollment?.canAccessLearning && admissionsProgress) {
      const completed = admissionsProgress.completedLessons ?? 0;
      const total = admissionsProgress.totalLessons ?? 0;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      list.push({
        key: 'admissions',
        title: 'Admissions Program',
        icon: <BookOpen size={16} />,
        completed,
        total,
        progressPct: pct,
        unitLabel: 'lessons',
        ctaPath: '/learning?course=admissions',
      });
    }
    if (!isMastersGoal && satEnrollment?.canAccessLearning && satProgress) {
      const completed = satProgress.completedLessons ?? 0;
      const total = satProgress.totalLessons ?? 0;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      list.push({
        key: 'sat',
        title: 'SAT Prep Course',
        icon: <GraduationCap size={16} />,
        completed,
        total,
        progressPct: pct,
        unitLabel: 'lessons',
        ctaPath: '/student-hub/sat-prep',
      });
    }
    if (researchSummary && (researchSummary.weeksCompleted ?? -1) >= 0) {
      const completed = researchSummary.weeksCompleted ?? 0;
      // Research Prep is fixed at 8 weeks (see ResearchProgressSummary type).
      const total = 8;
      const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
      list.push({
        key: 'research',
        title: 'Research Prep',
        icon: <FlaskConical size={16} />,
        completed,
        total,
        progressPct: pct,
        unitLabel: 'weeks',
        ctaPath: '/student-hub?section=research-program',
      });
    }
    return list;
  }, [admissionsEnrollment, satEnrollment, admissionsProgress, satProgress, researchSummary, isMastersGoal]);

  /** In-progress track with the highest completion %. */
  const resumeTrack = useMemo(() => pickMostProgressed(tracks), [tracks]);

  // Pull college applications to derive the nearest-deadline card.
  const { data: applicationsResponse, isLoading: applicationsLoading } =
    useGetCollegeApplicationsQuery(undefined as any);
  const applications = (applicationsResponse as any)?.data ?? applicationsResponse ?? [];
  const nearestDeadline = useMemo(() => {
    const now = Date.now();
    return [...applications]
      .filter((a: any) => a?.deadline && new Date(a.deadline).getTime() > now)
      .sort((a: any, b: any) =>
        new Date(a.deadline).getTime() - new Date(b.deadline).getTime(),
      )[0];
  }, [applications]);
  const daysToDeadline = nearestDeadline?.deadline
    ? Math.max(0, dayjs(nearestDeadline.deadline).diff(dayjs(), 'day'))
    : null;

  // ── Real mentor sessions from auth profile.joinedSessions ────────
  // Shared with the community feed's "Upcoming sessions" rail widget via
  // `useMentorSessions` so the two surfaces can never disagree.
  const { upcomingSessions, pastSessions, cancelledSessions } = useMentorSessions();
  // Tab state for the Mentor sessions card. Declared up here so the
  // `visibleSessions` memo below can read it without TDZ errors.
  const [sessionTab, setSessionTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming');
  const sessionsThumb = useSegmentThumb<HTMLDivElement>(sessionTab);

  /* — Withdraw flow state ────────────────────────────────────────
   * The 3-dot menu on each upcoming session card opens a modal that
   * mirrors the legacy UpcomingCard withdraw experience (reason
   * picker + free-text "Other"). Triggered with the session id of
   * whichever card the menu was opened from.
   */
  const { message } = App.useApp();
  const [withdrawForm] = Form.useForm();
  const [withdrawModalSessionId, setWithdrawModalSessionId] = useState<string | null>(null);
  const [withdrawReason, setWithdrawReason] = useState<string>('');
  const [cancelAsStudent, { isLoading: cancelingAsStudent }] = useCancelSessionAsStudentMutation();
  const [invalidateGetMe] = useInvalidateGetMeMutation();
  // NOTE: kept in English — `withdrawReason` is compared by literal value
  // below (e.g. `=== 'Other'`), so these act as state keys, not just labels.
  const WITHDRAW_REASONS = [
    'I have another meeting',
    'I have an emergency',
    'I have a personal problem',
    'I have a technical problem',
    'Other',
  ];

  const closeWithdrawModal = () => {
    setWithdrawModalSessionId(null);
    setWithdrawReason('');
    withdrawForm.resetFields();
  };

  const handleWithdrawSubmit = async () => {
    if (!withdrawModalSessionId) return;
    const formValues = withdrawForm.getFieldsValue();
    const finalReason =
      withdrawReason === 'Other' ? formValues.customReason?.trim() : withdrawReason;
    if (!finalReason) {
      message.warning(t('studentHub.myProgress.pickReasonWarning', 'Please pick a reason.'));
      return;
    }
    try {
      await cancelAsStudent({ id: withdrawModalSessionId, comment: finalReason }).unwrap();
      message.success(
        t('studentHub.myProgress.withdrawSuccess', 'You have withdrawn from the session.'),
      );
      // Refresh /users/me so joinedSessions drops the cancelled meeting.
      await invalidateGetMe();
      closeWithdrawModal();
    } catch (e: any) {
      message.error(
        e?.data?.message ||
          t('studentHub.myProgress.withdrawError', 'Could not withdraw. Try again.'),
      );
    }
  };
  /**
   * Sessions shown in the body. We render the full list so the user can
   * scroll to access older meetings (the list itself is height-capped via
   * CSS to keep the card compact). Returning `.slice(0, 5)` previously
   * hid past meetings beyond the 5th — bug surfaced when a student had 9
   * past meetings but the card only ever showed 5.
   */
  const visibleSessions = useMemo(() => {
    const list =
      sessionTab === 'upcoming' ? upcomingSessions
      : sessionTab === 'past'   ? pastSessions
      : cancelledSessions;
    return list;
  }, [sessionTab, upcomingSessions, pastSessions, cancelledSessions]);

  // CAAF Forum — real promo data. The Top Coach Presents card derives
  // its state (Register / Pending payment / Registered / closed) from
  // the user's actual application + the live registration config.
  const { data: caafConfig } = useGetCaafForumRegistrationConfigQuery();
  const { data: caafMe, isLoading: caafMeLoading } = useGetCaafForumApplicationsMeQuery();
  const caafApplication = caafMe?.application ?? null;
  const caafFeeUsd = caafConfig?.registrationFeeUsd ?? REGISTRATION_FEE_USD_FALLBACK;
  const caafFeeLabel = formatCaafRegistrationFeeUsd(caafFeeUsd);
  const caafRegistrationClosed = isPastCaafRegistrationDeadline();
  // A "pending_payment" application that's already past the registration
  // deadline is dead state — the user can no longer pay, the forum has
  // happened. Treat those applications as if they don't exist so the
  // promo falls back to the "no active event" empty card instead of
  // showing a stale "Pay {fee}" button for a finished event.
  const caafApplicationIsActionable =
    !!caafApplication &&
    !(caafApplication.status === 'pending_payment' && caafRegistrationClosed);
  // Promo only renders when there's something to act on:
  //   - An actionable registration (paid history, cancelled, or
  //     in-flight pending_payment before the deadline), OR
  //   - Registration is still open for new sign-ups.
  // Otherwise we fall back to the "no active event" empty card.
  const showCaafPromo = caafApplicationIsActionable || !caafRegistrationClosed;

  // Ivy League workshop (Komron Ergashev, Stanford — Aug 20 live on the
  // TopCoach platform) — takes the "Top Coach presents" slot while the
  // event is upcoming, then auto-hides (cutoff lives in
  // events/_components/ivyWorkshop.ts) and the Personal Statement
  // Workshop replay takes the slot back. The dashboard is auth-walled,
  // so the members-only Meet link can render here directly.
  const showIvyWorkshopPromo = isIvyWorkshopLive();

  // Ivy League-worthy personal essay workshop (Kenza, Princeton — Aug 26
  // live on the TopCoach platform) — the nearest upcoming session, so it
  // takes the "Top Coach presents" slot ahead of the older workshops and
  // auto-hides after the cutoff in events/_components/ivyEssayWorkshop.ts,
  // handing the slot back to the Personal Statement Workshop replay.
  const showIvyEssayWorkshopPromo = isIvyEssayWorkshopLive();

  // Personal Statement Workshop — now a recording with its own page at
  // /events/personal-statement-workshop; the CTA navigates there.
  const showWorkshopPromo = true;

  // Top Coach Launch Event — free event on May 24, 2026. While the
  // event hasn't passed, this card takes precedence over the CAAF
  // promo because it's the nearest live event we want students to act
  // on. After May 24 it disappears and CAAF (or the empty state) takes
  // back the slot.
  // The promo card has its own auto-hide cutoff (noon on event day,
  // a day later than the public-page cutoff) so already-registered
  // users keep their reminder up until the event itself. Both cutoffs
  // are defined in `launchEventAccess.ts` so there's a single source
  // of truth for "is this event still alive on the site."
  const launchPromoVisible = useLaunchEventPromoVisible();
  const { data: launchMe, isLoading: launchMeLoading } =
    useGetTopcoachLaunchEventMeQuery(undefined, { skip: !launchPromoVisible });
  const launchRegistration = launchMe?.registration ?? null;
  const showLaunchPromo = launchPromoVisible;

  /**
   * Dynamic AI recommendations derived from the user's actual data.
   *
   * Builds a prioritized list of 3 things the user can do right now,
   * keyed off enrollments, progress, deadlines, and sessions. Each
   * recommendation has a real CTA path so clicks lead somewhere
   * meaningful — no static placeholders.
   */
  // Recs derive from tracks + applications — don't compute the "enroll in
  // your first program / add your first college" fallbacks from data that
  // simply hasn't arrived yet.
  const aiRecsLoading = tracksLoading || applicationsLoading;

  const aiRecs: AiRecItem[] = useMemo(() => {
    type Rec = AiRecItem & { priority: number; ctaPath: string };
    const recs: Rec[] = [];

    // Nearest deadline → highest priority.
    if (nearestDeadline && daysToDeadline != null) {
      const urgency = daysToDeadline <= 14 ? 'urgent' : daysToDeadline <= 30 ? 'soon' : 'planned';
      recs.push({
        number: '01',
        title: `${urgency === 'urgent' ? 'Finalize' : 'Work on'} your ${nearestDeadline.universityName} application`,
        desc: `${daysToDeadline} day${daysToDeadline === 1 ? '' : 's'} until the deadline. Open the checklist and tackle the next open item.`,
        minutes: 20,
        priority: urgency === 'urgent' ? 0 : urgency === 'soon' ? 1 : 2,
        ctaPath: '/student-hub?section=others&target=profile&tab=college-lists',
      });
    }

    // In-progress track with the highest completion %.
    const headTrack = resumeTrack;
    if (headTrack && headTrack.total > headTrack.completed) {
      const remaining = headTrack.total - headTrack.completed;
      recs.push({
        number: '02',
        title: `Continue ${headTrack.title}`,
        desc: `${remaining} ${headTrack.unitLabel} left at ${headTrack.progressPct}% complete. Resume your last lesson and keep momentum going.`,
        minutes: 30,
        priority: headTrack.progressPct < 25 ? 1 : 2,
        ctaPath: headTrack.ctaPath,
      });
    }

    // Mentor session → reminder.
    if (upcomingSessions.length > 0) {
      const next = upcomingSessions[0];
      const days = dayjs(next.date).diff(dayjs(), 'day');
      recs.push({
        number: '03',
        title: `Prep for your session with ${next.mentor}`,
        desc: `${days <= 0 ? 'Today' : `${days} day${days === 1 ? '' : 's'} away`}. Send your draft or questions before you meet.`,
        minutes: 10,
        priority: days <= 1 ? 0 : 2,
        ctaPath: '/student-hub?section=messages',
      });
    }

    // Fallback if very few signals: nudge toward enrolling / community.
    if (recs.length < 3) {
      if (!tracks.length) {
        recs.push({
          number: String(recs.length + 1).padStart(2, '0') as any,
          title: 'Enroll in your first program',
          desc: isMastersGoal
            ? 'Start with the Admissions Program or Research Prep to track your graduate application journey.'
            : 'Start with the Admissions Program, SAT Prep, or Research Prep to unlock your dashboard.',
          minutes: 5,
          priority: 1,
          ctaPath: '/programs',
        });
      }
      if (recs.length < 3 && !applications.length) {
        recs.push({
          number: String(recs.length + 1).padStart(2, '0') as any,
          title: 'Add your first college',
          desc: 'Track deadlines and progress per school. The next 60 seconds will save you weeks.',
          minutes: 1,
          priority: 2,
          ctaPath: '/student-hub?section=others&target=profile&tab=college-lists',
        });
      }
      if (recs.length < 3) {
        recs.push({
          number: String(recs.length + 1).padStart(2, '0') as any,
          title: 'Find a study buddy',
          desc: 'Connect with peers on the same path — same target schools, similar timelines.',
          minutes: 3,
          priority: 2,
          ctaPath: '/student-hub?section=buddies',
        });
      }
    }

    // Sort by priority and re-number 01/02/03.
    return recs
      .sort((a, b) => a.priority - b.priority)
      .slice(0, 3)
      .map((r, i) => ({ ...r, number: String(i + 1).padStart(2, '0') }));
  }, [nearestDeadline, daysToDeadline, tracks, resumeTrack, upcomingSessions, applications.length, isMastersGoal]);

  const greeting = t('studentHub.myProgress.greeting', 'Hi, {{name}}.', {
    name: greetingName(fullName) || fullName,
  });

  return (
    <ApplicantPage
      title={t('applicant.myLearning', 'My learning')}
      subtitle={greeting}
    >
      <div className="myprog applicant-progress-page">

      {/* Non-Community users see the AI Major Match hero in place of the
          learning-progress card — the progress card is useless when
          they're enrolled in nothing, and Major Match is the highest-signal
          free tool we can put in front of a not-yet-enrolled student.
          Community users see the real progress card below.

          Layout: one card, two columns — hero copy on the left, trailer
          on the right, vertically centered against each other. DOM order
          stays text-then-video (it collapses to a single stacked column
          on narrow viewports, text above video). Below the hero: Telegram
          faint program links. */}
      {!isCommunityEnrolled ? (
        <section className="myprog__tracks-section">
          {profileResolving ? (
            <article
              className="myprog__card myprog__mmhero applicant-panel"
              aria-busy="true"
            >
              <Skeleton active paragraph={{ rows: 4 }} />
            </article>
          ) : (
          <article className="myprog__card myprog__mmhero applicant-panel">
            <div className="myprog__mmhero__left">
              <span className="myprog__mmhero__eyebrow">
                {isMastersGoal
                  ? t('studentHub.myProgress.graduatePlanningEyebrow', 'Graduate planning')
                  : t('studentHub.myProgress.majorMatchEyebrow', 'Major Match')}
              </span>
              {isMastersGoal ? (
                <>
                  <h2 className="myprog__mmhero__title">
                    {t('studentHub.myProgress.mastersProfileTitle', 'Plan your graduate applications')}
                  </h2>
                  <p className="myprog__mmhero__lede">
                    {t('studentHub.myProgress.mastersProfileLede', 'Add your education and graduate goals to your profile, then track the programs you are considering.')}
                  </p>
                  <div className="myprog__mmhero__actions">
                    <button
                      type="button"
                      className="myprog__btn myprog__btn--primary myprog__mmhero__cta"
                      onClick={() => navigate('/student-hub/profile?tab=academic')}
                    >
                      {t('studentHub.myProgress.mastersProfileCta', 'Review academic profile')}
                      <ArrowRight size={14} aria-hidden />
                    </button>
                  </div>
                </>
              ) : mm.hasCompletedAssessment ? (
                <>
                  <h2 className="myprog__mmhero__title">
                    {t('studentHub.myProgress.majorMatchTakenTitle', 'Your major match is ready')}
                  </h2>
                  <p className="myprog__mmhero__lede">
                    {t('studentHub.myProgress.majorMatchTakenLede', 'Revisit your best-fit majors and recommendations.')}
                  </p>
                  <div className="myprog__mmhero__actions">
                    <button
                      type="button"
                      className="myprog__btn myprog__btn--primary myprog__mmhero__cta"
                      onClick={() => navigate('/student-hub?section=ai-major-match')}
                    >
                      {t('studentHub.myProgress.majorMatchViewResults', 'View your results')}
                      <ArrowRight size={14} aria-hidden />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="myprog__mmhero__title">
                    {t(
                      'studentHub.myProgress.majorMatchNotTakenTitle',
                      'Top 300 universities. One test.\nPersonalized roadmap',
                    )}
                  </h2>
                  <p className="myprog__mmhero__lede">
                    {t(
                      'studentHub.myProgress.majorMatchNotTakenLede',
                      'Our AI-powered tool matches you with the majors and universities that best fit your interests, personality, strengths, and career goals!',
                    )}
                  </p>
                  <div className="myprog__mmhero__actions">
                    <button
                      type="button"
                      className="myprog__btn myprog__btn--primary myprog__mmhero__cta"
                      onClick={() => navigate(mm.destination)}
                    >
                      {t('studentHub.myProgress.majorMatchCta', 'Find My Best-Fit Majors')}
                      <ArrowRight size={14} aria-hidden />
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Trailer — right column at desktop widths, stacks below the
                text on collapse. Keeps its own 16:9 box (no stretching to
                match the text column's height); the row centers the two
                columns against each other instead. */}
            <div className="myprog__mmhero__media">
              <div className="myprog__mmvideo">
                <iframe
                  className="myprog__mmvideo-iframe"
                  src="https://www.youtube-nocookie.com/embed/0ntdgdT3JCs?rel=0&modestbranding=1&playsinline=1"
                  title="Top Coach Community"
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
            </div>
          </article>
          )}
        </section>
      ) : null}

      {/* Your Learning Progress — only for Community-enrolled users.
          For non-community users the hero card above replaces it (an
          empty "0 programs enrolled" card was pure visual noise). */}
      {isCommunityEnrolled ? (
        <section className="myprog__tracks-section">
          <article className="myprog__card myprog__tracks applicant-panel">
            {!(tracksLoading && tracks.length === 0) && resumeTrack ? (
              <div className="myprog__resume">
                <span className="myprog__resume-icon" aria-hidden>{resumeTrack.icon}</span>
                <div className="myprog__resume-text">
                  <div className="myprog__card-eyebrow">
                    {resumeTrack.progressPct > 0
                      ? t('studentHub.myProgress.resumeEyebrow', 'Pick up where you left off')
                      : t('studentHub.myProgress.startEyebrow', 'Start here')}
                  </div>
                  <div className="myprog__resume-title">{resumeTrack.title}</div>
                  <div className="myprog__resume-meta">
                    {resumeTrack.progressPct > 0
                      ? `${resumeTrack.progressPct}% ${t('studentHub.myProgress.doneSuffix', 'done')}${unitsLeftText(resumeTrack) ? ` · ${unitsLeftText(resumeTrack)}` : ''}`
                      : `${resumeTrack.total} ${resumeTrack.unitLabel}`}
                  </div>
                </div>
                <button
                  type="button"
                  className="myprog__btn myprog__btn--primary"
                  onClick={() => navigate(resumeTrack.ctaPath)}
                >
                  {resumeTrack.progressPct > 0
                    ? t('studentHub.myProgress.resume', 'Resume')
                    : t('studentHub.myProgress.start', 'Start')}{' '}
                  <ArrowRight size={13} aria-hidden />
                </button>
              </div>
            ) : null}
            <div className="myprog__tracks-head">
              <div>
                <div className="myprog__card-eyebrow">
                  {t('studentHub.myProgress.learningProgress', 'Your learning progress')}
                </div>
                <h2 className="myprog__card-title">
                  {tracksLoading && tracks.length === 0 ? (
                    <Skeleton.Input active size="small" style={{ width: 200 }} />
                  ) : (
                    <>
                      {tracks.length}{' '}
                      {tracks.length === 1
                        ? t('studentHub.myProgress.programSingular', 'program')
                        : t('studentHub.myProgress.programPlural', 'programs')}{' '}
                      {t('studentHub.myProgress.enrolled', 'enrolled')}
                    </>
                  )}
                </h2>
              </div>
            </div>
            {tracksLoading && tracks.length === 0 ? (
              // Queries in flight, nothing landed yet — hold a track-sized
              // skeleton instead of the "enroll to start tracking" empty state.
              <div className="myprog__tracks-grid">
                <div className="myprog__track">
                  <Skeleton active paragraph={{ rows: 4 }} />
                </div>
              </div>
            ) : tracks.length === 0 ? (
              <div className="myprog__tracks-empty">
                <p>
                  {t(
                    'studentHub.myProgress.tracksEmptyDesc',
                    isMastersGoal
                      ? 'Enroll in the Admissions Program or Research Prep to start tracking your progress here.'
                      : 'Enroll in the Admissions Program, SAT Prep, or Research Prep to start tracking your progress here.',
                  )}
                </p>
                <button
                  type="button"
                  className="myprog__btn myprog__btn--primary"
                  onClick={() => navigate('/programs')}
                >
                  {t('studentHub.myProgress.browsePrograms', 'Browse programs')}{' '}
                  <ArrowRight size={13} aria-hidden />
                </button>
              </div>
            ) : (
            // A single program gets a wide horizontal row so it fills the card
            // instead of sitting in one third of a three-column grid.
            <div
              className={`myprog__tracks-grid${tracks.length === 1 ? ' myprog__tracks-grid--single' : ''}`}
            >
              {tracks.map((track) => {
                const stateLabel =
                  track.progressPct >= 100
                    ? t('studentHub.myProgress.stateCompleted', 'Completed')
                    : track.progressPct > 0
                      ? t('studentHub.myProgress.stateInProgress', 'In progress')
                      : t('studentHub.myProgress.stateNotStarted', 'Not started');
                const stateClass =
                  track.progressPct >= 100 ? 'done' : track.progressPct > 0 ? 'progress' : 'idle';
                return (
                  <div key={track.key} className="myprog__track">
                    <div className="myprog__track-head">
                      <span className="myprog__track-icon">{track.icon}</span>
                      <span className="myprog__track-name">{track.title}</span>
                      <span className={`myprog__track-pill myprog__track-pill--${stateClass}`}>
                        {stateLabel}
                      </span>
                    </div>
                    <div className="myprog__track-stats">
                      <div className="myprog__track-stat">
                        <div className="myprog__track-stat-num">{track.completed}</div>
                        <div className="myprog__track-stat-label">
                          {t('studentHub.myProgress.doneLabel', 'Done')}
                        </div>
                      </div>
                      <div className="myprog__track-stat">
                        <div className={`myprog__track-stat-num${track.total ? '' : ' is-empty'}`}>{track.total || '—'}</div>
                        <div className="myprog__track-stat-label">
                          {t('studentHub.myProgress.totalLabel', 'Total {{unit}}', { unit: track.unitLabel })}
                        </div>
                      </div>
                      <div className="myprog__track-stat">
                        <div className="myprog__track-stat-num">{track.progressPct}%</div>
                        <div className="myprog__track-stat-label">
                          {t('studentHub.myProgress.overallLabel', 'Overall')}
                        </div>
                      </div>
                    </div>
                    {/* Always one line here, so every card's bar and button line up. */}
                    <div className="myprog__track-left">
                      {unitsLeftText(track)
                        ? `${unitsLeftText(track)}${isAlmostThere(track) ? ` · ${t('studentHub.myProgress.almostThere', 'Almost there')}` : ''}`
                        : track.progressPct >= 100
                          ? t('studentHub.myProgress.allDone', 'All done')
                          : t('studentHub.myProgress.notStartedYet', 'Not started yet')}
                    </div>
                    <div
                      className="myprog__track-bar"
                      role="progressbar"
                      aria-valuenow={track.progressPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={track.title}
                    >
                      <div
                        className="myprog__track-bar-fill"
                        style={{ width: `${track.progressPct}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      className="myprog__btn myprog__track-cta"
                      onClick={() => navigate(track.ctaPath)}
                    >
                      {track.progressPct > 0
                        ? t('studentHub.myProgress.continueLearning', 'Continue learning')
                        : t('studentHub.myProgress.startCourse', 'Start course')}{' '}
                      <ArrowRight size={13} aria-hidden />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          </article>
        </section>
      ) : null}

      {/* Bottom row: Mentor sessions + Top Coach promo + AI recs */}
      <section className="myprog__btmgrid">
        <LockedShell
          locked={false}
          isMastersGoal={isMastersGoal}
          tone="light"
          className="myprog__card myprog__sessions applicant-panel"
          onUnlock={() => navigate(mm.destination)}
        >
          <div className="myprog__sessions-head">
            <h3 className="myprog__sessions-title">
              {t('studentHub.myProgress.mentorSessionsTitle', 'Mentor sessions')}
            </h3>
            <button
              type="button"
              className="myprog__sessions-all"
              onClick={() => navigate(applicantLinks.sessions)}
            >
              {t('studentHub.myProgress.allSessions', 'All sessions')} <ArrowRight size={13} aria-hidden />
            </button>
          </div>
          <div ref={sessionsThumb.ref} data-lens={sessionsThumb.lens} className="myprog__sessions-tabs">
            <SegmentThumb style={sessionsThumb.style} />
            {(['upcoming', 'past', 'cancelled'] as const).map((tab) => {
              const count =
                tab === 'upcoming' ? upcomingSessions.length
                : tab === 'past' ? pastSessions.length
                : cancelledSessions.length;
              const tabLabels = {
                upcoming: t('studentHub.myProgress.tabUpcoming', 'Upcoming'),
                past: t('studentHub.myProgress.tabPast', 'Past'),
                cancelled: t('studentHub.myProgress.tabCancelled', 'Cancelled'),
              };
              const label = tabLabels[tab];
              return (
                <button
                  key={tab}
                  type="button"
                  className={`myprog__sessions-tab ${sessionTab === tab ? 'is-active' : ''}`}
                  onClick={() => setSessionTab(tab)}
                >
                  {count > 0 ? `${label} · ${count}` : label}
                </button>
              );
            })}
          </div>
          <ul className="myprog__sessions-list">
            {visibleSessions.length === 0 && (
              <li className="myprog__sessions-empty">
                <span className="myprog__sessions-empty-icon" aria-hidden>
                  <CalendarDays size={18} />
                </span>
                {sessionTab === 'upcoming'
                  ? t(
                      'studentHub.myProgress.emptyUpcoming',
                      'No upcoming sessions. Book a mentor below to get started.',
                    )
                  : sessionTab === 'past'
                    ? t('studentHub.myProgress.emptyPast', 'No past sessions to show.')
                    : t('studentHub.myProgress.emptyCancelled', 'No cancelled sessions.')}
              </li>
            )}
            {visibleSessions.map((s) => {
              const date = dayjs(s.date);
              const isUpcoming = sessionTab === 'upcoming';
              return (
                <li key={s.id} className="myprog__session-card">
                  {isUpcoming && (
                    <div className="myprog__session-top">
                      {/* Google Meet icon — visual cue that the join
                          link goes to Meet, mirrors the legacy
                          UpcomingCard treatment. */}
                      <span className="myprog__session-meet" aria-hidden>
                        <GoogleMeetingSvg />
                      </span>
                      {s.meetingLink ? (
                        <button
                          type="button"
                          className="myprog__session-join"
                          onClick={() => window.open(s.meetingLink, '_blank')}
                        >
                          {t('studentHub.myProgress.joinSession', 'Join the session')}
                          <ArrowRight size={11} aria-hidden />
                        </button>
                      ) : (
                        <span className="myprog__session-join myprog__session-join--idle">
                          {t('studentHub.myProgress.pendingLink', 'Pending link')}
                        </span>
                      )}
                      {/* Single pulsing live dot — was duplicated by an
                          emoji before the link; emoji removed. */}
                      <span className="myprog__session-live" aria-hidden />
                      {/* 3-dot menu — mirrors the legacy UpcomingCard
                          dropdown. Only "Withdraw from the meeting" is
                          surfaced here (the rate/report flow lives in
                          the Past tab via Chat / mentor profile). */}
                      <Dropdown
                        trigger={['click']}
                        placement="bottomRight"
                        menu={{
                          items: [
                            {
                              key: 'withdraw',
                              label: (
                                <span className="myprog__session-withdraw-item">
                                  {t(
                                    'studentHub.myProgress.withdrawFromMeeting',
                                    'Withdraw from the meeting',
                                  )}
                                </span>
                              ),
                              onClick: () => {
                                setWithdrawModalSessionId(s.id);
                                setWithdrawReason('');
                                withdrawForm.resetFields();
                              },
                            },
                          ],
                        }}
                      >
                        <button
                          type="button"
                          className="myprog__session-more"
                          aria-label={t('studentHub.myProgress.sessionOptions', 'Session options')}
                        >
                          <MoreVertical size={16} aria-hidden />
                        </button>
                      </Dropdown>
                    </div>
                  )}
                  <div className="myprog__session-date">
                    {date.format('MMMM Do, YYYY')}
                  </div>
                  <div className="myprog__session-time">
                    {date.format('h:mm A')}
                    {sessionTab === 'past' &&
                      ` · ${t('studentHub.myProgress.sessionCompleted', 'Completed')}`}
                    {sessionTab === 'cancelled' &&
                      ` · ${t('studentHub.myProgress.sessionCancelled', 'Cancelled')}`}
                  </div>
                  <div className="myprog__session-with">
                    {s.durationMin} {t('studentHub.myProgress.minMeetingWith', 'min meeting with')}{' '}
                    <button
                      type="button"
                      className="myprog__session-mentor-link"
                      onClick={() => s.mentorId && navigate(`/mentors/${s.mentorId}`)}
                    >
                      {s.mentor}
                    </button>
                  </div>
                  {/* Chat is also available for past sessions so the
                      student can follow up on the meeting (notes, recap,
                      next steps). Hidden for cancelled. */}
                  {sessionTab !== 'cancelled' && (
                    <button
                      type="button"
                      className="myprog__btn myprog__btn--ghost myprog__session-chat"
                      onClick={() => navigate('/student-hub?section=messages')}
                    >
                      {t('studentHub.myProgress.chatWithMentor', 'Chat with mentor')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className="myprog__btn myprog__btn--ghost myprog__sessions-book"
            onClick={() => navigate('/mentors')}
          >
            <Plus size={13} aria-hidden /> {t('studentHub.myProgress.bookAMentor', 'Book a mentor')}
          </button>
        </LockedShell>

        {/* Top Coach Presents — the nearest upcoming live workshop takes
            the slot (the Aug 26 personal essay workshop, then the Ivy
            League workshop), then the Personal Statement Workshop replay,
            then the Launch Event, then CAAF, then the quiet empty card.
            Every branch is gated behind AI Major Match. */}
        {showIvyEssayWorkshopPromo ? (
          <LockedShell
            locked={mmLocked}
            isMastersGoal={isMastersGoal}
            tone="light"
            className="myprog__card myprog__promo"
            onUnlock={() => navigate(mm.destination)}
          >
            <div className="myprog__promo-yr">2026</div>
            <div className="myprog__promo-eyebrow">Top Coach presents</div>
            <h3 className="myprog__promo-title">
              How to Craft an Ivy League-Worthy Personal Essay
            </h3>
            <div className="myprog__promo-meta">
              Live workshop · Kenza · Princeton University
            </div>
            <p className="myprog__promo-desc">
              What makes a personal essay stand out? Kenza, a Princeton
              graduate in Public and International Affairs, covers crafting
              the personal essay, standing out with your application, and the
              writing prompts Ivy League universities set. Wednesday, August
              26 at 20:00, live on the TopCoach platform.
            </p>
            <div className="myprog__promo-foot">
              <div className="myprog__promo-foot-status">Free · Live Q&amp;A</div>
              <button
                type="button"
                className="myprog__btn myprog__btn--primary myprog__promo-cta"
                onClick={() =>
                  ivyEssayWorkshopHasJoinLink
                    ? window.open(
                        IVY_ESSAY_WORKSHOP_JOIN_URL,
                        '_blank',
                        'noopener,noreferrer'
                      )
                    : navigate('/events/ivy-essay-workshop')
                }
              >
                {ivyEssayWorkshopHasJoinLink ? 'Join' : 'See details'}
              </button>
            </div>
          </LockedShell>
        ) : showIvyWorkshopPromo ? (
          <LockedShell
            locked={mmLocked}
            isMastersGoal={isMastersGoal}
            tone="light"
            className="myprog__card myprog__promo"
            onUnlock={() => navigate(mm.destination)}
          >
            <div className="myprog__promo-yr">2026</div>
            <div className="myprog__promo-eyebrow">Top Coach presents</div>
            <h3 className="myprog__promo-title">
              What Ivy League &amp; Top Universities Actually Look For
            </h3>
            <div className="myprog__promo-meta">
              Live workshop · Komron Ergashev · Stanford
            </div>
            <p className="myprog__promo-desc">
              Admissions goes far beyond test scores. Komron, a rising junior
              at Stanford, shares what top universities actually look for,
              the common application mistakes, and what makes an application
              stand out. Thursday, August 20 at 20:00, live on the TopCoach
              platform.
            </p>
            <div className="myprog__promo-foot">
              <div className="myprog__promo-foot-status">Free · Live Q&amp;A</div>
              <button
                type="button"
                className="myprog__btn myprog__btn--primary myprog__promo-cta"
                onClick={() =>
                  window.open(IVY_WORKSHOP_MEET_URL, '_blank', 'noopener,noreferrer')
                }
              >
                Join
              </button>
            </div>
          </LockedShell>
        ) : showWorkshopPromo ? (
          <LockedShell
            locked={mmLocked}
            isMastersGoal={isMastersGoal}
            tone="light"
            className="myprog__card myprog__promo"
            onUnlock={() => navigate(mm.destination)}
          >
            <div className="myprog__promo-yr">2026</div>
            <div className="myprog__promo-eyebrow">Top Coach presents</div>
            <h3 className="myprog__promo-title">Personal Statement Workshop</h3>
            <div className="myprog__promo-meta">Recording · Nazira Davroni · Barnard College</div>
            <p className="myprog__promo-desc">
              Missed the live session? Watch the full replay on how to write a
              strong personal statement, avoid common mistakes, and make your
              essay stand out.
            </p>
            <div className="myprog__promo-foot">
              <div className="myprog__promo-foot-status">Free replay</div>
              <button
                type="button"
                className="myprog__btn myprog__btn--primary myprog__promo-cta"
                onClick={() => navigate('/events/personal-statement-workshop')}
              >
                Watch replay
              </button>
            </div>
          </LockedShell>
        ) : showLaunchPromo ? (
          <LockedShell
            locked={mmLocked}
            isMastersGoal={isMastersGoal}
            tone="light"
            className="myprog__card myprog__promo"
            onUnlock={() => navigate(mm.destination)}
          >
            <div className="myprog__promo-yr">2026</div>
            <div className="myprog__promo-eyebrow">
              {t('studentHub.myProgress.topCoachPresents', 'Top Coach presents')}
            </div>
            <h3 className="myprog__promo-title">
              {t('studentHub.myProgress.launchEventTitle', 'New Feature Launch')}
            </h3>
            <div className="myprog__promo-meta">Sun, May 24 · 11:00 AM · Tashkent</div>
            <p className="myprog__promo-desc">
              Free offline launch at the Youth Affairs Agency of
              Uzbekistan. Networking, real conversations, and the live
              launch — apply by May 22.
            </p>
            <div className="myprog__promo-foot">
              {launchRegistration?.status === 'confirmed' ? (
                <>
                  <div className="myprog__promo-foot-status">
                    <span className="myprog__promo-tag myprog__promo-tag--paid">
                      {t('studentHub.myProgress.statusRegistered', 'Registered')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__promo-cta"
                    onClick={() => navigate('/events/topcoach-launch-event')}
                  >
                    {t('studentHub.myProgress.viewDetails', 'View details')}
                  </button>
                </>
              ) : launchRegistration?.status === 'cancelled' ? (
                <>
                  <div className="myprog__promo-foot-status">
                    <span className="myprog__promo-tag myprog__promo-tag--cancelled">
                      {t('studentHub.myProgress.statusCancelled', 'Cancelled')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__promo-cta"
                    onClick={() => navigate('/events/topcoach-launch-event')}
                  >
                    {t('studentHub.myProgress.reregister', 'Re-register')}
                  </button>
                </>
              ) : (
                <>
                  <div className="myprog__promo-foot-status">
                    {launchMeLoading
                      ? t('studentHub.myProgress.statusLoading', 'Loading…')
                      : t('studentHub.myProgress.freeLimitedSeats', 'Free · limited seats')}
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__btn--primary myprog__promo-cta"
                    onClick={() => navigate('/events/topcoach-launch-event')}
                  >
                    {t('studentHub.myProgress.registerNow', 'Register now')}
                  </button>
                </>
              )}
            </div>
          </LockedShell>
        ) : !showCaafPromo ? (
          <LockedShell
            locked={mmLocked}
            isMastersGoal={isMastersGoal}
            tone="light"
            className="myprog__card myprog__promo myprog__promo--empty"
            onUnlock={() => navigate(mm.destination)}
          >
            <div className="myprog__promo-empty-eyebrow">
              {t('studentHub.myProgress.topCoachPresents', 'Top Coach presents')}
            </div>
            <div className="myprog__promo-empty-icon">📅</div>
            <div className="myprog__promo-empty-title">
              {t('studentHub.myProgress.noActiveEventTitle', 'No active event')}
            </div>
            <p className="myprog__promo-empty-desc">
              {t(
                'studentHub.myProgress.noActiveEventDesc',
                "We're between events right now. The next forum will appear here as soon as registration opens.",
              )}
            </p>
          </LockedShell>
        ) : (
          <LockedShell
            locked={mmLocked}
            isMastersGoal={isMastersGoal}
            tone="light"
            className="myprog__card myprog__promo"
            onUnlock={() => navigate(mm.destination)}
          >
            <div className="myprog__promo-yr">2026</div>
            <div className="myprog__promo-eyebrow">
              {t('studentHub.myProgress.topCoachPresents', 'Top Coach presents')}
            </div>
            <h3 className="myprog__promo-title">
              {t('studentHub.myProgress.caafTitle', 'Central Asian Admissions Forum')}
            </h3>
            <div className="myprog__promo-meta">Tashkent · Spring 2026</div>
            <p className="myprog__promo-desc">
              One-day forum with admissions officers from 14 universities. Live
              Q&amp;A, essay clinic, and a closing reception.
            </p>
            <div className="myprog__promo-foot">
              {caafApplication?.status === 'paid' ? (
                <>
                  <div className="myprog__promo-foot-status">
                    <span className="myprog__promo-tag myprog__promo-tag--paid">
                      {t('studentHub.myProgress.statusRegistered', 'Registered')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__promo-cta"
                    onClick={() => navigate('/events/central-asian-admissions-forum')}
                  >
                    {t('studentHub.myProgress.viewTicket', 'View ticket')}
                  </button>
                </>
              ) : caafApplication?.status === 'pending_payment' ? (
                <>
                  <div className="myprog__promo-foot-status">
                    <span className="myprog__promo-tag myprog__promo-tag--pending">
                      {t('studentHub.myProgress.statusPendingPayment', 'Pending payment')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__btn--primary myprog__promo-cta"
                    onClick={() => navigate('/events/central-asian-admissions-forum')}
                  >
                    {t('studentHub.myProgress.payAmount', 'Pay {{fee}}', { fee: caafFeeLabel })}
                  </button>
                </>
              ) : caafApplication?.status === 'cancelled' ? (
                <>
                  <div className="myprog__promo-foot-status">
                    <span className="myprog__promo-tag myprog__promo-tag--cancelled">
                      {t('studentHub.myProgress.statusCancelled', 'Cancelled')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__promo-cta"
                    onClick={() => navigate('/events/central-asian-admissions-forum')}
                  >
                    {t('studentHub.myProgress.reapply', 'Re-apply')}
                  </button>
                </>
              ) : (
                <>
                  <div className="myprog__promo-foot-status">
                    {caafMeLoading
                      ? t('studentHub.myProgress.statusLoading', 'Loading…')
                      : t('studentHub.myProgress.reserveSpot', 'Reserve your spot · {{fee}}', {
                          fee: caafFeeLabel,
                        })}
                  </div>
                  <button
                    type="button"
                    className="myprog__btn myprog__btn--primary myprog__promo-cta"
                    onClick={() => navigate('/events/central-asian-admissions-forum')}
                  >
                    {t('studentHub.myProgress.register', 'Register')}
                  </button>
                </>
              )}
            </div>
          </LockedShell>
        )}

        {/* AI Recommendations */}
        <article className="myprog__card myprog__airecs applicant-panel">
          <div className="myprog__airecs-head">
            <span className="myprog__airecs-glyph">
              <Wand2 size={13} aria-hidden />
            </span>
            <span className="myprog__airecs-eyebrow">
              {t('studentHub.myProgress.aiRecommendations', 'AI recommendations')}
            </span>
          </div>
          <h3 className="myprog__airecs-title">
            {t(
              'studentHub.myProgress.aiRecsHeadline',
              'Three things you can do today to move the needle.',
            )}
          </h3>
          {aiRecsLoading ? (
            // Source queries in flight — skeleton rows instead of fallback
            // recs computed from still-empty enrollment/application data.
            <ol className="myprog__airecs-list">
              {[1, 2, 3].map((i) => (
                <li key={i} className="myprog__airecs-row">
                  <Skeleton active title={false} paragraph={{ rows: 2 }} />
                </li>
              ))}
            </ol>
          ) : aiRecs.length === 0 ? (
            <p className="myprog__airecs-empty">
              {t(
                'studentHub.myProgress.aiRecsEmpty',
                'All caught up — nothing pressing today. Your dashboard will surface new tasks as deadlines approach and progress shifts.',
              )}
            </p>
          ) : (
            <ol className="myprog__airecs-list">
              {aiRecs.map((rec) => (
                <li
                  key={rec.number}
                  className="myprog__airecs-row myprog__airecs-row--link"
                  onClick={() => navigate((rec as any).ctaPath ?? '/student-hub')}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate((rec as any).ctaPath ?? '/student-hub');
                    }
                  }}
                >
                  <span className="myprog__airecs-num">{rec.number}</span>
                  <div className="myprog__airecs-body">
                    <div className="myprog__airecs-rt">
                      <div className="myprog__airecs-name">{rec.title}</div>
                      <span className="myprog__airecs-time">
                        {rec.minutes} {t('studentHub.myProgress.minSuffix', 'min')}
                      </span>
                    </div>
                    <div className="myprog__airecs-desc">{rec.desc}</div>
                  </div>
                  <ArrowRight
                    size={16}
                    className="myprog__airecs-arrow"
                    aria-hidden
                  />
                </li>
              ))}
            </ol>
          )}
        </article>
      </section>

      {/* Withdraw-from-meeting modal — opened from the 3-dot menu on
          each upcoming session card. Mirrors the reason picker /
          "Other" free-text used by the legacy UpcomingCard. */}
      <Modal
        title={t('studentHub.myProgress.withdrawFromMeeting', 'Withdraw from the meeting')}
        open={!!withdrawModalSessionId}
        onCancel={closeWithdrawModal}
        onOk={handleWithdrawSubmit}
        okText={t('studentHub.myProgress.withdrawOk', 'Withdraw')}
        okButtonProps={{
          danger: true,
          loading: cancelingAsStudent,
          style: { backgroundColor: '#7B1F2F', borderColor: '#7B1F2F' },
        }}
        cancelText={t('studentHub.myProgress.keepMeeting', 'Keep meeting')}
      >
        <p style={{ color: '#6b6258', marginBottom: 12 }}>
          {t(
            'studentHub.myProgress.withdrawBody',
            "Pick a reason so your mentor knows why you can't attend.",
          )}
        </p>
        <div className="myprog__withdraw-reasons">
          {/* NOTE: reason button labels stay in English — `reason` is the
              literal value compared against 'Other' below, not just display
              text (see WITHDRAW_REASONS comment above). */}
          {WITHDRAW_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              className={`myprog__withdraw-reason ${
                withdrawReason === reason ? 'is-active' : ''
              }`}
              onClick={() => setWithdrawReason(reason)}
            >
              {reason}
            </button>
          ))}
        </div>
        <Form form={withdrawForm} layout="vertical" style={{ marginTop: 14 }}>
          <Form.Item
            name="customReason"
            label={
              withdrawReason === 'Other'
                ? t('studentHub.myProgress.tellUsMore', 'Tell us more')
                : t('studentHub.myProgress.addNoteOptional', 'Add a note (optional)')
            }
            rules={
              withdrawReason === 'Other'
                ? [
                    {
                      validator: (_, value) =>
                        value?.trim()
                          ? Promise.resolve()
                          : Promise.reject(
                              new Error(
                                t(
                                  'studentHub.myProgress.describeReason',
                                  'Please describe the reason.',
                                ),
                              ),
                            ),
                    },
                  ]
                : []
            }
          >
            <Input.TextArea rows={3} disabled={withdrawReason !== 'Other'} />
          </Form.Item>
        </Form>
      </Modal>
      </div>
    </ApplicantPage>
  );
};

export default MyProgressEditorialView;
