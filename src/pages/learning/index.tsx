import React, { useState, useEffect } from 'react';
import { Layout, Button, message, Spin } from 'antd';
import { PanelLeftClose, PanelLeftOpen, Clock, Rocket, Video, FileText, ChevronLeft, ChevronRight, CheckCircle2, Target, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useGetCourseStructureQuery, useGetUserProgressQuery, useUpdateLessonProgressMutation, useGetEnrollmentStatusQuery, useGetTasksByLessonQuery, useGetLessonTaskSubmissionsQuery } from 'src/app/services/courses';
import type { CourseModuleDto, CourseLessonDto } from 'src/app/services/courses';
import CourseSidebar from './components/CourseSidebar';
import VideoPlayer from './components/VideoPlayer';
import VdoCipherPlayer from './components/VdoCipherPlayer';
import PDFViewer from './components/PDFViewer';
import TaskSubmission from './components/TaskSubmission';
import LiveClassSchedule from './components/LiveClassSchedule';
import SatHtml from 'src/components/sat-prep/SatHtml';
import 'src/pages/student-hub/sat-prep/sat-text-lesson.scss';
import { ACCESS_TOKEN } from 'src/constants/storage';
import './index.scss';
import CoursePreview from './CoursePreview';
import { useDispatch } from 'react-redux';
import { coursesApi } from 'src/app/services/courses';
import { useTypedSelector } from 'src/app/store';
import { baseUrl } from 'src/app/services/api/const';

import StudentThemeProvider from 'src/lib/antd/StudentThemeProvider';
import { Spinner, StatusPill } from 'src/components/student-hub/ui';
import { applicantLinks } from 'src/lib/applicantWorkspace';
const { Sider, Content } = Layout;

const LAST_VIEWED_KEY = 'topcoach-last-viewed-lesson';

interface LearningPageProps {}

