import React, { useState, useEffect } from 'react';
import { Layout, Button, Drawer, message, Spin } from 'antd';
import { List, Clock, Rocket, Video, FileText, ChevronLeft, ChevronRight, CheckCircle2, Target, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { signInForLesson } from 'src/lib/router/lessonSignIn';
import { lessonPath, readSavedLesson, resolveLessonId, saveLesson } from './utils/lessonNavigation';
import { useGetCourseStructureQuery, useGetUserProgressQuery, useUpdateLessonProgressMutation, useGetEnrollmentStatusQuery, useGetTasksByLessonQuery, useGetLessonTaskSubmissionsQuery } from 'src/app/services/courses';
import type { CourseLessonDto } from 'src/app/services/courses';
import CourseSidebar from './components/CourseSidebar';
import { useLessonLayout } from './hooks/useLessonLayout';
import VdoCipherPlayer from './components/VdoCipherPlayer';
import { useVdoCipherOtp } from './hooks/useVdoCipherOtp';
import TaskSubmission from './components/TaskSubmission';
import LiveClassSchedule from './components/LiveClassSchedule';
import SatHtml from 'src/components/sat-prep/SatHtml';
import 'src/pages/student-hub/sat-prep/sat-text-lesson.scss';
import './index.scss';
import CoursePreview from './CoursePreview';
import { useDispatch } from 'react-redux';
import { coursesApi } from 'src/app/services/courses';
import { useTypedSelector } from 'src/app/store';

import StudentThemeProvider from 'src/lib/antd/StudentThemeProvider';
import { Spinner, StatusPill } from 'src/components/student-hub/ui';
import { applicantLinks } from 'src/lib/applicantWorkspace';
const { Sider, Content } = Layout;
const PDFViewer = React.lazy(() => import('./components/PDFViewer'));

interface LearningPageProps {}

const LearningPage: React.FC<LearningPageProps> = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  
  // Check authentication
  const isAuthenticated = useTypedSelector((state) => state.auth.isAuthenticated);
  const { compact, shortLandscape, drawerOpen, setDrawerOpen, collapsed, setCollapsed } = useLessonLayout();
  const videoRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLElement>(null);
  
  // ALL STATE HOOKS - MUST BE DECLARED BEFORE ANY CONDITIONAL LOGIC
  const [lastCompletionTime, setLastCompletionTime] = useState<number>(0);
  const [isCurrentLessonCompleted, setIsCurrentLessonCompleted] = useState(false);
  const [forceUpdate, setForceUpdate] = useState(0);

  // Keep the existing desktop compatibility note out of the phone player.
  const isSafariBrowser = React.useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent;
    return /Safari/.test(ua) && !/Chrome/.test(ua) && !/Chromium/.test(ua);
  }, []);
  const [isCompletingLesson, setIsCompletingLesson] = useState(false);

  const { pathname, search } = useLocation();
  const { lessonId: requestedId } = useParams<'lessonId'>();
  const courseParam = new URLSearchParams(search).get('course');
  const urlCourseName = pathname.startsWith('/programs/admissions/learning/')
    ? 'admissions'
    : courseParam === 'admissions' || courseParam === 'sat' ? courseParam : undefined;

  // Only consider the current course's enrollment and lessons during route changes.
  const { currentData: enrollmentStatus, isLoading: enrollmentLoading } = useGetEnrollmentStatusQuery(urlCourseName);
  const courseName = urlCourseName ?? enrollmentStatus?.enrollment?.courseName ?? 'admissions';
  const courseOptions = {
    refetchOnMountOrArgChange: true,
    skip: !enrollmentStatus?.canAccessLearning,
  };
  const { currentData: courseStructure, isLoading: structureLoading, error: structureError } =
    useGetCourseStructureQuery(courseName, courseOptions);
  const { currentData: userProgress, isLoading: progressLoading, error: progressError, refetch: refetchUserProgress } =
    useGetUserProgressQuery(courseName, courseOptions);
  const [updateLessonProgress] = useUpdateLessonProgressMutation();

  // Match the sidebar's order. Nested lessons may also appear in module.lessons.
  const lessons = React.useMemo(() => (courseStructure ?? []).flatMap(module => [
    ...(module.lessons ?? []).filter(lesson => !lesson.submoduleId),
    ...(module.submodules ?? []).flatMap(submodule => submodule.lessons ?? []),
  ]), [courseStructure]);

  const resolvedLessonId = React.useMemo(() => {
    if (!lessons.length || progressLoading) return null;
    return resolveLessonId(lessons, requestedId, readSavedLesson(courseName), userProgress?.progress ?? []);
  }, [lessons, requestedId, courseName, progressLoading, userProgress]);
  // A course-less URL is resolved using enrollment first. Wait for its final
  // route before fetching tasks or issuing a single-use playback token.
  const selectedLessonId = urlCourseName && requestedId === resolvedLessonId ? resolvedLessonId : null;

  const currentIndex = lessons.findIndex(lesson => String(lesson.id) === selectedLessonId);
  const previousLesson = currentIndex > 0 ? lessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 ? lessons[currentIndex + 1] : null;

  const goToLesson = (id: string) => {
    navigate(lessonPath(courseName, String(id)), { replace: true });
  };

  // Save a fallback for course-only visits. The URL always wins on a shared link.
  useEffect(() => {
    if (!resolvedLessonId) return;
    if (!selectedLessonId) {
      navigate(lessonPath(courseName, resolvedLessonId), { replace: true });
    } else {
      saveLesson(courseName, selectedLessonId);
    }
  }, [selectedLessonId, resolvedLessonId, courseName, navigate]);

  // Check if lesson has tasks and if they're all completed
  const { data: lessonTasks } = useGetTasksByLessonQuery(selectedLessonId || '', {
    skip: !selectedLessonId,
  });
  const { data: taskSubmissions } = useGetLessonTaskSubmissionsQuery(selectedLessonId || '', {
    skip: !selectedLessonId,
  });

  const [allTasksCorrectlyCompleted, setAllTasksCorrectlyCompleted] = useState(false);
  const [tasksScore, setTasksScore] = useState<{ correct: number; total: number; percentage: number } | null>(null);

  const areAllTasksCompleted = React.useMemo(() => {
    if (!lessonTasks || lessonTasks.length === 0) {
      return true; // No tasks means can complete
    }
    if (!taskSubmissions || taskSubmissions.length === 0) {
      return false; // Has tasks but no submissions
    }
    
    // Check if at least 80% are correct
    if (tasksScore && tasksScore.percentage >= 80) {
      return true;
    }
    // Check if all tasks are submitted AND correctly completed
    const submittedTaskIds = new Set(taskSubmissions.map((sub: any) => sub.taskId));
    const allSubmitted = lessonTasks.every((task: any) => submittedTaskIds.has(task.id));
    
    if (!allSubmitted) {
      return false;
    }
    
    // Check if all submitted tasks are correct
    const allCorrect = lessonTasks.every((task: any) => {
      const submission = taskSubmissions.find((sub: any) => sub.taskId === task.id);
      return submission && submission.isCorrect;
    });
    
    return allCorrect;
    // tasksScore is read above: without it here the check went stale right
    // after a quiz submit and refused a lesson that had just been passed.
  }, [lessonTasks, taskSubmissions, tasksScore]);

  // Single source of truth for whether the lesson body's Mark-as-complete
  // button should be enabled. Mirrors the runtime guard inside the
  // onComplete handlers, so the FE doesn't even let users click when the
  // 80% quiz threshold hasn't been met.
  const canCompleteLesson = React.useMemo(
    () => !lessonTasks || lessonTasks.length === 0 || areAllTasksCompleted,
    [lessonTasks, areAllTasksCompleted],
  );
  const completeLockReason = React.useMemo(() => {
    if (canCompleteLesson) return undefined;
    if (tasksScore) {
      return `You need 80% on the practice questions — you're at ${Math.round(tasksScore.percentage)}%.`;
    }
    return 'Complete the practice questions (80%) to unlock.';
  }, [canCompleteLesson, tasksScore]);

  // Handle manual mark as complete
  const handleMarkAsComplete = async () => {
    if (!selectedLesson || !enrollmentStatus?.isEnrolled) {
      message.error('You must be enrolled in the course to mark lessons as completed');
      return;
    }

    // Check if tasks need to be completed correctly first (at least 80%)
    if (lessonTasks && lessonTasks.length > 0 && !areAllTasksCompleted) {
      if (tasksScore) {
        message.warning(`You need at least 80% correct to complete this lesson. Your current score is ${Math.round(tasksScore.percentage)}%.`);
      } else {
        message.warning('Please complete all practice questions and achieve at least 80% correct before marking this lesson as complete.');
      }
      return;
    }

    if (isCompletingLesson) {
      return; // Prevent double-click
    }

    try {
      setIsCompletingLesson(true);
      setIsCurrentLessonCompleted(true);

      const updateData = {
        isCompleted: true,
        progressPercentage: 100,
        timeWatched: (selectedLesson.duration || 0) * 60,
      };

      await updateLessonProgress({
        lessonId: selectedLesson.id,
        courseName,
        data: updateData,
      }).unwrap();

      // `invalidatesTags: ['CourseProgress']` on the mutation triggers
      // an automatic refetch — no manual refetch needed.
      message.success('Lesson marked as completed!');
    } catch (error: any) {
      console.error('Error:', error);
      setIsCurrentLessonCompleted(false);
      message.error(error?.data?.message || 'Failed to mark lesson as completed');
    } finally {
      setIsCompletingLesson(false);
    }
  };

  const returnPath = selectedLessonId ? lessonPath(courseName, selectedLessonId) : pathname + search;
  const handleUnauthorized = React.useCallback(() => {
    message.warning('Please log in to access the learning content');
    navigate(signInForLesson(returnPath), { replace: true });
  }, [navigate, returnPath]);

  useEffect(() => {
    if (!isAuthenticated) handleUnauthorized();
  }, [isAuthenticated, handleUnauthorized]);

  useEffect(() => {
    if (lastCompletionTime > 0) {
      const timer = setTimeout(() => {
        refetchUserProgress();
        setLastCompletionTime(0);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [lastCompletionTime, refetchUserProgress]);

  useEffect(() => {
    // Skip syncing while a completion is in flight. Otherwise the
    // optimistic `isCurrentLessonCompleted=true` we set in the click
    // handler can be reverted to false the moment the cache is
    // re-emitted with stale data, forcing the user to click twice.
    if (isCompletingLesson) return;

    if (userProgress?.progress) {
      const currentLessonCompleted = userProgress.progress.find((p: any) => String(p.lessonId) === String(selectedLessonId))?.isCompleted || false;
      setIsCurrentLessonCompleted(currentLessonCompleted);
    }
    // Reset allTasksCorrectlyCompleted when lesson changes
    setAllTasksCorrectlyCompleted(false);
  }, [userProgress?.progress, selectedLessonId, isCompletingLesson]);

  // A quiz score belongs to one lesson: clear it when the lesson changes so
  // the next lesson can't inherit it (and be auto-completed by it).
  useEffect(() => {
    setTasksScore(null);
  }, [selectedLessonId]);

  useEffect(() => {
    if (structureError) {
      console.error('Course structure error:', structureError);
      message.error('Failed to load course structure. Please try refreshing the page.');
    }
    if (progressError) {
      console.error('User progress error:', progressError);
      message.error('Failed to load progress. Please try refreshing the page.');
    }
  }, [structureError, progressError]);

  useEffect(() => {
    console.log('Learning page - Enrollment status:', enrollmentStatus);
  }, [enrollmentStatus]);

  const selectedLesson = lessons.find(lesson => String(lesson.id) === selectedLessonId);

  // Find selected module - check both module lessons and submodule lessons
  const selectedModule = React.useMemo(() => {
    if (!courseStructure || !selectedLessonId) return null;
    
    for (const module of courseStructure) {
      // Check if lesson is directly under module
      if (module.lessons?.some((lesson: CourseLessonDto) => String(lesson.id) === String(selectedLessonId))) {
        return module;
      }
      
      // Check if lesson is in any submodule
      if (module.submodules?.some((submodule: any) => 
        submodule.lessons?.some((lesson: CourseLessonDto) => String(lesson.id) === String(selectedLessonId))
      )) {
        return module;
      }
    }
    
    return null;
  }, [courseStructure, selectedLessonId]);

  const {
    loading: videoLoading,
    otp: vdocipherOTP,
    playbackInfo: vdocipherPlaybackInfo,
    markPlayed: markVdoPlayed,
    refreshNow: refreshVdoOtp,
  } = useVdoCipherOtp({
    videoId:
      !selectedLesson?.isLocked && selectedLesson?.lessonType === 'video' && selectedLesson.useVdoCipher && selectedLesson.vdocipherVideoId
        ? selectedLesson.vdocipherVideoId
        : null,
    onUnauthorized: handleUnauthorized,
  });

  const serverCompleted = userProgress?.progress?.find((l: any) => String(l.lessonId) === String(selectedLessonId))?.isCompleted || false;
  const isSelectedLessonCompleted = serverCompleted || isCurrentLessonCompleted;

  // Completes the selected lesson (PDF or video). Shared by the lesson
  // header's "Mark as complete" button; the viewers don't render their own.
  const completeSelectedLesson = async () => {
    if (!selectedLesson) return;
    try {
      if (!enrollmentStatus?.isEnrolled) {
        message.error('You must be enrolled in the course to mark lessons as completed');
        return;
      }

      // Check if tasks need to be completed correctly first (at least 80%)
      if (lessonTasks && lessonTasks.length > 0 && !areAllTasksCompleted) {
        if (tasksScore) {
          message.warning(`You need at least 80% correct to complete this lesson. Your current score is ${Math.round(tasksScore.percentage)}%.`);
        } else {
          message.warning('Please complete all practice questions and achieve at least 80% correct before marking this lesson as complete.');
        }
        return;
      }

      if (isCompletingLesson) {
        return; // Prevent double-click
      }

      setIsCompletingLesson(true);
      setIsCurrentLessonCompleted(true);

      const updateData = {
        isCompleted: true,
        progressPercentage: 100,
        timeWatched: (selectedLesson.duration || 0) * 60,
      };

      await updateLessonProgress({
        lessonId: selectedLesson.id,
        courseName,
        data: updateData,
      }).unwrap();

      message.success(selectedLesson.lessonType === 'pdf' ? 'PDF lesson completed!' : 'Lesson completed!');
    } catch (error: any) {
      console.error('Error:', error);
      setIsCurrentLessonCompleted(false);
      message.error(error?.data?.message || 'Failed to mark lesson as completed');
    } finally {
      setIsCompletingLesson(false);
    }
  };
  // Passing a lesson's practice questions (80%) completes it, which opens
  // the next lesson: no separate "Mark as complete" click needed.
  const autoCompletedRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (!selectedLesson?.id || selectedLesson.isLocked || isSelectedLessonCompleted) return;
    if (!lessonTasks || lessonTasks.length === 0) return;
    // While a new lesson's questions load, the query still holds the
    // previous lesson's: only act on questions that belong to this lesson.
    if (!lessonTasks.every((task: any) => String(task.lessonId) === String(selectedLesson.id))) return;
    if (!tasksScore || tasksScore.percentage < 80 || !canCompleteLesson) return;
    if (!enrollmentStatus?.isEnrolled || isCompletingLesson) return;
    if (autoCompletedRef.current === selectedLesson.id) return;
    autoCompletedRef.current = selectedLesson.id;
    void completeSelectedLesson();
    // completeSelectedLesson is recreated each render; the ref guards repeats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLesson?.id, selectedLesson?.isLocked, isSelectedLessonCompleted, lessonTasks, tasksScore, canCompleteLesson, enrollmentStatus?.isEnrolled, isCompletingLesson]);

  useEffect(() => {
    console.log('Lesson completion status:', {
      selectedLessonId,
      serverCompleted,
      isCurrentLessonCompleted,
      isSelectedLessonCompleted,
      forceUpdate,
      userProgress: userProgress?.progress?.find((l: any) => String(l.lessonId) === String(selectedLessonId))
    });
  }, [selectedLessonId, isSelectedLessonCompleted, userProgress?.progress, isCurrentLessonCompleted, forceUpdate, serverCompleted]);

  const hasProgressData = userProgress && userProgress.progress && userProgress.progress.length > 0;

  const handleProgressUpdate = React.useCallback((progress: number, lessonId: string | number, duration: number) => {
    if (progress > 0) {
      updateLessonProgress({
        lessonId: String(lessonId),
        courseName,
        data: {
          progressPercentage: Math.round(progress),
          timeWatched: Math.round((progress / 100) * (duration * 60)),
        }
      }).catch(() => {});
    }
  }, [updateLessonProgress, courseName]);

  // Reset the correct scroller when navigating between lessons. On a
  // short screen the site bar and course picker scroll above the player.
  React.useLayoutEffect(() => {
    if (compact) window.scrollTo({ top: 0, behavior: 'instant' });
    else if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [selectedLessonId, compact]);

  React.useLayoutEffect(() => {
    const frame = videoRef.current;
    if (!compact || !frame || document.fullscreenElement) return;
    // Leave the scroll position alone if the student is already below the video.
    if (frame.getBoundingClientRect().bottom <= 0) return;
    if (shortLandscape) frame.scrollIntoView({ block: 'start', behavior: 'instant' });
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [compact, shortLandscape, selectedLessonId]);

  // CONDITIONAL RENDERING
  if (!isAuthenticated) {
    return null;
  }

  if (enrollmentLoading) {
    return (
      <div className="learning-loading">
        <Spinner size={32} label={t('Checking your enrollment…')} />
        <p aria-hidden>{t('Checking your enrollment…')}</p>
      </div>
    );
  }

  if (!enrollmentStatus) {
    return (
      <div className="learning-error">
        <h2>Unable to Load Enrollment Status</h2>
        <p>We're having trouble loading your enrollment information. Please try refreshing the page or contact support.</p>
        <Button 
          type="primary" 
          onClick={() => window.location.reload()}
          style={{ marginTop: '16px' }}
        >
          Refresh Page
        </Button>
      </div>
    );
  }

  if (!enrollmentStatus.isEnrolled) {
    return <CoursePreview course={courseName} />;
  }

  if (enrollmentStatus.isEnrolled && !enrollmentStatus.canAccessLearning) {
    return (
      <div className="learning-pending-approval">
        <div className="pending-content">
          <div className="pending-icon">
            <Clock size={16} />
          </div>
          <h2>Enrollment Pending Approval</h2>
          <p className="pending-message">
            Thank you for enrolling in our course! Your application has been submitted and is currently under review.
          </p>
          <p className="pending-details">
            Our administrator will review your enrollment and contact you within 12 hours. You'll receive access to all learning materials once your enrollment is approved.
          </p>
          <div className="pending-actions">
            <Button 
              type="primary" 
              size="large"
              onClick={() => navigate('/programs/admissions', { replace: true })}
              icon={<Rocket size={16} />}
            >
              Back to Programs
            </Button>
            <Button 
              size="large"
              onClick={() => navigate('/', { replace: true })}
            >
              Go to Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (structureLoading || progressLoading || (resolvedLessonId && !selectedLessonId)) {
    return (
      <div className="learning-loading">
        <Spinner size={32} label={t('Loading course content…')} />
        <p aria-hidden>{t('Loading course content…')}</p>
      </div>
    );
  }

  if (structureError || progressError) {
    return (
      <div className="learning-error">
        <h2>{t('Unable to load course content')}</h2>
        <p>{t('There was an error loading your course. Please try refreshing the page or contact support if the problem persists.')}</p>
        <Button 
          type="primary" 
          onClick={() => window.location.reload()}
          style={{ marginTop: '16px' }}
        >
          {t('Refresh Page')}
        </Button>
      </div>
    );
  }

  if (!courseStructure || courseStructure.length === 0) {
    return (
      <div className="learning-error">
        <h2>{t('No course content available')}</h2>
        <p>{t('The course content is not available at the moment. Please try refreshing the page or contact support.')}</p>
        <Button 
          type="primary" 
          onClick={() => window.location.reload()}
          style={{ marginTop: '16px' }}
        >
          {t('Refresh Page')}
        </Button>
      </div>
    );
  }

  const sidebar = userProgress ? (
    <CourseSidebar
      key={`sidebar-${forceUpdate}`}
      courseStructure={courseStructure}
      userProgress={userProgress}
      selectedLessonId={selectedLessonId}
      onLessonSelect={(id) => {
        setDrawerOpen(false);
        goToLesson(id);
      }}
      collapsed={!compact && collapsed}
      onToggleCollapse={() => setDrawerOpen(false)}
      courseLabel={courseName === 'sat' ? 'SAT Prep' : 'Admissions Program'}
      backTo={
        courseName === 'sat'
          ? { to: applicantLinks.satCourse, label: t('Back to SAT prep') }
          : { to: applicantLinks.admissions, label: t('Back to Admissions course') }
      }
    />
  ) : (
    <div className="sidebar-loading"><Spin size="small" /></div>
  );

  return (
    <Layout className={`learning-page${compact ? ' is-compact' : collapsed ? ' is-focus' : ''}`}>
      {compact ? (
        <Drawer
          rootClassName="lesson-drawer"
          placement="left"
          width="min(92vw, 380px)"
          aria-label={t('Course Content')}
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          closable={false}
          destroyOnClose
          styles={{ body: { padding: 0 } }}
        >
          {sidebar}
        </Drawer>
      ) : (
        <div className={`learning-sidebar-slot${collapsed ? ' is-collapsed' : ''}`}>
          <Sider
            width={320}
            collapsedWidth={0}
            collapsed={collapsed}
            className="learning-sidebar"
            theme="light"
            trigger={null}
          >
            {sidebar}
          </Sider>
          <button
            type="button"
            className="learning-panel-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('Show course content') : t('Hide course content')}
          >
            {collapsed ? <ChevronRight size={16} strokeWidth={2} aria-hidden /> : <ChevronLeft size={16} strokeWidth={2} aria-hidden />}
          </button>
        </div>
      )}

      <Layout className="learning-content" ref={contentRef}>
        <Content className="content-area">
          {compact && (
            <div className="lesson-picker">
              <button
                type="button"
                className="mobile-sidebar-toggle"
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
              >
                <List size={20} aria-hidden />
                {t('Course Content')}
              </button>
              {currentIndex >= 0 && <span>{currentIndex + 1} / {lessons.length}</span>}
            </div>
          )}
          {!selectedLesson ? (
            <div className="no-lesson-selected">
              <h2>{t('Select a lesson to start learning')}</h2>
              <p>{t('Choose a lesson from the sidebar to begin your course.')}</p>
            </div>
          ) : (
            <div className={selectedLesson.lessonType === 'video' && !selectedLesson.isLocked ? 'lesson-container has-video' : 'lesson-container'}>
              {/* Editorial lesson header — renders on all sizes. */}
              <div className="lesson-header-editorial">
                {selectedModule && (
                  <div className="lh-eyebrow">
                    {t('Module')} · {selectedModule.title || t('Untitled Module')}
                  </div>
                )}
                <h1 className="lh-title">
                  {selectedLesson.title || t('Untitled Lesson')}
                </h1>
                <div className="lh-meta">
                  <StatusPill
                    tone="brand"
                    icon={
                      selectedLesson.lessonType === 'video'
                        ? <Video size={13} aria-hidden />
                        : selectedLesson.lessonType === 'pdf' || selectedLesson.lessonType === 'text'
                          ? <FileText size={13} aria-hidden />
                          : <Target size={13} aria-hidden />
                    }
                  >
                    {selectedLesson.lessonType === 'video'
                      ? t('Video')
                      : selectedLesson.lessonType === 'text'
                        ? t('Text lesson')
                      : selectedLesson.lessonType === 'pdf'
                        ? t('PDF')
                        : t('Live session')}
                  </StatusPill>
                  {typeof selectedLesson.duration === 'number' && selectedLesson.duration > 0 && (
                    <StatusPill icon={<Clock size={13} aria-hidden />}>
                      {selectedLesson.duration} {t('min')}
                    </StatusPill>
                  )}
                  {isSelectedLessonCompleted && (
                    <StatusPill tone="success" icon={<CheckCircle2 size={13} aria-hidden />}>
                      {t('Completed')}
                    </StatusPill>
                  )}
                  {selectedModule && (selectedModule.mentorName || selectedModule.mentor?.email) && (
                    <span className="lh-meta__mentor">
                      {t('Mentor')} · <strong>{selectedModule.mentorName || selectedModule.mentor?.email?.split('@')[0]}</strong>
                    </span>
                  )}
                </div>
                {!selectedLesson.isLocked && !isSelectedLessonCompleted && (
                  <div className="lh-action">
                    <button
                      type="button"
                      className="tc-btn tc-btn--primary tc-btn--sm"
                      onClick={() => void completeSelectedLesson()}
                      disabled={!canCompleteLesson || isCompletingLesson}
                      title={!canCompleteLesson ? (completeLockReason ?? 'Complete the practice questions (80%) first.') : undefined}
                    >
                      <CheckCircle2 size={15} aria-hidden />
                      {isCompletingLesson ? 'Saving…' : t('Mark as complete')}
                    </button>
                  </div>
                )}
                {!selectedLesson.isLocked && isSelectedLessonCompleted && nextLesson && !nextLesson.isLocked && (
                  <div className="lh-action">
                    <button
                      type="button"
                      className="tc-btn tc-btn--primary tc-btn--sm"
                      onClick={() => goToLesson(String(nextLesson.id))}
                    >
                      {t('Next lesson')}
                      <ChevronRight size={16} aria-hidden />
                    </button>
                  </div>
                )}
              </div>

              <div className="lesson-content">
                {selectedLesson.isLocked ? (
                  <section className="lesson-locked" aria-label={t('Locked lesson') as string}>
                    <span className="lesson-locked__icon" aria-hidden>
                      <Lock size={22} />
                    </span>
                    <h2>{t('This lesson is locked')}</h2>
                    <p>
                      {previousLesson ? (
                        <>
                          {t('Finish')} <strong>{previousLesson.title}</strong>{' '}
                          {t('and pass its practice questions to unlock this lesson.')}
                        </>
                      ) : (
                        t('Finish the previous lesson to unlock this one.')
                      )}
                    </p>
                    {previousLesson && (
                      <button
                        type="button"
                        className="tc-btn tc-btn--primary tc-btn--sm"
                        onClick={() => goToLesson(String(previousLesson.id))}
                      >
                        <ChevronLeft size={16} aria-hidden />
                        {t('Go to previous lesson')}
                      </button>
                    )}
                  </section>
                ) : !selectedLesson.contentUrl && selectedLesson.lessonType !== 'text' && !selectedLesson.useVdoCipher ? (
                  <div className="lesson-error">
                    <h2>{t('Content not available')}</h2>
                    <p>{t('This lesson has no video/PDF. Please contact support.')}</p>
                  </div>
                ) : selectedLesson.lessonType === 'text' ? (
                  <section className="sat-text-lesson" aria-label="Text lesson">
                    {selectedLesson.isDraft && <p className="sat-text-lesson__draft">Draft lesson · Educator review pending</p>}
                    <SatHtml html={selectedLesson.textContentHtml ?? ''} className="sat-text-lesson__body" />
                    {selectedLesson.textPracticeUrl?.startsWith('/student-hub/sat-prep/practice?') && (
                      <Button onClick={() => navigate(selectedLesson.textPracticeUrl!)}>Practice this skill</Button>
                    )}
                  </section>
                ) : selectedLesson.lessonType === 'video' ? (
                  <div className="video-content" ref={videoRef}>
                    {!compact && isSafariBrowser && (
                      <p className="video-browser-footnote" role="note">
                        <em>
                          {t(
                            'Best viewed in Chrome, Firefox, or Edge — Safari may have issues with the player.',
                          )}
                        </em>
                      </p>
                    )}
                    {selectedLesson.useVdoCipher && selectedLesson.vdocipherVideoId && vdocipherOTP && vdocipherPlaybackInfo ? (
                      <VdoCipherPlayer
                        lessonUrl={new URL(returnPath, window.location.origin).href}
                        videoId={selectedLesson.vdocipherVideoId}
                        otp={vdocipherOTP}
                        playbackInfo={vdocipherPlaybackInfo}
                        title={selectedLesson.title || 'Untitled Video'}
                        isCompleted={isSelectedLessonCompleted}
                        canComplete={canCompleteLesson}
                        completeLockReason={completeLockReason}
                        onProgressUpdate={(progress) => {
                          if (progress > 0 && selectedLesson.id && selectedLesson.duration) {
                            handleProgressUpdate(progress, selectedLesson.id, selectedLesson.duration);
                          }
                        }}
                        onComplete={completeSelectedLesson}
                        onPlay={markVdoPlayed}
                        onTrackingUnavailable={markVdoPlayed}
                        onRequestNewOtp={refreshVdoOtp}
                        showCompleteAction={false}
                      />
                    ) : (
                      <div className="video-placeholder" role="status">
                        {videoLoading ? (
                          <Spinner size={32} label={t('course.loadingContent')} />
                        ) : (
                          <>
                            <span>{t('course.videoUnavailable')}</span>
                            {selectedLesson.useVdoCipher && selectedLesson.vdocipherVideoId && (
                              <button type="button" className="tc-btn tc-btn--secondary" onClick={() => void refreshVdoOtp()}>
                                {t('studentHub.dashboard.retry')}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ) : selectedLesson.lessonType === 'pdf' ? (
                  selectedLesson.contentUrl ? (
                    <div className="pdf-content-wrapper">
                      <React.Suspense fallback={<Spinner size={32} label={t('course.loadingContent')} />}>
                        <PDFViewer
                          focusMode={collapsed && !compact}
                          key={`${selectedLesson.id}-${forceUpdate}`}
                          pdfUrl={selectedLesson.contentUrl}
                          lessonId={selectedLesson.id || ''}
                          title={selectedLesson.title || 'Untitled PDF'}
                          canComplete={canCompleteLesson}
                          completeLockReason={completeLockReason}
                          onComplete={completeSelectedLesson}
                          showCompleteAction={false}
                          isCompleted={isSelectedLessonCompleted}
                        />
                      </React.Suspense>
                    </div>
                  ) : (
                    <div className="pdf-error">
                      <h3>PDF Content Not Available</h3>
                      <p>This lesson's PDF content is not available at the moment. Please try again later or contact support.</p>
                    </div>
                  )
                ) : selectedLesson.lessonType === 'live_session' ? (
                  <section className="live-session-card" aria-label="Live session details">
                    <div className="live-session-card__label">
                      {t('Live classes')}
                    </div>
                    <LiveClassSchedule lessonId={selectedLesson.id} />
                  </section>
                ) : (
                  <div className="unknown-lesson-type">
                    <h3>Unknown Lesson Type</h3>
                    <p>This lesson type is not supported yet.</p>
                  </div>
                )}

                {/* About This Lesson - Show immediately after video/PDF */}
                {selectedLesson.description && !selectedLesson.isLocked && (
                  <div className="lesson-description">
                    <h3>About This Lesson</h3>
                    <p>{selectedLesson.description}</p>
                  </div>
                )}

                {/* Task Submission Component - Show after About This Lesson */}
                {selectedLesson && selectedLesson.id && !selectedLesson.isLocked && (
                  <TaskSubmission
                    lessonId={selectedLesson.id}
                    onAllTasksCorrectlyCompleted={() => {
                      setAllTasksCorrectlyCompleted(true);
                    }}
                    onTasksScoreUpdate={(correctCount, totalCount, percentage) => {
                      // Keep the same object when nothing changed: this callback is
                      // re-created every render, and the quiz re-reports its score
                      // whenever it changes, so a fresh object here looped forever.
                      setTasksScore((prev) =>
                        prev && prev.correct === correctCount && prev.total === totalCount && prev.percentage === percentage
                          ? prev
                          : { correct: correctCount, total: totalCount, percentage },
                      );
                      if (percentage >= 80) {
                        setAllTasksCorrectlyCompleted(true);
                      } else {
                        setAllTasksCorrectlyCompleted(false);
                      }
                    }}
                    onTaskComplete={async () => {
                      // Refetch task submissions to update the score
                      // The score update will be handled by onTasksScoreUpdate
                    }}
                  />
                )}

             
              </div>
            </div>
          )}
        </Content>
      </Layout>
    </Layout>
  );
};

/** The lesson player is student-facing: it gets the student antd theme. */
const LearningRoute: React.FC<LearningPageProps> = (props) => (
  <StudentThemeProvider>
    <LearningPage {...props} />
  </StudentThemeProvider>
);

export default LearningRoute;
