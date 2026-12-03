import React, { useCallback, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Button } from 'antd';
import { Lock, Users, MessageCircle, Sparkles, BookOpen, FlaskConical, Presentation, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import { useCommunityAccessGate } from 'src/lib/communityAccess';
import { ApplicantPage } from '../applicant/ApplicantPage';

import styles from './CommunityLockedPage.module.scss';

export type CommunityLockVariant =
  | 'community'
  | 'feed'
  | 'ai-major-match'
  | 'admissions-program'
  | 'sat-course'
  | 'research-program'
  | 'research-prep-coming-soon'
  | 'my-rewards'
  | 'study-buddies';

type CommunityLockedPageProps = {
  variant?: CommunityLockVariant;
  /**
   * If provided, dismiss closes the popup via this callback instead of
   * navigating back to the dashboard. Useful when the popup is opened
   * from inside a page that should stay mounted after dismiss
   * (e.g. the Admissions Program landing page).
   */
  onClose?: () => void;
};

type VariantCopy = {
  badge: string;
  title: string;
  lead: string;
  bullets: { icon: 'users' | 'message' | 'sparkles' | 'book' | 'flask' | 'presentation'; text: string }[];
};

function BulletIcon({ kind }: { kind: VariantCopy['bullets'][0]['icon'] }) {
  const common = { size: 16 as const, strokeWidth: 2 as const };
  switch (kind) {
    case 'users':
      return <Users {...common} />;
    case 'message':
      return <MessageCircle {...common} />;
    case 'sparkles':
      return <Sparkles {...common} />;
    case 'book':
      return <BookOpen {...common} />;
    case 'flask':
      return <FlaskConical {...common} />;
    case 'presentation':
      return <Presentation {...common} />;
    default:
      return <Sparkles {...common} />;
  }
}

/**
 * Community enrollment — compact modal overlay (TopCoach crimson, neutral grays).
 */
export default function CommunityLockedPage({ variant = 'feed', onClose }: CommunityLockedPageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const copy = useMemo((): VariantCopy => {
    const defaults: Record<CommunityLockVariant, VariantCopy> = {
      community: {
        badge: t('studentHub.communityLock.badgeCommunity', 'Community'),
        title: t(
          'studentHub.communityLock.communityTitle',
          'Join Community to connect with mentors and students',
        ),
        lead: t(
          'studentHub.communityLock.communityLead',
          'Community access unlocks messages, peer connections, mentor guidance, and the shared admissions workspace.',
        ),
        bullets: [
          {
            icon: 'message',
            text: t(
              'studentHub.communityLock.communityB1',
              'Message mentors and keep admissions conversations in one place',
            ),
          },
          {
            icon: 'users',
            text: t(
              'studentHub.communityLock.communityB2',
              'Connect with study buddies who share your goals and timeline',
            ),
          },
          {
            icon: 'sparkles',
            text: t(
              'studentHub.communityLock.communityB3',
              'Unlock Community learning tracks, rewards, and progress tools',
            ),
          },
        ],
      },
      feed: {
        badge: t('studentHub.communityLock.badgeFeed', 'Community Feed'),
        title: t('studentHub.communityLock.feedTitle', 'A live feed of admissions wins, advice, and questions'),
        lead: t(
          'studentHub.communityLock.feedLead',
          'TopCoach staff and mentors post acceptance stories, scholarship news, and application tips here — real updates, not stock content. Once you enroll you can read every post, comment, react, and vote in polls, and your sidebar surfaces your upcoming mentor sessions, this week’s top mentors, and the community leaderboard.',
        ),
        bullets: [
          { icon: 'message', text: t('studentHub.communityLock.feedBPost', 'Comment, react, and vote in polls on posts from TopCoach staff and mentors') },
          { icon: 'users', text: t('studentHub.communityLock.feedBPeople', 'Your sidebar shows upcoming mentor sessions, this week’s top mentors, and the community leaderboard') },
          { icon: 'sparkles', text: t('studentHub.communityLock.feedBCoins', 'Earn coins for helpful comments and replies; redeem them on session perks') },
        ],
      },
      'ai-major-match': {
        badge: t('studentHub.communityLock.badgeAiMajor', 'AI Major Match'),
        title: t('studentHub.communityLock.aiTitle', 'Match majors and college lists with Community'),
        lead: t(
          'studentHub.communityLock.aiLead',
          'AI Major Match and integrated college lists are part of the Community learning path — personalized recommendations, shortlists, and progress in one workspace.',
        ),
        bullets: [
          { icon: 'book', text: t('studentHub.communityLock.aiB1', 'Psychometric insights plus AI-guided major suggestions') },
          { icon: 'users', text: t('studentHub.communityLock.aiB2', 'Compare college lists with peers and mentor benchmarks') },
          { icon: 'sparkles', text: t('studentHub.communityLock.aiB3', 'Earn rewards as you complete discovery milestones') },
        ],
      },
      'admissions-program': {
        badge: t('studentHub.communityLock.badgeAdmissions', 'Admissions program'),
        title: t('studentHub.communityLock.admissionsTitle', 'Structured admissions lessons with Community'),
        lead: t(
          'studentHub.communityLock.admissionsLead',
          'The full admissions course track — essays, deadlines, and lesson progress — is bundled with Community so your learning stays connected to mentors and peers.',
        ),
        bullets: [
          { icon: 'book', text: t('studentHub.communityLock.admissionsB1', 'Sequential lessons with clear completion and pacing') },
          { icon: 'message', text: t('studentHub.communityLock.admissionsB2', 'Office hours and threads tied to your application timeline') },
          { icon: 'sparkles', text: t('studentHub.communityLock.admissionsB3', 'Rewards and checkpoints as you ship drafts and milestones') },
        ],
      },
      'sat-course': {
        badge: t('studentHub.communityLock.badgeSat', 'SAT Prep'),
        title: t('studentHub.communityLock.satTitle', 'SAT prep with Community support'),
        lead: t(
          'studentHub.communityLock.satLead',
          'ScholarHub SAT prep and cohort-style accountability — practice pacing, review sessions, and mentor touchpoints — unlock with Community enrollment.',
        ),
        bullets: [
          { icon: 'book', text: t('studentHub.communityLock.satB1', 'Full lesson library with Math and English tracks') },
          { icon: 'users', text: t('studentHub.communityLock.satB2', 'Study groups and buddy matching for test season') },
          { icon: 'sparkles', text: t('studentHub.communityLock.satB3', 'Coins and streaks for consistent practice') },
        ],
      },
      'research-program': {
        badge: t('studentHub.communityLock.badgeResearch', 'Research program'),
        title: t('studentHub.communityLock.researchTitle', 'Research narrative and opportunities with Community'),
        lead: t(
          'studentHub.communityLock.researchLead',
          'Build a credible research story: outreach templates, lab narratives, and opportunity tracking — available in the Community research track.',
        ),
        bullets: [
          { icon: 'flask', text: t('studentHub.communityLock.researchB1', 'Guided steps from cold emails to reflection write-ups') },
          { icon: 'users', text: t('studentHub.communityLock.researchB2', 'Peer and mentor feedback on your research arc') },
          { icon: 'sparkles', text: t('studentHub.communityLock.researchB3', 'Unlock rewards as you land roles and milestones') },
        ],
      },
      'research-prep-coming-soon': {
        badge: t('studentHub.communityLock.badgeComingSoon', 'Coming soon'),
        title: t('studentHub.communityLock.researchPrepSoonTitle', 'Research Prep is almost here'),
        lead: t(
          'studentHub.communityLock.researchPrepSoonLead',
          'We are finishing the 8-week Research Prep curriculum and mentor grading workflow. The hub entry stays in place — check back shortly.',
        ),
        bullets: [
          { icon: 'flask', text: t('studentHub.communityLock.researchSoonB1', 'Weekly lessons, knowledge checks, and assignments') },
          { icon: 'users', text: t('studentHub.communityLock.researchSoonB2', 'Mentor feedback on your research writing') },
          { icon: 'sparkles', text: t('studentHub.communityLock.researchSoonB3', 'Same workspace as Community when we open access') },
        ],
      },
      'my-rewards': {
        badge: t('studentHub.communityLock.badgeRewards', 'My Rewards'),
        title: t('studentHub.communityLock.rewardsTitle', 'Redeem coins and unlock perks with Community'),
        lead: t(
          'studentHub.communityLock.rewardsLead',
          'The rewards store, coin balance, and redemptions are part of the Community experience — earn through engagement on the feed and in groups, then spend on perks and boosts.',
        ),
        bullets: [
          { icon: 'sparkles', text: t('studentHub.communityLock.rewardsB1', 'Spend coins on essay reviews, mentor credits, and merch') },
          { icon: 'users', text: t('studentHub.communityLock.rewardsB2', 'Earn coins from posts, comments, and streaks in Community') },
          { icon: 'message', text: t('studentHub.communityLock.rewardsB3', 'Unlock higher tiers as you stay active with peers and mentors') },
        ],
      },
      'study-buddies': {
        badge: t('studentHub.communityLock.badgeStudyBuddies', 'Study buddies'),
        title: t('studentHub.communityLock.studyBuddiesTitle', 'Find a study buddy with Community'),
        lead: t(
          'studentHub.communityLock.studyBuddiesLead',
          'Match with peers on similar timelines and goals — accountability partners, essay swaps, and test-season pairs are part of Community.',
        ),
        bullets: [
          { icon: 'users', text: t('studentHub.communityLock.studyBuddiesB1', 'Request and accept buddy matches by goal and schedule') },
          { icon: 'message', text: t('studentHub.communityLock.studyBuddiesB2', 'Message and coordinate without leaving My Journey') },
          { icon: 'sparkles', text: t('studentHub.communityLock.studyBuddiesB3', 'Unlock matching after Community enrollment') },
        ],
      },
    };
    return defaults[variant];
  }, [t, variant]);

  const isResearchComingSoon = variant === 'research-prep-coming-soon';

  // Community access is based on enrollment or subscription. The placement
  // profile is optional and does not block the plan page.
  const gate = useCommunityAccessGate();
  const unlockLabel = gate.state === 'needs_subscription'
      ? t('studentHub.communityLock.viewPlansCta', 'View Community plans')
      : gate.state === 'eligible'
        ? t('studentHub.communityLock.openCommunityCta', 'Open Community')
        : gate.state === 'loading'
          ? t('studentHub.communityLock.checkingAccessCta', 'Checking access…')
          : t('studentHub.communityLock.unlockCta', 'Unlock Community');

  const handleUpgrade = () => {
    if (isResearchComingSoon || gate.state === 'loading') return;
    navigate(gate.destination);
  };

  const backPath = '/student-hub?section=dashboard';

  const dismiss = useCallback(() => {
    if (onClose) {
      onClose();
      return;
    }
    navigate(backPath);
  }, [navigate, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [dismiss]);

  // Variants that already render a blurred-preview of the real page
  // behind the modal don't want the default heavy scrim — it would
  // re-blur the sidebar and double-blur the preview. The modal card's
  // own shadow does the visual lift for these. (SAT now opens this from
  // its sharp preview page, so it keeps the scrim.)
  const usesBlurredPreview = variant === 'research-program';

  const panel = (
    <div className={styles.panel} onClick={(e) => e.stopPropagation()} role="document">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <Lock className={styles.headerLock} size={16} strokeWidth={2.5} aria-hidden />
          <span className={styles.badgeLabel}>{copy.badge}</span>
        </div>
        <button type="button" className={styles.closeBtn} onClick={dismiss} aria-label={t('studentHub.communityLock.close', 'Close')}>
          <X size={18} strokeWidth={2} />
        </button>
      </div>
      <h2 id="community-lock-headline" className={styles.headline}>{copy.title}</h2>
      <p className={styles.lead}>{copy.lead}</p>
      <ul className={styles.points}>
        {copy.bullets.map((b) => (
          <li key={b.text}>
            <span className={styles.bulletIcon}><BulletIcon kind={b.icon} /></span>
            <span>{b.text}</span>
          </li>
        ))}
      </ul>
      <div className={styles.actions}>
        <Button type="primary" size="large" className={styles.primaryBtn} onClick={isResearchComingSoon ? dismiss : handleUpgrade} loading={!isResearchComingSoon && gate.state === 'loading'}>
          {isResearchComingSoon
            ? t('studentHub.communityLock.backCta', 'Back to hub')
            : unlockLabel}
        </Button>
      </div>
      {!isResearchComingSoon && (
        <p className={styles.finePrint}>
          {gate.state === 'needs_subscription'
              ? t('studentHub.communityLock.planStepDisclaimer', 'Choose a Community plan to unlock access.')
              : t('studentHub.communityLock.modalDisclaimer', 'Unlock switches your account view to the Community experience.')}
        </p>
      )}
    </div>
  );

  const applicantInline = variant === 'community' || variant === 'feed' || variant === 'my-rewards' || variant === 'study-buddies';
  if (applicantInline) {
    return (
      <ApplicantPage title={copy.badge} subtitle="Available with Community membership">
        <div className={styles.inlineWrap}>{panel}</div>
      </ApplicantPage>
    );
  }

  /**
   * Portal to document.body: the hub wraps content in `.sectionSwap`, which uses a CSS
   * animation with `transform`. Transformed ancestors break `position: fixed` (modal
   * positions against the column, clips, overlaps). Rendering on body fixes it.
   */
  const modal = (
    <div
      className={`${styles.overlay} ${usesBlurredPreview ? styles.overlayTransparent : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="community-lock-headline"
      onClick={dismiss}
    >
      {panel}
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(modal, document.body);
}
