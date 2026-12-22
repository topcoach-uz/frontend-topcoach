import type {
  ApplicantProfile,
  OverviewApplication,
} from 'src/app/services/student-hub/applicantOverviewApi';
import type { AssessmentState } from './applicantOverviewModel';
import {
  applicantLinks,
  applicationWorkspaceLink,
} from 'src/lib/applicantWorkspace';
import { parseApplicantDate } from './applicantDate';

export type OverviewActionKind =
  | 'session'
  | 'task'
  | 'planning'
  | 'revision'
  | 'feedback'
  | 'document'
  | 'profile'
  | 'goal'
  | 'assessment-new'
  | 'assessment-draft'
  | 'assessment-results'
  | 'assessment-unavailable'
  | 'loading'
  | 'explore'
  | 'shortlist'
  | 'application'
  | 'learning'
  | 'program'
  | 'submitted'
  | 'accepted'
  | 'rejected'
  | 'caught-up'
  | 'unavailable';

export interface OverviewWorkItem {
  id: string;
  title: string;
  to: string;
  dueDate?: string | null;
  status: string;
  source: 'personal' | 'mentor';
  mentorName?: string | null;
}

export interface OverviewSession {
  id: string;
  date: string;
  durationMinutes: number;
  mentorName?: string | null;
  meetingLink?: string | null;
  to: string;
}

export interface OverviewNotice {
  id: string;
  title: string;
  to: string;
  updatedAt: string;
  mentorName?: string | null;
}

export interface OverviewProgram {
  id: string;
  title: string;
  startsAt: string;
  to: string;
}

export interface OverviewAction {
  kind: OverviewActionKind;
  id: string;
  to: string;
  title?: string;
  detail?: string | null;
  date?: string | null;
  mentorName?: string | null;
  durationMinutes?: number;
  meetingLink?: string | null;
  acknowledge?: string;
  compact?: boolean;
  completed?: number;
  total?: number;
  matches?: string[];
}

export interface OverviewActionInput {
  profile: ApplicantProfile | null;
  applications: OverviewApplication[];
  applicationsComplete: boolean;
  applicationTotal: number | null;
  shortlistTotal: number | null;
  tasks: OverviewWorkItem[];
  sessions: OverviewSession[];
  feedback: OverviewNotice[];
  revisions: OverviewNotice[];
  programs: OverviewProgram[];
  planning?: Array<{ id: string; title: string; date: string; to: string }>;
  learning: {
    course: string;
    completed: number;
    total: number;
    started: boolean;
  } | null;
  assessment: AssessmentState;
  assessmentCanStart: boolean | null;
  report: { id: string; matches: string[] } | null;
  acknowledged: ReadonlySet<string>;
  loading: boolean;
  unknown: boolean;
  now: number;
}

export function calendarDaysUntil(
  value: string | null | undefined,
  now: number,
): number | null {
  if (!value) return null;
  const date = parseApplicantDate(value);
  if (!Number.isFinite(date.getTime())) return null;
  const current = new Date(now);
  return Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) -
      Date.UTC(current.getFullYear(), current.getMonth(), current.getDate())) /
      86400000,
  );
}

export function safeEssayNoticePath(value?: string | null): string | null {
  if (!value) return null;
  try {
    const target = new URL(value, 'https://topcoach.invalid');
    return target.origin === 'https://topcoach.invalid' &&
      /^\/student-hub\/essays\/[^/]+$/.test(target.pathname)
      ? `${target.pathname}${target.search}`
      : null;
  } catch {
    return null;
  }
}

export function shortlistAcknowledgement(
  items: OverviewApplication[],
  total: number | null,
): string {
  return `shortlist:${total}:${items
    .filter((item) => item.status === 'researching')
    .map((item) => item.id)
    .sort()
    .join(',')}`;
}

