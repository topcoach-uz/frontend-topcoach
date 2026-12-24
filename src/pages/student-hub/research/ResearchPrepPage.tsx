/**
 * ResearchPrepPage
 *
 * Research Program inside the student workspace. Two modes:
 *   - 'overview' — current-week card, milestones and the 8-week curriculum
 *   - 'module'   — single-week deep-dive (Lessons → Knowledge check → Assignment)
 *
 * Data: research-prep RTK slice (mock-mode today; swaps to real backend
 * later without component changes).
 */

import React, { useMemo } from 'react';
import { useMyLearningPath } from 'src/pages/student-hub/applicant/useMyLearningPath';
import { Spin, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  useGetMyAssignmentSubmissionsQuery,
  useGetResearchLockStateQuery,
  useGetResearchProgressSummaryQuery,
  useGetResearchStructureQuery,
} from 'src/app/services/research-prep';
import ResearchTopBar from './components/ResearchTopBar';
import ResearchOverview from './components/ResearchOverview';
import ResearchModuleView from './components/ResearchModuleView';
import { computeResearchProgress } from './researchProgress';
import '../applicant/applicantPages.scss';
import './research-prep.scss';

interface ResearchPrepPageProps {
  isFullSupport?: boolean;
  hasResearchMentor?: boolean;
  /** Optional: caller can supply a way to leave the page entirely (e.g. back
   *  to the Community feed/dashboard). Defaults to navigating to /student-hub. */
  onExit?: () => void;
}

const ResearchPrepPage: React.FC<ResearchPrepPageProps> = ({ isFullSupport = false, hasResearchMentor = false, onExit }) => {
  const myLearningPath = useMyLearningPath();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const structure = useGetResearchStructureQuery();
  const locks = useGetResearchLockStateQuery();
  const { data: weeks } = structure;
  const { data: lockState } = locks;
  const { data: summary } = useGetResearchProgressSummaryQuery();
  const { data: mySubmissions } = useGetMyAssignmentSubmissionsQuery();

  // A shared link may select only an existing, explicitly unlocked week.
  // The video ID itself always comes from that week's server-side curriculum.
  const openWeek = weeks?.find((week) => String(week.weekNumber) === search.get('week'));
  const openLock = openWeek && lockState?.find(
    (lock) => lock.weekId === openWeek.id && lock.weekNumber === openWeek.weekNumber,
  );
  const view = openLock?.weekLocked === false ? 'module' : 'overview';
  const openWeekNumber = view === 'module' ? openWeek?.weekNumber : undefined;

  const setClassroom = (weekNumber?: number, lessonId?: string) => {
    const next = new URLSearchParams(search);
    if (weekNumber) next.set('week', String(weekNumber));
    else next.delete('week');
    if (lessonId) next.set('lesson', lessonId);
    else next.delete('lesson');
    setSearch(next, { replace: !!lessonId });
  };

  const handleOpenWeek = (weekNumber: number) => {
    if (weekNumber === openWeekNumber) return;
    setClassroom(weekNumber);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSwitchView = (next: 'overview' | 'module') => {
    if (next === 'overview' && view !== 'overview') {
      setClassroom();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleBackToMain = () => {
    if (view === 'module') {
      handleSwitchView('overview');
      return;
    }
    if (onExit) {
      onExit();
      return;
    }
    // Return to My learning, where research prep is opened from.
    navigate(myLearningPath);
  };

  const handleBookMentorReview = (submissionId: string) => {
    message.info(
      `Booking flow coming soon — the existing Sessions modal will pre-fill type=research_assignment_review for submission ${submissionId.slice(0, 8)}…`,
      4,
    );
  };

  // Progress comes from the same per-week lock state the module view uses, so
  // the chip can never disagree with "Week N complete".
  const progress = useMemo(() => computeResearchProgress(lockState), [lockState]);

  const nextWeek = useMemo(() => {
    if (!weeks || !openWeekNumber) return undefined;
    return weeks.find((w) => w.weekNumber === openWeekNumber + 1);
  }, [weeks, openWeekNumber]);

  if ((!weeks && structure.isError) || (!lockState && locks.isError)) {
    return (
      <div className="applicant-page applicant-specialist-page rp">
        <div className="rp-loading" role="alert">
          <p>We couldn’t load your research lessons.</p>
          <button
            className="rp-btn rp-btn--secondary"
            type="button"
            onClick={() => {
              if (!weeks) void structure.refetch();
              if (!lockState) void locks.refetch();
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!weeks || !lockState) {
    return (
      <div className="applicant-page applicant-specialist-page rp">
        <div className="rp-loading">
          <Spin size="large" />
        </div>
      </div>
    );
  }

  const { weeksCompleted, overallPercent } = progress;
  const currentWeekNumber = progress.currentWeekNumber || summary?.currentWeekNumber || 1;
  const allWeeksDone = weeks.length > 0 && weeksCompleted >= weeks.length;

  return (
    <div className={`applicant-page applicant-specialist-page rp${view === 'module' ? ' rp--classroom' : ''}`}>
      <ResearchTopBar
        view={view}
        selectedWeekNumber={openWeekNumber}
        weeksCompleted={weeksCompleted}
        totalWeeks={weeks.length}
        overallPercent={overallPercent}
        weeks={weeks}
        lockState={lockState}
        onOpenWeek={handleOpenWeek}
        onSwitchView={handleSwitchView}
        onBackToMain={handleBackToMain}
      />

      <div className="rp-body">
        {view === 'overview' && (
          <ResearchOverview
            weeks={weeks}
            lockState={lockState}
            currentWeekNumber={currentWeekNumber}
            allWeeksDone={allWeeksDone}
            onOpenWeek={handleOpenWeek}
          />
        )}
        {view === 'module' && openWeek && openLock && (
          <ResearchModuleView
            key={openWeek.id}
            week={openWeek}
            lock={openLock}
            initialLessonId={search.get('lesson') ?? undefined}
            onSelectLesson={(lessonId) => setClassroom(openWeek.weekNumber, lessonId)}
            nextWeek={nextWeek}
            mySubmissions={mySubmissions ?? []}
            hasMentorReview={isFullSupport || hasResearchMentor}
            onBookMentorReview={handleBookMentorReview}
            onOpenWeek={handleOpenWeek}
          />
        )}
      </div>
    </div>
  );
};

export default ResearchPrepPage;
