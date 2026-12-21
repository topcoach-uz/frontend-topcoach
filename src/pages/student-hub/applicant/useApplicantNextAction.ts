import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTypedSelector } from 'src/app/store';
import { useGetMyCounselorMeetingsQuery } from 'src/app/services/orgMeetingsApi';
import { useActiveStudentSchools } from 'src/hooks/useSchoolSupport';
import { confirmedSlot, splitMeetings } from 'src/lib/orgMeetings';
import { schoolLabelFor } from './schoolTaskLabels';
import {
  useGetCollegeApplicationsQuery,
  useGetScholarshipApplicationsQuery,
} from 'src/app/services/student-hub/applicationTrackingApi';
import { useGetOverviewFeedbackQuery } from 'src/app/services/student-hub/applicantOverviewApi';
import { useGetDocumentsQuery } from 'src/app/services/student-hub/documentManagementApi';
import { useGetMyMentoringProgramsQuery } from 'src/app/services/studentProgramsApi';
import { useGetMySessionsQuery } from 'src/app/services/sessions';
import {
  useGetEnrollmentStatusQuery,
  useGetUserProgressQuery,
} from 'src/app/services/courses';
import {
  useGetMajorMatchStatusQuery,
  useGetLatestMm3ReportQuery,
} from 'src/app/services/student-hub/majorMatchApi';
import { applicantLinks } from 'src/lib/applicantWorkspace';
import { getTranslation } from 'src/lib/i18n/translationUtils';
import { useApplicantOverview } from './ApplicantOverviewContext';
import {
  applicantDegreeOrNull,
  assessmentState,
  hasAssessmentDraft,
  safeMeetingLink,
} from './applicantOverviewModel';
import {
  unwrapSessions,
  sessionDurationMinutes,
  splitSessions,
  needsRating,
} from './studentSessionsModel';
import {
  lessonEnd,
  plannedMinutes,
  mentorTaskLink,
} from '../full-support/fullSupportOverviewModel';
import { programDisplayName, programUrl } from '../my-programs/programModel';
import {
  selectOverviewAction,
  safeEssayNoticePath,
  type OverviewSession,
  type OverviewWorkItem,
} from './overviewNextAction';

function readAcknowledgements(key: string): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(stored)
      ? stored
          .filter((value): value is string => typeof value === 'string')
          .slice(-100)
      : [];
  } catch {
    return [];
  }
}