const LearningPage: React.FC<LearningPageProps> = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  
  // Check authentication
  const isAuthenticated = useTypedSelector((state) => state.auth.isAuthenticated);
  const [collapsedMobile, setCollapsedMobile] = useState(false);
  
  // ALL STATE HOOKS - MUST BE DECLARED BEFORE ANY CONDITIONAL LOGIC
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [vdocipherOTP, setVdocipherOTP] = useState<string | null>(null);
  const [vdocipherPlaybackInfo, setVdocipherPlaybackInfo] = useState<string | null>(null);
  const [isLoadingOTP, setIsLoadingOTP] = useState(false);
  const [lastCompletionTime, setLastCompletionTime] = useState<number>(0);
  const [isCurrentLessonCompleted, setIsCurrentLessonCompleted] = useState(false);
  const [forceUpdate, setForceUpdate] = useState(0);

  // Detect Safari for the small in-header browser-compat badge. The
  // VdoCipher player has issues there; we surface the hint inline next
  // to the lesson meta instead of a giant yellow banner above the
  // video. Mirrors the detection logic in VdoCipherPlayer.
  const isSafariBrowser = React.useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent;
    return /Safari/.test(ua) && !/Chrome/.test(ua) && !/Chromium/.test(ua);
  }, []);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isCompletingLesson, setIsCompletingLesson] = useState(false);

  // Get courseName from URL query params, or from enrollment, or default to 'admissions'
  const searchParams = new URLSearchParams(window.location.search);
  const urlCourseName = searchParams.get('course') as 'admissions' | 'sat' | null;

  // API hooks - ALL HOOKS MUST BE DECLARED BEFORE ANY CONDITIONAL LOGIC
  // If courseName is in URL, use it; otherwise get from enrollment
  const { data: enrollmentStatus, isLoading: enrollmentLoading } = useGetEnrollmentStatusQuery(
    urlCourseName || undefined
  );
  const courseName = urlCourseName || enrollmentStatus?.enrollment?.courseName || 'admissions';
  
  const { data: courseStructure, isLoading: structureLoading, error: structureError, refetch: refetchCourseStructure } = useGetCourseStructureQuery(courseName, {
    refetchOnMountOrArgChange: true,
    skip: !enrollmentStatus?.canAccessLearning,
  });
  const { data: userProgress, isLoading: progressLoading, error: progressError, refetch: refetchUserProgress } = useGetUserProgressQuery(courseName, {
    refetchOnMountOrArgChange: true,
    skip: !enrollmentStatus?.canAccessLearning,
  });
  const [updateLessonProgress] = useUpdateLessonProgressMutation();

  // Helper function to get all lessons in order (including from submodules)
  const getAllLessonsInOrder = React.useCallback((courseStructure: CourseModuleDto[]) => {
    const allLessons: (CourseLessonDto & { moduleId: string; moduleTitle: string; submoduleId?: string; submoduleTitle?: string })[] = [];
    courseStructure.forEach((module: CourseModuleDto) => {
      // Add lessons directly under module
      if (module.lessons && Array.isArray(module.lessons)) {
        // Submodule lessons can also appear here; they're added below in
        // submodule order (same order as the sidebar and the server's locks).
        module.lessons.filter((lesson: CourseLessonDto) => !lesson.submoduleId).forEach((lesson: CourseLessonDto) => {
          allLessons.push({
            ...lesson,
            moduleId: module.id,
            moduleTitle: module.title
          });
        });
      }
      // Add lessons from submodules
      if (module.submodules && Array.isArray(module.submodules)) {
        module.submodules.forEach((submodule: any) => {
          if (submodule.lessons && Array.isArray(submodule.lessons)) {
            submodule.lessons.forEach((lesson: CourseLessonDto) => {
              allLessons.push({
                ...lesson,
                moduleId: module.id,
                moduleTitle: module.title,
                submoduleId: submodule.id,
                submoduleTitle: submodule.title
              });
            });
          }
        });
      }
    });
    return allLessons;
  }, []);

  // Helper function to find the next incomplete lesson (including from submodules)
  const findNextIncompleteLesson = React.useCallback((courseStructure: any[], userProgress: any) => {
    if (!userProgress?.progress) return null;
    
    const completedLessonIds = new Set(
      userProgress.progress
        .filter((p: any) => p.isCompleted)
        .map((p: any) => String(p.lessonId))
    );
    
    for (const module of courseStructure) {
      // Check direct lessons
      if (module.lessons) {
        for (const lesson of module.lessons) {
          if (!lesson.submoduleId && !lesson.isLocked && !completedLessonIds.has(String(lesson.id))) {
            return lesson;
          }
        }
      }
      // Check lessons in submodules
      if (module.submodules) {
        for (const submodule of module.submodules) {
          if (submodule.lessons) {
            for (const lesson of submodule.lessons) {
              if (!lesson.isLocked && !completedLessonIds.has(String(lesson.id))) {
                return lesson;
              }
            }
          }
        }
      }
    }
    
    return null;
  }, []);

  // Navigation helpers
  const getAdjacentLessons = React.useCallback(() => {
    if (!courseStructure || !selectedLessonId) {
      return { previousLesson: null, nextLesson: null, currentIndex: -1, totalLessons: 0 };
    }

    const allLessons = getAllLessonsInOrder(courseStructure);
    const currentIndex = allLessons.findIndex(lesson => String(lesson.id) === String(selectedLessonId));
    
    return {
      previousLesson: currentIndex > 0 ? allLessons[currentIndex - 1] : null,
      nextLesson: currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null,
      currentIndex,
      totalLessons: allLessons.length
    };
  }, [courseStructure, selectedLessonId, getAllLessonsInOrder]);

  const { previousLesson, nextLesson, currentIndex, totalLessons } = getAdjacentLessons();

  const handlePreviousLesson = () => {
    if (previousLesson) {
      const lessonId = String(previousLesson.id);
      setSelectedLessonId(lessonId);
      const courseSpecificKey = `${LAST_VIEWED_KEY}-${courseName}`;
      const courseSpecificLegacyKey = `topcoach-selected-lesson-${courseName}`;
      localStorage.setItem(courseSpecificLegacyKey, lessonId);
      localStorage.setItem(courseSpecificKey, JSON.stringify({ id: lessonId, ts: Date.now() }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNextLesson = () => {
    if (nextLesson) {
      const lessonId = String(nextLesson.id);
      setSelectedLessonId(lessonId);
      const courseSpecificKey = `${LAST_VIEWED_KEY}-${courseName}`;
      const courseSpecificLegacyKey = `topcoach-selected-lesson-${courseName}`;
      localStorage.setItem(courseSpecificLegacyKey, lessonId);
      localStorage.setItem(courseSpecificKey, JSON.stringify({ id: lessonId, ts: Date.now() }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Generate VdoCipher OTP function
  const generateVdoCipherOTP = React.useCallback(async (videoId: string) => {
    try {
      setIsLoadingOTP(true);
      const token = localStorage.getItem(ACCESS_TOKEN);
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      // Extract and clean domain from current location
      // VdoCipher requires clean domain format (no protocol, no www, no port for production)
      let domain = window.location.hostname;
      
      // Remove 'www.' prefix if present
      if (domain.startsWith('www.')) {
        domain = domain.substring(4);
      }
      
      // Build domain list for whitelisting
      // Note: Domain must be whitelisted in VdoCipher dashboard first
      const domains: string[] = [];
      
      if (domain === 'localhost' || domain === '127.0.0.1') {
        // For localhost, include both variants
        domains.push('localhost');
        domains.push('127.0.0.1');
      } else {
        // For production, use clean domain (no port)
        domains.push(domain);
        // Also include with port for development/staging if port is present and not standard
        const port = window.location.port;
        if (port && port !== '80' && port !== '443') {
          domains.push(`${domain}:${port}`);
        }
      }

      console.log('Extracted domains for VdoCipher OTP:', domains);

      const response = await fetch(`${baseUrl}/vdocipher/generate-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          videoId,
          ttl: 300,
          domain: domains, // Pass array of allowed domains
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
        throw new Error(`Failed to generate OTP: ${response.status} - ${errorData.message || 'Unknown error'}`);
      }

      const data = await response.json();
      setVdocipherOTP(data.otp);
      setVdocipherPlaybackInfo(data.playbackInfo);
      
      console.log('VdoCipher OTP generated successfully for domain:', domain);
    } catch (error) {
      console.error('Failed to generate VdoCipher OTP:', error);
      message.error('Failed to load secure video. Please try again.');
    } finally {
      setIsLoadingOTP(false);
    }
  }, []);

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


  // ALL useEffect HOOKS
  useEffect(() => {
    if (!isAuthenticated) {
      message.warning('Please log in to access the learning content');
      navigate('/auth/signin', { replace: true });
    }
  }, [isAuthenticated, navigate]);


  useEffect(() => {
    setVdocipherOTP(null);
    setVdocipherPlaybackInfo(null);
  }, [selectedLessonId]);

  useEffect(() => {
    if (lastCompletionTime > 0) {
      const timer = setTimeout(() => {
        refetchUserProgress();
        setLastCompletionTime(0);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [lastCompletionTime, refetchUserProgress]);

  // SINGLE EFFECT FOR LESSON INITIALIZATION - This runs once when course data is loaded
  useEffect(() => {
    // Only run once when we have course structure and haven't initialized yet.
    // Also wait for progress (loaded or failed): picking the next lesson to
    // take needs it, and a locked saved lesson falls back to that lesson.
    if (!courseStructure || courseStructure.length === 0 || isInitialized || progressLoading) {
      return;
    }

    console.log('Initializing lesson selection...');

    // Helper function to check if lesson exists in course structure (including submodules)
    const lessonExists = (lessonId: string) => {
      return courseStructure.some(module => {
        // Check lessons directly under module
        if (module.lessons?.some(lesson => String(lesson.id) === String(lessonId))) {
          return true;
        }
        // Check lessons in submodules
        if (module.submodules) {
          return module.submodules.some(submodule =>
            submodule.lessons?.some(lesson => String(lesson.id) === String(lessonId))
          );
        }
        return false;
      });
    };

    // Try to restore last viewed lesson - use course-specific keys
    const courseSpecificKey = `${LAST_VIEWED_KEY}-${courseName}`;
    const courseSpecificLegacyKey = `topcoach-selected-lesson-${courseName}`;
    const lastViewedRaw = localStorage.getItem(courseSpecificKey);
    const legacySelected = localStorage.getItem(courseSpecificLegacyKey);

    let lastSelectedLessonId: string | null = null;

    // Parse last viewed lesson
    if (lastViewedRaw) {
      try {
        const parsed = JSON.parse(lastViewedRaw);
        if (parsed && parsed.id) {
          lastSelectedLessonId = String(parsed.id);
          console.log('Found last viewed lesson:', lastSelectedLessonId, 'for course:', courseName);
        }
      } catch (e) {
        console.error('Failed to parse last viewed lesson:', e);
      }
    } else if (legacySelected) {
      lastSelectedLessonId = String(legacySelected);
      console.log('Found legacy selected lesson:', lastSelectedLessonId, 'for course:', courseName);
    }

    // Validate and set the lesson
    // A saved lesson that's locked (Admissions opens lessons in order)
    // falls through to the next lesson the student can actually take.
    const isLockedLesson = (lessonId: string) =>
      courseStructure.some((module: any) =>
        (module.lessons ?? []).some((l: any) => String(l.id) === String(lessonId) && l.isLocked) ||
        (module.submodules ?? []).some((sm: any) =>
          (sm.lessons ?? []).some((l: any) => String(l.id) === String(lessonId) && l.isLocked),
        ),
      );
    if (lastSelectedLessonId && lessonExists(lastSelectedLessonId) && !isLockedLesson(lastSelectedLessonId)) {
      console.log('Restoring lesson:', lastSelectedLessonId, 'for course:', courseName);
      setSelectedLessonId(lastSelectedLessonId);
      // Sync both storage keys with course-specific keys
      localStorage.setItem(courseSpecificLegacyKey, lastSelectedLessonId);
      localStorage.setItem(courseSpecificKey, JSON.stringify({ id: lastSelectedLessonId, ts: Date.now() }));
    } else {
      // Invalid or no saved lesson - pick a default
      if (lastSelectedLessonId) {
        console.log('Saved lesson not found in course structure, clearing...');
        localStorage.removeItem(courseSpecificLegacyKey);
        localStorage.removeItem(courseSpecificKey);
      }

      // Try next incomplete lesson, or fall back to first lesson
      const nextIncompleteLesson = userProgress ? findNextIncompleteLesson(courseStructure, userProgress) : null;
      if (nextIncompleteLesson) {
        const nid = String(nextIncompleteLesson.id);
        console.log('Setting next incomplete lesson:', nid, 'for course:', courseName);
        setSelectedLessonId(nid);
        localStorage.setItem(courseSpecificLegacyKey, nid);
        localStorage.setItem(courseSpecificKey, JSON.stringify({ id: nid, ts: Date.now() }));
      } else {
        // Try to find first lesson from modules or submodules
        let firstLesson = courseStructure[0]?.lessons?.[0];
        if (!firstLesson && courseStructure[0]?.submodules?.[0]?.lessons?.[0]) {
          firstLesson = courseStructure[0].submodules[0].lessons[0];
        }
        if (firstLesson?.id) {
          const fid = String(firstLesson.id);
          console.log('Setting first lesson:', fid, 'for course:', courseName);
          setSelectedLessonId(fid);
          localStorage.setItem(courseSpecificLegacyKey, fid);
          localStorage.setItem(courseSpecificKey, JSON.stringify({ id: fid, ts: Date.now() }));
        }
      }
    }

    // Mark as initialized so this doesn't run again
    setIsInitialized(true);
  }, [courseStructure, userProgress, progressLoading, isInitialized, findNextIncompleteLesson, courseName]);
  
  // Update localStorage when lesson changes (but only after initialization)
  // Store with courseName to avoid conflicts between courses
  useEffect(() => {
    if (selectedLessonId && isInitialized && courseName) {
      const lessonIdStr = String(selectedLessonId);
      localStorage.setItem(`topcoach-selected-lesson-${courseName}`, lessonIdStr);
      localStorage.setItem(`${LAST_VIEWED_KEY}-${courseName}`, JSON.stringify({ id: lessonIdStr, ts: Date.now() }));
      console.log('Updated localStorage with lesson:', lessonIdStr, 'for course:', courseName);
    }
  }, [selectedLessonId, isInitialized, courseName]);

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

  // Find selected lesson - check both module lessons and submodule lessons
  const selectedLesson = React.useMemo(() => {
    if (!courseStructure || !selectedLessonId) return null;
    
    for (const module of courseStructure) {
      // Check lessons directly under module
      if (module.lessons) {
        const lesson = module.lessons.find((lesson: CourseLessonDto) => String(lesson.id) === String(selectedLessonId));
        if (lesson) return lesson;
      }
      
      // Check lessons in submodules
      if (module.submodules) {
        for (const submodule of module.submodules) {
          if (submodule.lessons) {
            const lesson = submodule.lessons.find((lesson: CourseLessonDto) => String(lesson.id) === String(selectedLessonId));
            if (lesson) return lesson;
          }
        }
      }
    }
    
    return null;
  }, [courseStructure, selectedLessonId]);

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

  useEffect(() => {
    if (selectedLesson?.useVdoCipher && selectedLesson?.vdocipherVideoId && !vdocipherOTP) {
      console.log('Generating VdoCipher OTP for video:', selectedLesson.vdocipherVideoId);
      generateVdoCipherOTP(selectedLesson.vdocipherVideoId);
    }
  }, [selectedLesson, vdocipherOTP, generateVdoCipherOTP]);

  useEffect(() => {
    if (selectedLesson) {
      console.log('Selected lesson data:', {
        id: selectedLesson.id,
        title: selectedLesson.title,
        lessonType: selectedLesson.lessonType,
        useVdoCipher: selectedLesson.useVdoCipher,
        vdocipherVideoId: selectedLesson.vdocipherVideoId,
        contentUrl: selectedLesson.contentUrl,
        vdocipherOTP,
        vdocipherPlaybackInfo,
        isLoadingOTP
      });
    }
  }, [selectedLesson, vdocipherOTP, vdocipherPlaybackInfo, isLoadingOTP]);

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

  const goToLesson = (lessonId: string) => {
    const id = String(lessonId);
    setSelectedLessonId(id);
    localStorage.setItem(`topcoach-selected-lesson-${courseName}`, id);
    localStorage.setItem(`${LAST_VIEWED_KEY}-${courseName}`, JSON.stringify({ id, ts: Date.now() }));
  };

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

  if (structureLoading || progressLoading) {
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

  return (
    // Focus mode: with the sidebar folded on desktop, the lesson takes the
    // whole width, its header shrinks to one row and the document grows.
    <Layout className={`learning-page${collapsed && !collapsedMobile ? ' is-focus' : ''}`}>
      {/* Slot + edge handle, the same pattern as the student workspace panel:
          the sidebar folds to nothing and the oval handle stays on its edge. */}
      <div className={`learning-sidebar-slot${collapsed ? ' is-collapsed' : ''}`}>
      <Sider
        width={320}
        collapsedWidth={0}
        collapsed={collapsed}
        className="learning-sidebar"
        theme="light"
        
        trigger={null}
        breakpoint="md"
        onBreakpoint={(broken) => {
          if (broken) {
            // Switching to mobile: collapse sidebar if not already collapsed
            if (!collapsed) {
              setCollapsedMobile(true);
              setCollapsed(true);
            }
          } else {
            // Switching to desktop: reset mobile state and open sidebar by default
            setCollapsedMobile(false);
            setCollapsed(false); // Open sidebar by default on desktop
          }
        }}
      >
        {courseStructure && userProgress ? (
          <CourseSidebar
            key={`sidebar-${forceUpdate}`}
            courseStructure={courseStructure}
            userProgress={userProgress}
            selectedLessonId={selectedLessonId}
            onLessonSelect={(lessonId) => {
              const lessonIdStr = String(lessonId);
              setSelectedLessonId(lessonIdStr);
              const courseSpecificKey = `${LAST_VIEWED_KEY}-${courseName}`;
              const courseSpecificLegacyKey = `topcoach-selected-lesson-${courseName}`;
              localStorage.setItem(courseSpecificLegacyKey, lessonIdStr);
              localStorage.setItem(courseSpecificKey, JSON.stringify({ id: lessonIdStr, ts: Date.now() }));
            }}
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed(!collapsed)}
            courseLabel={courseName === 'sat' ? 'SAT Prep' : 'Admissions Program'}
            backTo={
              courseName === 'sat'
                ? { to: applicantLinks.satCourse, label: t('Back to SAT prep') }
                : { to: applicantLinks.admissions, label: t('Back to Admissions course') }
            }
          />
        ) : (
          <div className="sidebar-loading">
            <Spin size="small" />
            <p>Loading sidebar...</p>
          </div>
        )}
      </Sider>
        {!collapsedMobile && (
          <button
            type="button"
            className="learning-panel-toggle"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? t('Show course content') : t('Hide course content')}
          >
            {collapsed ? <ChevronRight size={16} strokeWidth={2} aria-hidden /> : <ChevronLeft size={16} strokeWidth={2} aria-hidden />}
          </button>
        )}
      </div>
      
      <Layout className="learning-content">
        <Content className="content-area">
          {!selectedLesson ? (
            <div className="no-lesson-selected">
              <h2>{t('Select a lesson to start learning')}</h2>
              <p>{t('Choose a lesson from the sidebar to begin your course.')}</p>
            </div>
          ) : (
            <div className="lesson-container">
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
                  <div className="video-content">
                    {isSafariBrowser && (
                      <p className="video-browser-footnote" role="note">
                        <em>
                          {t(
                            'Best viewed in Chrome, Firefox, or Edge — Safari may have issues with the player.',
                          )}
                        </em>
                      </p>
                    )}
                    {selectedLesson.useVdoCipher && selectedLesson.vdocipherVideoId && vdocipherOTP && vdocipherPlaybackInfo && (
                      <VdoCipherPlayer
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
                        showCompleteAction={false}
                      />
                    )}
                  </div>
                ) : selectedLesson.lessonType === 'pdf' ? (
                  selectedLesson.contentUrl ? (
                    <div className="pdf-content-wrapper">
                      <PDFViewer
                        focusMode={collapsed && !collapsedMobile}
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
