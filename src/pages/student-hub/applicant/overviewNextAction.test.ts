import { describe, expect, it } from 'vitest';
import {
  calendarDaysUntil,
  safeEssayNoticePath,
  selectOverviewAction,
  shortlistAcknowledgement,
  type OverviewActionInput,
  type OverviewSession,
} from './overviewNextAction';
import type {
  ApplicantProfile,
  OverviewApplication,
} from 'src/app/services/student-hub/applicantOverviewApi';

const now = new Date(2027, 0, 10, 12).getTime();
const profile: ApplicantProfile = {
  id: 'student',
  name: 'Student',
  targetDegree: 'bachelor',
  completionPercentage: 33,
  currentSchool: null,
  previousInstitution: null,
  previousDegree: null,
  previousField: null,
  intendedField: null,
  fieldUndecided: true,
  destinations: [],
  destinationUndecided: true,
  intakeTerm: null,
  intakeYear: null,
};
const app = (
  status: string,
  overrides: Partial<OverviewApplication> = {},
): OverviewApplication => ({
  id: 'application',
  universityName: 'University',
  major: 'Computing',
  degreeLevel: 'bachelor',
  deadline: null,
  status,
  ...overrides,
});
const input = (
  overrides: Partial<OverviewActionInput> = {},
): OverviewActionInput => ({
  profile,
  applications: [],
  applicationTotal: 0,
  applicationsComplete: true,
  shortlistTotal: 0,
  tasks: [],
  sessions: [],
  feedback: [],
  revisions: [],
  programs: [],
  learning: null,
  assessment: 'new',
  assessmentCanStart: true,
  report: null,
  acknowledged: new Set(),
  loading: false,
  unknown: false,
  now,
  ...overrides,
});
const session = (
  overrides: Partial<OverviewSession> = {},
): OverviewSession => ({
  id: 'session',
  date: new Date(now + 10 * 60000).toISOString(),
  durationMinutes: 30,
  to: '/student-hub/sessions',
  ...overrides,
});
const task = {
  id: 'task',
  title: 'Real task',
  dueDate: '2027-01-10',
  status: 'pending',
  to: '/student-hub/tasks?task=task',
  source: 'personal' as const,
};

describe('overview priority and calendar boundaries', () => {
  it('keeps a session visible after it starts and excludes completed or distant sessions', () => {
    expect(
      selectOverviewAction(
        input({
          sessions: [
            session({ date: new Date(now - 10 * 60000).toISOString() }),
          ],
        }),
      ).kind,
    ).toBe('session');
    expect(
      selectOverviewAction(
        input({
          sessions: [
            session({ date: new Date(now - 31 * 60000).toISOString() }),
          ],
        }),
      ).kind,
    ).toBe('assessment-new');
    expect(
      selectOverviewAction(
        input({
          sessions: [
            session({ date: new Date(now + 60 * 60000).toISOString() }),
          ],
        }),
      ).kind,
    ).toBe('assessment-new');
  });
  it('prioritizes a starting session over due work and an unset goal', () => {
    expect(
      selectOverviewAction(
        input({
          profile: { ...profile, targetDegree: null },
          sessions: [session()],
          tasks: [task],
        }),
      ).kind,
    ).toBe('session');
  });
  it('does not block real work on a missing profile or degree', () => {
    expect(
      selectOverviewAction(input({ profile: null, tasks: [task] })).kind,
    ).toBe('task');
    expect(
      selectOverviewAction(
        input({
          profile: { ...profile, targetDegree: null },
          applications: [app('applying')],
        }),
      ).kind,
    ).toBe('application');
  });
  it('compares calendar days, not the time at which a date-only reminder was saved', () => {
    expect(calendarDaysUntil('2027-01-10', now)).toBe(0);
    expect(calendarDaysUntil('2027-01-09', now)).toBe(-1);
    expect(calendarDaysUntil('invalid', now)).toBeNull();
    expect(
      selectOverviewAction(
        input({ applications: [app('applying', { deadline: '2027-01-10' })] }),
      ).kind,
    ).toBe('planning');
  });
  it('selects the earliest urgent record deterministically and includes scholarship reminders', () => {
    const selected = selectOverviewAction(
      input({
        planning: [
          {
            id: 'scholarship',
            title: 'Scholarship',
            date: '2027-01-11',
            to: '/student-hub/applications?tab=timeline',
          },
        ],
      }),
    );
    expect(selected.id).toBe('scholarship');
    expect(selected.to).toContain('timeline');
  });
  it('never treats submitted work or a recorded decision as an overdue application', () => {
    for (const status of [
      'submitted',
      'under_review',
      'accepted',
      'rejected',
    ]) {
      expect(
        selectOverviewAction(
          input({
            applications: [app(status, { deadline: '2027-01-01' })],
            applicationTotal: 1,
          }),
        ).kind,
      ).not.toBe('planning');
    }
  });
  it('does not promote submitted mentor tasks as work to complete again', () => {
    expect(
      selectOverviewAction(
        input({ tasks: [{ ...task, source: 'mentor', status: 'submitted' }] }),
      ).kind,
    ).toBe('assessment-new');
  });
});

