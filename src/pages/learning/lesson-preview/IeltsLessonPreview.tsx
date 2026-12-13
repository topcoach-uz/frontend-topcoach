import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, Headphones, Mic, PenLine } from 'lucide-react';
import { ieltsStoragePrefix, toTopCoachPath } from 'src/pages/student-hub/ielts-prep/routes';
import { LessonPreviewPage } from './LessonPreviewPage';
import { CourseOverview, type CourseOverviewData } from './CourseOverview';

const PRACTICE_HOME = '/ielts/practice/home';

/** Last IELTS practice this account opened (saved by the IELTS workspace). */
function useLastPractice(userId: string | undefined): string | null {
  return useMemo(() => {
    if (!userId) return null;
    try {
      const raw = localStorage.getItem(`${ieltsStoragePrefix(userId)}workspace:last`);
      const entry = raw ? JSON.parse(raw) : null;
      return typeof entry?.path === 'string' && entry.path.startsWith('/ielts/') ? entry.path : null;
    } catch {
      return null;
    }
  }, [userId]);
}

/**
 * IELTS Prep course overview: the landing page for /student-hub/ielts-prep,
 * with the same sections as the SAT overview.
 */
export default function IeltsLessonPreview({ userId }: { userId?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const lastPath = useLastPractice(userId);

  const data: CourseOverviewData = {
    glance: [
      { value: '4', label: t('studentHub.hub.ieltsGlanceSkills', 'skills: Listening, Reading, Writing, Speaking') },
      { value: '2', label: t('studentHub.hub.ieltsGlanceTypes', 'test types: Academic and General Training') },
      { value: t('studentHub.hub.ieltsGlanceTimedValue', 'Timed'), label: t('studentHub.hub.ieltsGlanceTimed', 'like test day') },
      { value: t('studentHub.hub.ieltsGlanceScoreValue', 'Instant'), label: t('studentHub.hub.ieltsGlanceScore', 'Listening and Reading scores') },
    ],
    steps: [
      {
        title: t('studentHub.hub.ieltsStep1', 'Pick a skill and a test'),
        text: t('studentHub.hub.ieltsStep1Desc', 'Choose Academic or General Training, then the skill you want to work on.'),
      },
      {
        title: t('studentHub.hub.ieltsStep2', 'Take it under test conditions'),
        text: t('studentHub.hub.ieltsStep2Desc', 'The timer, layout and tools work like the computer-delivered IELTS.'),
      },
      {
        title: t('studentHub.hub.ieltsStep3', 'See your result and improve'),
        text: t('studentHub.hub.ieltsStep3Desc', 'Get a score or written feedback, review every answer, and try again.'),
      },
    ],
    included: [
      {
        icon: <Headphones size={18} />,
        title: t('studentHub.hub.ieltsIncListening', 'Listening'),
        text: t('studentHub.hub.ieltsIncListeningDesc', 'Full recordings with all four parts, scored when you finish.'),
      },
      {
        icon: <BookOpen size={18} />,
        title: t('studentHub.hub.ieltsIncReading', 'Reading'),
        text: t('studentHub.hub.ieltsIncReadingDesc', 'Highlighting and notes, scored when you finish, with answer review.'),
      },
      {
        icon: <PenLine size={18} />,
        title: t('studentHub.hub.ieltsIncWriting', 'Writing'),
        text: t('studentHub.hub.ieltsIncWritingDesc', 'Task 1 and Task 2 with a word count, written feedback and an estimated practice band.'),
      },
      {
        icon: <Mic size={18} />,
        title: t('studentHub.hub.ieltsIncSpeaking', 'Speaking'),
        text: t('studentHub.hub.ieltsIncSpeakingDesc', 'Record your answers, play them back and get feedback on vocabulary, grammar and relevance.'),
      },
    ],
    details: [
      { term: t('studentHub.hub.detailFormat', 'Format'), value: t('studentHub.hub.ieltsFormat', 'Practice tests by skill') },
      { term: t('studentHub.hub.detailCovers', 'Covers'), value: t('studentHub.hub.ieltsCovers', 'Academic (all skills), General Training (Reading)') },
      { term: t('studentHub.hub.detailPace', 'Pace'), value: t('studentHub.hub.ieltsPace', 'Self-paced; your work is saved to your account') },
      { term: t('studentHub.hub.detailExtras', 'Also'), value: t('studentHub.hub.ieltsExtras', 'Vocabulary practice') },
      { term: t('studentHub.hub.detailAccess', 'Access'), value: t('studentHub.hub.ieltsAccess', 'Included in your workspace') },
    ],
    note: t(
      'studentHub.hub.ieltsNote',
      'Scores and feedback are practice guidance, not official IELTS results.',
    ),
  };

  return (
    <LessonPreviewPage
      title={t('applicant.ieltsTestPrep', 'IELTS Test Prep')}
      eyebrow={t('studentHub.hub.ieltsTrackEyebrow', 'Top Coach · IELTS track')}
      heroTitle={t('studentHub.hub.ieltsHeroTitle', 'Reach your target band — one skill at a time.')}
      heroDescription={t(
        'studentHub.hub.ieltsHeroDesc',
        'Full practice tests for Listening, Reading, Writing and Speaking, timed like test day. Listening and Reading are scored instantly; Writing and Speaking get written feedback.',
      )}
      listTitle={t('studentHub.hub.aboutCourse', 'About the course')}
      listMeta={t('studentHub.hub.ieltsAboutMeta', 'Self-paced · Academic and General Training')}
      cta={{
        label: lastPath
          ? t('studentHub.hub.continuePractice', 'Continue practice')
          : t('studentHub.hub.startPractice', 'Start practicing'),
        // Always the practice dashboard (Academic catalog); it lists the
        // unfinished tests, so the student picks what to continue.
        onClick: () => navigate(toTopCoachPath(PRACTICE_HOME)),
      }}
    >
      <CourseOverview
        labels={{
          glance: t('studentHub.hub.atAGlance', 'At a glance'),
          steps: t('studentHub.hub.howItWorks', 'How it works'),
          included: t('studentHub.hub.whatsIncluded', "What's included"),
          details: t('studentHub.hub.courseDetails', 'Course details'),
        }}
        data={data}
      />
    </LessonPreviewPage>
  );
}
