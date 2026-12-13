import { useState } from 'react';
import { Modal } from 'antd';
import { useNavigate } from 'react-router-dom';
import { collapseWorkspacePanel } from 'src/pages/student-hub/applicant/applicantNavState';
import { useTranslation } from 'react-i18next';
import { ClipboardCheck, GraduationCap, ListChecks, PlayCircle, RotateCcw } from 'lucide-react';
import { useTypedSelector } from 'src/app/store';
import { useJourneyExperience } from 'src/contexts/JourneyExperienceContext';
import { useCanUseSatPrep } from 'src/lib/satPrepAccess';
import { SAT_CURRICULUM, SAT_INTRO_VIDEO } from 'src/constants/satCurriculum';
import { admissionsPreviewEmbedUrl } from 'src/constants/admissionsPreviewVideos';
import CommunityLockedPage from 'src/pages/student-hub/community/CommunityLockedPage';
import styles from 'src/pages/student-hub/community/communityHubMock.module.scss';
import { LessonPreviewPage } from './LessonPreviewPage';
import { CourseOverview, type CourseOverviewData } from './CourseOverview';

const TOTAL_LESSONS = SAT_CURRICULUM.reduce(
  (n, track) => n + track.modules.reduce((k, m) => k + m.lessons.length, 0),
  0,
);

/** SAT Prep course overview, shown in the workspace under My learning. */
export default function SatLessonPreview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profile = useTypedSelector((s) => s.auth.profile);
  const { isCommunityEnrolled } = useJourneyExperience();
  const canUse = useCanUseSatPrep(profile?.managementRole as string | undefined, profile?.email);
  const hasAccess = canUse || isCommunityEnrolled;
  const [playing, setPlaying] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);

  // SAT Prep is a wide working area: fold the My learning panel on the way in
  // (the panel's edge handle reopens it).
  const openCourse = () => {
    if (!hasAccess) {
      setUnlockOpen(true);
      return;
    }
    collapseWorkspacePanel();
    navigate('/student-hub/sat-prep');
  };

  const data: CourseOverviewData = {
    glance: [
      { value: String(TOTAL_LESSONS), label: t('studentHub.hub.satGlanceLessons', 'video lessons') },
      { value: '2', label: t('studentHub.hub.satGlanceSections', 'sections: English and Math') },
      { value: t('studentHub.hub.satGlanceMockValue', 'Full-length'), label: t('studentHub.hub.satGlanceMock', 'mock tests') },
      { value: '1550+', label: t('studentHub.hub.satGlanceTutors', 'tutor SAT scores') },
    ],
    steps: [
      {
        title: t('studentHub.hub.satStep1', 'Learn a question type'),
        text: t('studentHub.hub.satStep1Desc', 'Each short video covers one type of SAT question and the fastest way to solve it.'),
      },
      {
        title: t('studentHub.hub.satStep2', 'Practice it right away'),
        text: t('studentHub.hub.satStep2Desc', 'Every lesson is followed by questions in the digital SAT format, with explanations.'),
      },
      {
        title: t('studentHub.hub.satStep3', 'Test yourself'),
        text: t('studentHub.hub.satStep3Desc', 'Take full-length mock tests, then review your mistakes and see where to focus next.'),
      },
    ],
    included: [
      {
        icon: <GraduationCap size={18} />,
        title: t('studentHub.hub.satIncLessons', 'Video lessons'),
        text: t('studentHub.hub.satIncLessonsDesc', 'Grammar, reading, algebra, data, geometry and Desmos shortcuts.'),
      },
      {
        icon: <ListChecks size={18} />,
        title: t('studentHub.hub.satIncPractice', 'Practice by skill'),
        text: t('studentHub.hub.satIncPracticeDesc', 'Pick a skill and practice it from the question bank.'),
      },
      {
        icon: <ClipboardCheck size={18} />,
        title: t('studentHub.hub.satIncMocks', 'Mock tests'),
        text: t('studentHub.hub.satIncMocksDesc', 'Timed like test day, with a score report.'),
      },
      {
        icon: <RotateCcw size={18} />,
        title: t('studentHub.hub.satIncReview', 'Review and library'),
        text: t('studentHub.hub.satIncReviewDesc', 'Go back over missed questions and keep the ones you saved.'),
      },
    ],
    details: [
      { term: t('studentHub.hub.detailFormat', 'Format'), value: t('studentHub.hub.satFormat', 'Video lessons and practice questions') },
      { term: t('studentHub.hub.detailCovers', 'Covers'), value: t('studentHub.hub.satCovers', 'Digital SAT: Reading and Writing, Math') },
      { term: t('studentHub.hub.detailPace', 'Pace'), value: t('studentHub.hub.satPace', 'Self-paced; continue where you left off') },
      { term: t('studentHub.hub.detailTaughtBy', 'Taught by'), value: t('studentHub.hub.satTaughtBy', 'Tutors who scored 1550+') },
      {
        term: t('studentHub.hub.detailAccess', 'Access'),
        value: hasAccess
          ? t('studentHub.hub.satAccessOpen', 'Included in your plan')
          : t('studentHub.hub.satAccessLocked', 'Included with Top Coach Community'),
      },
    ],
  };

  return (
    <LessonPreviewPage
      title={t('studentHub.hub.satPageTitle', 'SAT Test Prep')}
      eyebrow={t('studentHub.hub.satTrackEyebrow', 'Top Coach · SAT track')}
      heroTitle={t('studentHub.hub.satHeroTitle', 'Master the digital SAT — one question type at a time.')}
      heroDescription={t(
        'studentHub.hub.satHeroDesc',
        'Short video lessons for every English and Math question type, practice questions after each lesson, and full-length mock tests. Taught by tutors who scored 1550+.',
      )}
      listTitle={t('studentHub.hub.aboutCourse', 'About the course')}
      listMeta={t('studentHub.hub.satAboutMeta', 'Self-paced · English and Math')}
      secondary={{
        label: t('studentHub.hub.watchIntro', 'Watch intro · {{duration}}', { duration: SAT_INTRO_VIDEO.duration }),
        icon: <PlayCircle size={16} aria-hidden />,
        onClick: () => setPlaying(true),
      }}
      cta={{
        label: hasAccess
          ? t('studentHub.hub.goToSatLessons', 'Go to SAT lessons')
          : t('studentHub.hub.unlockSatLessons', 'Unlock all SAT lessons'),
        locked: !hasAccess,
        onClick: openCourse,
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

      <Modal
        open={playing}
        onCancel={() => setPlaying(false)}
        footer={null}
        width={920}
        centered
        destroyOnClose
        title={t('studentHub.hub.satIntroTitle', 'Course introduction')}
      >
        {playing && (
          <>
            <div className={styles.admissionsEmbedFrame}>
              <iframe
                title={SAT_INTRO_VIDEO.title}
                src={admissionsPreviewEmbedUrl(SAT_INTRO_VIDEO.youtubeId, true)}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className={styles.admissionsEmbedIframe}
              />
            </div>
            <p className={styles.admissionsEmbedDesc}>{t('studentHub.hub.satIntroDesc', SAT_INTRO_VIDEO.description)}</p>
          </>
        )}
      </Modal>
      {unlockOpen && <CommunityLockedPage variant="sat-course" onClose={() => setUnlockOpen(false)} />}
    </LessonPreviewPage>
  );
}