describe('overview setup, assessment and access', () => {
  it('distinguishes an absent profile from an unset goal', () => {
    expect(selectOverviewAction(input({ profile: null })).kind).toBe('profile');
    expect(
      selectOverviewAction(
        input({ profile: { ...profile, targetDegree: null } }),
      ).kind,
    ).toBe('goal');
  });
  it('offers resumable drafts only when assessment access is confirmed', () => {
    expect(selectOverviewAction(input({ assessment: 'draft' })).kind).toBe(
      'assessment-draft',
    );
    expect(
      selectOverviewAction(
        input({ assessment: 'draft', assessmentCanStart: false }),
      ).kind,
    ).toBe('explore');
  });
  it('does not require an assessment for masters or a student with a chosen field', () => {
    expect(
      selectOverviewAction(
        input({ profile: { ...profile, targetDegree: 'master' } }),
      ).kind,
    ).toBe('explore');
    expect(
      selectOverviewAction(
        input({
          profile: {
            ...profile,
            fieldUndecided: false,
            intendedField: 'Computing',
          },
        }),
      ).kind,
    ).toBe('explore');
  });
  it('keeps a completed assessment distinct from an unavailable report', () => {
    expect(selectOverviewAction(input({ assessment: 'complete' })).kind).toBe(
      'assessment-unavailable',
    );
  });
  it('retires viewed reports and never lets them displace an application in progress', () => {
    const report = { id: 'report-version', matches: ['Computing'] };
    expect(selectOverviewAction(input({ report })).kind).toBe(
      'assessment-results',
    );
    expect(
      selectOverviewAction(
        input({
          report,
          assessment: 'complete',
          acknowledged: new Set(['report:report-version']),
        }),
      ).kind,
    ).not.toBe('assessment-results');
    expect(
      selectOverviewAction(input({ report, applications: [app('applying')] }))
        .kind,
    ).toBe('application');
  });
});