export function useApplicantNextAction() {
  const overview = useApplicantOverview();
  const data = overview.currentData;
  const userId = useTypedSelector((state) => state.auth.profile?.id);
  const profile = data?.profile;
  const degree = applicantDegreeOrNull(profile?.targetDegree);
  const skip = !userId || !data;
  const { active: schools, loading: schoolsLoading } =
    useActiveStudentSchools(!skip);
  const schoolNames = schoolLabelFor(userId);
  const options = {
    skip,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  };
  const applicationsQuery = useGetCollegeApplicationsQuery(
    { page: 1, limit: 100 },
    { ...options, skip: skip || !profile?.id },
  );
  const scholarshipsQuery = useGetScholarshipApplicationsQuery(
    { page: 1, limit: 100 },
    { ...options, skip: skip || !profile?.id },
  );
  const programsQuery = useGetMyMentoringProgramsQuery(undefined, options);
  const sessionsQuery = useGetMySessionsQuery(undefined, options);
  const schoolMeetingsQuery = useGetMyCounselorMeetingsQuery(userId || '', {
    ...options,
    skip: skip || !schools?.length,
    pollingInterval: 60000,
  });
  const notificationsQuery = useGetOverviewFeedbackQuery(userId || '', options);
  const documentsQuery = useGetDocumentsQuery(
    { page: 1, limit: 100 },
    {
      ...options,
      skip:
        skip ||
        !profile?.id ||
        (data?.documents.state === 'ready' && data.documents.data.total === 0),
    },
  );
  const enrollmentQuery = useGetEnrollmentStatusQuery('admissions', options);
  const learningQuery = useGetUserProgressQuery('admissions', {
    ...options,
    skip: skip || enrollmentQuery.currentData?.canAccessLearning !== true,
  });
  const needsAssessment = !!profile?.id && degree === 'bachelor';
  const assessmentOptions = {
    skip: !needsAssessment,
    refetchOnMountOrArgChange: true,
    refetchOnFocus: true,
  };
  const statusQuery = useGetMajorMatchStatusQuery(
    profile?.id || '',
    assessmentOptions,
  );
  const reportQuery = useGetLatestMm3ReportQuery(
    profile?.id || '',
    assessmentOptions,
  );
  const [now, setNow] = useState(Date.now);
  const [memory, setMemory] = useState<Record<string, string[]>>({});
  const acknowledgementKey = `topcoach:overview:${userId || 'signed-out'}:acknowledged`;
  const acknowledged = useMemo(
    () =>
      new Set(
        memory[acknowledgementKey] || readAcknowledgements(acknowledgementKey),
      ),
    [memory, acknowledgementKey],
  );
  const acknowledge = useCallback(
    (key?: string) => {
      if (!key || !userId) return;
      const values = [...new Set([...acknowledged, key])].slice(-100);
      setMemory((previous) => ({ ...previous, [acknowledgementKey]: values }));
      try {
        localStorage.setItem(acknowledgementKey, JSON.stringify(values));
      } catch {}
    },
    [acknowledged, acknowledgementKey, userId],
  );
  useEffect(() => {
    const update = () => setNow(Date.now());
    const interval = window.setInterval(update, 30000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', update);
    };
  }, []);

  const queries = [
    applicationsQuery,
    scholarshipsQuery,
    programsQuery,
    sessionsQuery,
    notificationsQuery,
    documentsQuery,
    enrollmentQuery,
    learningQuery,
    statusQuery,
    reportQuery,
    schoolMeetingsQuery,
  ];
  const loading =
    schoolsLoading ||
    queries.some(
      (query) =>
        query.isLoading ||
        (!query.isUninitialized &&
          query.isFetching &&
          query.currentData === undefined),
    );
  const failed = queries.some((query) => query.isError);
  const sourceFailure =
    !!data &&
    [data.applications, data.tasks, data.documents, data.sessions].some(
      (section) => section.state === 'error',
    );
  const applicationsSection =
    data?.applications.state === 'ready' ? data.applications.data : null;
  const fullApplications = Array.isArray(applicationsQuery.currentData?.data)
    ? applicationsQuery.currentData.data
    : null;
  const applications = fullApplications
    ? fullApplications.map((app) => {
        const related = app.university?.name;
        const relatedName =
          typeof related === 'string'
            ? related
            : related?.en || related?.uz || related?.ru || related?.kk;
        return {
          id: app.id,
          universityName:
            getTranslation(app.universityName) || relatedName || null,
          major: app.major || null,
          degreeLevel: applicantDegreeOrNull(app.degreeLevel),
          status: app.status,
          deadline: app.deadline || null,
        };
      })
    : [
        ...(applicationsSection?.active.items || []),
        ...(applicationsSection?.shortlist.items || []),
      ];
  const applicationTotal = fullApplications
    ? applicationsQuery.currentData!.total
    : (applicationsSection?.total ?? null);
  const applicationsComplete =
    applicationTotal !== null &&
    Number.isFinite(applicationTotal) &&
    applications.length === applicationTotal;
  const shortlistTotal = applicationsComplete
    ? applications.filter((app) => app.status === 'researching').length
    : (applicationsSection?.shortlist.total ?? null);
  const applicationCount = applicationsComplete
    ? applications.filter((app) => app.status !== 'researching').length
    : (applicationsSection?.active.total ?? null);
  const workspace = programsQuery.currentData?.data;
  const activePrograms = (workspace?.programs || []).filter(
    (program) =>
      program.state === 'active' &&
      (!program.accessEndsAt || Date.parse(program.accessEndsAt) > now),
  );
  const tasks: OverviewWorkItem[] =
    data?.tasks.state === 'ready'
      ? data.tasks.data.items.map((task) => ({
          id: `personal:${task.id}`,
          title: task.title,
          dueDate: task.dueDate,
          status: task.status,
          source: 'personal',
          to: `${applicantLinks.tasks}?status=all&action=edit&task=${encodeURIComponent(task.id)}`,
        }))
      : [];
  const mentorTasks = [
    ...activePrograms
      .filter((program) =>
        (program.capabilities || program.enabledTools || ['tasks']).includes(
          'tasks',
        ),
      )
      .flatMap((program) => program.tasks),
    ...(workspace?.unscopedTasks || []),
  ];
  for (const task of new Map(
    mentorTasks.map((item) => [item.id, item]),
  ).values()) {
    if (['approved', 'submitted'].includes(task.status)) continue;
    tasks.push({
      id: `mentor:${task.id}`,
      title: task.task,
      status: task.status,
      dueDate: task.deadline,
      source: 'mentor',
      mentorName: task.mentorName,
      to: mentorTaskLink(task.id),
    });
  }
  tasks.sort(
    (first, second) =>
      (Date.parse(first.dueDate || '') || Infinity) -
        (Date.parse(second.dueDate || '') || Infinity) ||
      first.id.localeCompare(second.id),
  );
  const sessionMap = new Map<string, OverviewSession>();
  const schoolMeetings = splitMeetings(
    (schoolMeetingsQuery.isError ? [] : schoolMeetingsQuery.currentData || []).filter(meeting =>
      meeting.studentUserId === userId && schools?.some(seat => seat.organization.id === meeting.orgId)),
    now,
  );
  for (const meeting of schoolMeetings.upcoming) {
    const slot = confirmedSlot(meeting);
    if (!slot) continue;
    sessionMap.set(`school:${meeting.id}`, {
      id: `school:${meeting.id}`,
      date: slot.startsAt,
      durationMinutes:
        (Date.parse(slot.endsAt) - Date.parse(slot.startsAt)) / 60000,
      mentorName: schoolNames(meeting.counselorName),
      meetingLink: safeMeetingLink(meeting.meetingUrl),
      to: `${applicantLinks.sessions}?meeting=${encodeURIComponent(meeting.id)}`,
    });
  }
  if (data?.sessions.state === 'ready' && data.sessions.data.next) {
    const session = data.sessions.data.next;
    sessionMap.set(`paid:${session.id}`, {
      ...session,
      to: applicantLinks.sessions,
      meetingLink: safeMeetingLink(session.meetingLink),
    });
  }
  for (const session of unwrapSessions(sessionsQuery.currentData)) {
    const paymentStatus = (
      session as typeof session & { paymentStatus?: string }
    ).paymentStatus;
    const durationMinutes = sessionDurationMinutes(session);
    if (
      paymentStatus !== 'paid' ||
      session.cancelStatus ||
      Date.parse(session.date) + durationMinutes * 60000 <= now
    ) {
      sessionMap.delete(`paid:${session.id}`);
      continue;
    }
    sessionMap.set(`paid:${session.id}`, {
      id: session.id,
      date: session.date,
      durationMinutes,
      mentorName: session.mentor?.profile?.name,
      meetingLink: safeMeetingLink(session.calendarInfo?.meetingLink),
      to: applicantLinks.sessions,
    });
  }
  const programLessons = [
    ...activePrograms
      .filter((program) =>
        (program.capabilities || program.enabledTools || ['lessons']).includes(
          'lessons',
        ),
      )
      .flatMap((program) => program.sessions),
    ...(workspace?.unscopedSessions || []),
  ];
  for (const lesson of programLessons) {
    if (
      lesson.outcome !== 'scheduled' ||
      !Number.isFinite(lessonEnd(lesson)) ||
      lessonEnd(lesson) <= now
    )
      continue;
    sessionMap.set(`program:${lesson.id}`, {
      id: `program:${lesson.id}`,
      date: lesson.dateTime,
      durationMinutes: plannedMinutes(lesson.duration),
      mentorName: lesson.mentorName,
      meetingLink: safeMeetingLink(lesson.meetingLink),
      to: applicantLinks.sessions,
    });
  }
  const sessions = [...sessionMap.values()]
    .filter(
      (session) =>
        Number.isFinite(Date.parse(session.date)) &&
        session.durationMinutes > 0 &&
        Date.parse(session.date) + session.durationMinutes * 60000 > now,
    )
    .sort(
      (first, second) =>
        Date.parse(first.date) - Date.parse(second.date) ||
        first.id.localeCompare(second.id),
    );
  const feedback = (notificationsQuery.currentData?.data || []).flatMap(
    (notice) => {
      const to = safeEssayNoticePath(notice.actionUrl);
      return notice.type === 'essay_feedback' &&
        notice.status === 'unread' &&
        notice.metadata?.relatedEntityType === 'essay_review' &&
        to
        ? [
            {
              id: notice.id,
              title: notice.title,
              to,
              updatedAt: notice.updatedAt || notice.createdAt,
            },
          ]
        : [];
    },
  );
  const revisions = (documentsQuery.currentData?.data || [])
    .filter((document) => document.reviewStatus === 'needs_revision')
    .map((document) => ({
      id: document.id,
      title: document.fileName,
      to: `${applicantLinks.documents}/${encodeURIComponent(document.id)}`,
      updatedAt: `${document.updatedAt}:${document.currentVersionId || ''}`,
      mentorName: document.reviewer?.name,
    }));
  let draft = false;
  try {
    draft =
      needsAssessment &&
      hasAssessmentDraft(
        localStorage.getItem(`topcoach_mm3_draft_${profile?.id}`),
      );
  } catch {}
  const assessment = assessmentState({
    loading:
      statusQuery.isLoading ||
      (!statusQuery.currentData && statusQuery.isFetching) ||
      reportQuery.isLoading ||
      (!reportQuery.currentData && reportQuery.isFetching),
    error: statusQuery.isError || reportQuery.isError,
    status: statusQuery.currentData,
    hasReport: !!reportQuery.currentData,
    hasDraft: draft,
  });
  const report = reportQuery.currentData
    ? {
        id: `${profile?.id}:${reportQuery.currentData.meta.generatedAt}`,
        matches: reportQuery.currentData.majors
          .map((major) => major.name?.trim())
          .filter(Boolean)
          .slice(0, 3),
      }
    : reportQuery.isSuccess &&
        !reportQuery.isFetching &&
        reportQuery.currentData === null &&
        statusQuery.currentData?.latest
      ? { id: statusQuery.currentData.latest.id, matches: [] }
      : null;
  const progress = learningQuery.currentData;
  const learning =
    enrollmentQuery.currentData?.canAccessLearning === true &&
    progress &&
    Number.isFinite(progress.totalLessons) &&
    Number.isFinite(progress.completedLessons) &&
    progress.totalLessons > 0
      ? {
          course: 'admissions',
          completed: Math.max(
            0,
            Math.min(progress.completedLessons, progress.totalLessons),
          ),
          total: progress.totalLessons,
          started:
            progress.totalTimeWatched > 0 || progress.completedLessons > 0,
        }
      : null;
  const planning = (scholarshipsQuery.currentData?.data || [])
    .filter(
      (item) =>
        ['researching', 'applying', 'eligible'].includes(item.status) &&
        item.applicationDeadline,
    )
    .map((item) => ({
      id: `scholarship:${item.id}`,
      title: item.scholarshipName || item.organization || '',
      date: item.applicationDeadline!,
      to: `${applicantLinks.applications}?tab=timeline&milestone=scholarship-${encodeURIComponent(item.id)}`,
    }));
  const action = selectOverviewAction({
    profile: profile || null,
    applications,
    applicationTotal,
    applicationsComplete,
    shortlistTotal,
    tasks,
    sessions,
    feedback,
    revisions,
    planning,
    programs: (workspace?.programs || [])
      .filter(
        (program) =>
          program.state === 'scheduled' &&
          (!program.accessEndsAt || Date.parse(program.accessEndsAt) > now),
      )
      .map((program) => ({
        id: program.id,
        title: programDisplayName(program),
        startsAt: program.startsAt,
        to: `${programUrl(program.program)}&enrollment=${encodeURIComponent(program.id)}`,
      })),
    learning,
    assessment,
    assessmentCanStart: statusQuery.currentData?.access?.canStart ?? null,
    report,
    acknowledged,
    loading,
    unknown: failed || sourceFailure || !applicationsComplete,
    now,
  });
  const retry = () => {
    void overview.refetch();
    for (const query of [...queries, statusQuery, reportQuery])
      if (!query.isUninitialized) void query.refetch();
  };
  return {
    action,
    acknowledge,
    retry,
    now,
    tasks,
    sessions,
    applications,
    counselorInvitation: schoolMeetings.pending[0],
    unratedSession: splitSessions(
      unwrapSessions(sessionsQuery.currentData),
    ).past.find((session) => needsRating(session, userId)),
    applicationCount,
    shortlistTotal,
    applicationTotal,
    loading,
    failed: failed || sourceFailure,
    fetching: overview.isFetching || queries.some((query) => query.isFetching),
    documentCount:
      documentsQuery.currentData?.total ??
      (data?.documents.state === 'ready' ? data.documents.data.total : null),
    taskCount:
      data?.tasks.state === 'ready' && programsQuery.isSuccess
        ? data.tasks.data.open +
          tasks.filter((task) => task.source === 'mentor').length
        : null,
    report,
    sessionsReady:
      data?.sessions.state === 'ready' &&
      sessionsQuery.isSuccess &&
      programsQuery.isSuccess &&
      !schoolsLoading &&
      (!schools?.length || schoolMeetingsQuery.isSuccess),
    sessionsLoading:
      schoolsLoading ||
      schoolMeetingsQuery.isLoading ||
      sessionsQuery.isLoading ||
      programsQuery.isLoading,
  };
}