export function selectOverviewAction(
  input: OverviewActionInput,
): OverviewAction {
  const activeSessions = input.sessions
    .filter((session) => {
      const start = Date.parse(session.date);
      return (
        Number.isFinite(start) &&
        session.durationMinutes > 0 &&
        start <= input.now + 15 * 60000 &&
        start + session.durationMinutes * 60000 > input.now
      );
    })
    .sort(
      (first, second) =>
        Date.parse(first.date) - Date.parse(second.date) ||
        first.id.localeCompare(second.id),
    );
  if (activeSessions[0]) {
    const session = activeSessions[0];
    return { kind: 'session', ...session };
  }

  const openTasks = input.tasks.filter(
    (task) =>
      !['completed', 'cancelled', 'approved', 'submitted'].includes(
        task.status,
      ),
  );
  const urgent: Array<{ days: number; action: OverviewAction }> = [];
  for (const task of openTasks) {
    const days = calendarDaysUntil(task.dueDate, input.now);
    if (days !== null && days <= 3)
      urgent.push({
        days,
        action: {
          kind: task.status === 'revision_requested' ? 'revision' : 'task',
          id: task.id,
          title: task.title,
          to: task.to,
          date: task.dueDate,
          mentorName: task.mentorName,
        },
      });
  }
  for (const app of input.applications) {
    const days = calendarDaysUntil(app.deadline, input.now);
    if (
      ['researching', 'applying'].includes(app.status) &&
      days !== null &&
      days >= 0 &&
      days <= 7
    ) {
      urgent.push({
        days,
        action: {
          kind: 'planning',
          id: app.id,
          to: applicationWorkspaceLink(app.id),
          title: app.universityName || undefined,
          detail: app.major,
          date: app.deadline,
        },
      });
    }
  }
  for (const plan of input.planning ?? []) {
    const days = calendarDaysUntil(plan.date, input.now);
    if (days !== null && days >= 0 && days <= 7)
      urgent.push({ days, action: { kind: 'planning', ...plan } });
  }
  urgent.sort(
    (first, second) =>
      first.days - second.days ||
      first.action.id.localeCompare(second.action.id),
  );
  if (urgent[0]) return urgent[0].action;

  const revisionTask = [...openTasks]
    .filter((task) => task.status === 'revision_requested')
    .sort((first, second) => first.id.localeCompare(second.id))[0];
  if (revisionTask)
    return {
      kind: 'revision',
      id: revisionTask.id,
      title: revisionTask.title,
      to: revisionTask.to,
      date: revisionTask.dueDate,
      mentorName: revisionTask.mentorName,
    };

  const notices = [
    ...input.revisions.map((item) => ({ ...item, kind: 'document' as const })),
    ...input.feedback.map((item) => ({ ...item, kind: 'feedback' as const })),
  ].sort(
    (first, second) =>
      second.updatedAt.localeCompare(first.updatedAt) ||
      first.id.localeCompare(second.id),
  );
  for (const notice of notices) {
    if (notice.kind === 'document') return notice;
    const key = `${notice.kind}:${notice.id}:${notice.updatedAt}`;
    if (!input.acknowledged.has(key))
      return {
        ...notice,
        date: notice.kind === 'feedback' ? notice.updatedAt : undefined,
        acknowledge: key,
      };
  }

  const applying = input.applications.find((app) => app.status === 'applying');
  if (applying)
    return {
      kind: 'application',
      id: applying.id,
      to: applicationWorkspaceLink(applying.id),
      title: applying.universityName || undefined,
      detail: applying.major,
      date: applying.deadline,
    };

  if (openTasks[0])
    return {
      kind: 'task',
      id: openTasks[0].id,
      to: openTasks[0].to,
      title: openTasks[0].title,
      date: openTasks[0].dueDate,
      mentorName: openTasks[0].mentorName,
    };
  if (input.loading)
    return { kind: 'loading', id: 'loading', to: applicantLinks.overview };
  if (!input.profile)
    return { kind: 'profile', id: 'profile', to: applicantLinks.profile };
  if (!['bachelor', 'master'].includes(input.profile.targetDegree || ''))
    return { kind: 'goal', id: 'goal', to: applicantLinks.profile };

  const recorded = input.applications.filter(
    (app) => app.status !== 'researching',
  );
  {
    const offer = recorded.find(
      (app) =>
        app.status === 'accepted' && !input.acknowledged.has(`offer:${app.id}`),
    );
    if (offer)
      return {
        kind: 'accepted',
        id: offer.id,
        to: applicationWorkspaceLink(offer.id),
        title: offer.universityName || undefined,
        detail: offer.major,
        compact: true,
        acknowledge: `offer:${offer.id}`,
      };
  }
  if (
    input.applicationsComplete &&
    !input.shortlistTotal &&
    recorded.length > 0
  ) {
    if (
      recorded.every((app) =>
        ['submitted', 'under_review', 'waitlisted', 'deferred'].includes(
          app.status,
        ),
      )
    ) {
      return {
        kind: 'submitted',
        id: 'submitted',
        to: applicantLinks.applications,
        compact: true,
      };
    }
    if (recorded.every((app) => app.status === 'rejected'))
      return {
        kind: 'rejected',
        id: 'rejected',
        to: applicantLinks.universities,
        compact: true,
      };
  }

  if (
    input.learning?.started &&
    input.learning.total > input.learning.completed
  ) {
    return {
      kind: 'learning',
      id: input.learning.course,
      to: `/learning?course=${encodeURIComponent(input.learning.course)}`,
      completed: input.learning.completed,
      total: input.learning.total,
    };
  }
  const program = [...input.programs]
    .filter((item) => Date.parse(item.startsAt) > input.now)
    .sort(
      (first, second) =>
        Date.parse(first.startsAt) - Date.parse(second.startsAt),
    )[0];
  if (program)
    return {
      kind: 'program',
      id: program.id,
      title: program.title,
      to: program.to,
      date: program.startsAt,
    };

  if (
    !recorded.length &&
    input.profile.targetDegree === 'bachelor' &&
    input.report
  ) {
    const key = `report:${input.report.id}`;
    if (!input.acknowledged.has(key))
      return {
        kind: 'assessment-results',
        id: input.report.id,
        to: `${applicantLinks.majorMatch}?step=results`,
        matches: input.report.matches,
        acknowledge: key,
      };
  }
  if (input.shortlistTotal && input.shortlistTotal > 0) {
    const key = shortlistAcknowledgement(
      input.applications,
      input.shortlistTotal,
    );
    if (!input.acknowledged.has(key))
      return {
        kind: 'shortlist',
        id: 'shortlist',
        to: applicantLinks.applications,
        total: input.shortlistTotal,
        acknowledge: key,
      };
  }

  if (input.unknown)
    return {
      kind: 'unavailable',
      id: 'unavailable',
      to: applicantLinks.overview,
      compact: true,
    };

  if (input.applicationTotal === 0) {
    if (
      input.profile.targetDegree === 'bachelor' &&
      (!input.profile.intendedField || input.profile.fieldUndecided)
    ) {
      if (input.assessment === 'complete')
        return {
          kind: 'assessment-unavailable',
          id: 'assessment-unavailable',
          to: applicantLinks.universities,
        };
      if (input.assessment === 'loading')
        return {
          kind: 'loading',
          id: 'assessment-loading',
          to: applicantLinks.overview,
        };
      if (input.assessment === 'error' || input.assessmentCanStart !== true)
        return {
          kind: 'explore',
          id: 'explore',
          to: applicantLinks.universities,
        };
      return {
        kind:
          input.assessment === 'draft' ? 'assessment-draft' : 'assessment-new',
        id: 'assessment',
        to: applicantLinks.majorMatch,
      };
    }
    return { kind: 'explore', id: 'explore', to: applicantLinks.universities };
  }
  return {
    kind: 'caught-up',
    id: 'caught-up',
    to: applicantLinks.applications,
    compact: true,
  };
}