describe('overview acknowledgements and confirmed states', () => {
  it('shows an accepted offer even with a saved program remaining', () => {
    expect(
      selectOverviewAction(
        input({
          applications: [app('accepted'), app('researching', { id: 'saved' })],
          applicationTotal: 2,
          shortlistTotal: 1,
        }),
      ).kind,
    ).toBe('accepted');
  });
  it('keeps stale planning dates behind current tasks and feedback', () => {
    const stale = app('researching', { deadline: '2026-01-01' });
    expect(
      selectOverviewAction(input({ applications: [stale], tasks: [task] }))
        .kind,
    ).toBe('task');
    expect(
      selectOverviewAction(
        input({
          applications: [stale],
          feedback: [
            {
              id: 'new',
              title: 'Feedback',
              updatedAt: '2027-01-10',
              to: '/student-hub/essays/essay',
            },
          ],
        }),
      ).kind,
    ).toBe('feedback');
  });
  it('waits for pending sources before showing setup or report actions', () => {
    expect(
      selectOverviewAction(input({ profile: null, loading: true })).kind,
    ).toBe('loading');
    expect(
      selectOverviewAction(
        input({ loading: true, report: { id: 'old', matches: [] } }),
      ).kind,
    ).toBe('loading');
  });
  it('retires feedback only for the acknowledged version', () => {
    const feedback = {
      id: 'feedback',
      title: 'Feedback',
      to: '/student-hub/essays/essay',
      updatedAt: '2027-01-10',
    };
    expect(selectOverviewAction(input({ feedback: [feedback] })).kind).toBe(
      'feedback',
    );
    expect(
      selectOverviewAction(
        input({
          feedback: [feedback],
          acknowledged: new Set(['feedback:feedback:2027-01-10']),
        }),
      ).kind,
    ).not.toBe('feedback');
    expect(
      selectOverviewAction(
        input({
          feedback: [{ ...feedback, updatedAt: '2027-01-11' }],
          acknowledged: new Set(['feedback:feedback:2027-01-10']),
        }),
      ).kind,
    ).toBe('feedback');
  });
  it('keeps requested document revisions actionable until the actual status changes', () => {
    expect(
      selectOverviewAction(
        input({
          revisions: [
            {
              id: 'file',
              title: 'File',
              to: '/student-hub/documents/file',
              updatedAt: 'v1',
            },
          ],
          acknowledged: new Set(['document:file:v1']),
        }),
      ).kind,
    ).toBe('document');
  });
  it('distinguishes an unreviewed shortlist from caught up', () => {
    const applications = [app('researching')];
    const base = input({
      applications,
      shortlistTotal: 1,
      applicationTotal: 1,
    });
    expect(selectOverviewAction(base).kind).toBe('shortlist');
    expect(
      selectOverviewAction({
        ...base,
        acknowledged: new Set([shortlistAcknowledgement(applications, 1)]),
      }).kind,
    ).toBe('caught-up');
  });
  it('does not infer all-submitted or caught up from a truncated list or failed section', () => {
    const selected = selectOverviewAction(
      input({
        applications: [app('submitted')],
        applicationTotal: 6,
        applicationsComplete: false,
        unknown: true,
      }),
    );
    expect(selected.kind).toBe('unavailable');
    expect(selectOverviewAction(input({ loading: true })).kind).toBe('loading');
    expect(selectOverviewAction(input({ unknown: true })).kind).toBe(
      'unavailable',
    );
  });
  it('uses compact recorded-status states without treating decisions as in-progress work', () => {
    for (const [status, expected] of [
      ['submitted', 'submitted'],
      ['accepted', 'accepted'],
      ['rejected', 'rejected'],
    ]) {
      const selected = selectOverviewAction(
        input({ applications: [app(status)], applicationTotal: 1 }),
      );
      expect(selected.kind).toBe(expected);
      expect(selected.compact).toBe(true);
    }
  });
  it('uses real course progress and future program start dates', () => {
    expect(
      selectOverviewAction(
        input({
          learning: {
            course: 'admissions',
            completed: 2,
            total: 10,
            started: true,
          },
        }),
      ).kind,
    ).toBe('learning');
    expect(
      selectOverviewAction(
        input({
          learning: {
            course: 'admissions',
            completed: 10,
            total: 10,
            started: true,
          },
        }),
      ).kind,
    ).not.toBe('learning');
    expect(
      selectOverviewAction(
        input({
          programs: [
            {
              id: 'program',
              title: 'Program',
              startsAt: new Date(now + 86400000).toISOString(),
              to: '/student-hub/my-programs',
            },
          ],
        }),
      ).kind,
    ).toBe('program');
  });
  it('only accepts internal essay routes from feedback notifications', () => {
    expect(
      safeEssayNoticePath('/student-hub/essays/essay?feedback=mentor'),
    ).toBe('/student-hub/essays/essay?feedback=mentor');
    for (const path of [
      'javascript:alert(1)',
      '//evil.test/student-hub/essays/essay',
      'https://evil.test',
      '/mentor/essay-reviews',
      '/student-hub/essays',
    ])
      expect(safeEssayNoticePath(path)).toBeNull();
  });
});
