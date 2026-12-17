import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FullSupportTab from './FullSupportTab';

const query = vi.hoisted(() => vi.fn());
const tasks = vi.hoisted(() => vi.fn());
const meetings = vi.hoisted(() => vi.fn(() => ({ currentData: [] as unknown[] })));
vi.mock('src/app/services/orgMeetingsApi', () => ({ useGetCounselorMeetingsQuery: meetings }));
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetStudentFullSupportDetailQuery: query,
}));
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyTasksQuery: tasks,
}));

const render = () => renderToStaticMarkup(<StaticRouter location="/student"><FullSupportTab orgId="school" userId="student" /></StaticRouter>);
const visit = {
  orgId: 'school', studentUserId: 'student', counselorUserId: 'staff', counselorName: 'School counselor name',
  status: 'scheduled', confirmedSlotId: 'slot',
  slots: [{ id: 'slot', startsAt: '2099-04-02T13:00:00Z', endsAt: '2099-04-02T14:00:00Z' }],
};
const detail = {
  enrolled: true, mentor: null, milestones: [], pipeline: [],
  hours: { completed: 0.9, logged: 2.4 },
  sessions: [
    { id: 'a', done: true, dateTime: '2026-01-01', duration: '0.9167h' },
    { id: 'b', done: false, dateTime: '2026-01-02', duration: '1.5h' },
  ],
};

describe('Full Support details', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('displays the school counselor with an alias only for the selected student', () => {
    query.mockReturnValue({ currentData: detail });
    tasks.mockReturnValue({});
    const example = { ...visit, counselorName: 'Demo Counselor', organizationName: 'TopCoach Demo School' };
    meetings.mockReturnValueOnce({ currentData: [example] }).mockReturnValueOnce({ currentData: [example] });
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'other');
    expect(render()).toContain('Demo Counselor');
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'student');
    const html = render();
    expect(html).toContain('View sessions');
    expect(html).not.toMatch(/demo/i);
  });

  it('shows a scoped counselor and school session without empty mentor panels', () => {
    query.mockReturnValue({ currentData: { ...detail, sessions: [], hours: { logged: 0, completed: 0 } } });
    tasks.mockReturnValue({ currentData: { data: [{ id: 't', task: 'Draft the outline' }] } });
    meetings.mockReturnValueOnce({ currentData: [visit] });
    const html = render();
    expect(html).toContain(visit.counselorName);
    expect(html).toContain('2099');
    expect(html).toContain('org=school&amp;tab=sessions');
    expect(html).toContain('Draft the outline');
    expect(html).not.toMatch(/No mentor assigned|Mentoring hours|No milestones|No sessions/);
  });

  it('keeps historical records, current mentors and the school boundary', () => {
    tasks.mockReturnValue({});
    query.mockReturnValue({ currentData: detail });
    meetings.mockReturnValueOnce({ currentData: [visit] });
    expect(render()).toContain('55 min of 2 h 25 min');
    meetings.mockReturnValueOnce({ currentData: [{ ...visit, orgId: 'other' }, { ...visit, studentUserId: 'other' }] });
    expect(render()).toContain('No mentor assigned');
    query.mockReturnValue({ currentData: { ...detail, mentor: { name: 'Essay teacher' } } });
    meetings.mockReturnValueOnce({ currentData: [visit] });
    const html = render();
    expect(html).toContain('Essay teacher');
    expect(html).not.toContain(visit.counselorName);
  });

  it('uses session minutes consistently and labels the student-wide task list', () => {
    query.mockReturnValue({ currentData: detail });
    tasks.mockReturnValue({ currentData: { total: 2, data: [
      { id: '1', task: 'Outline', description: 'Draft it', submissionText: 'Intro', feedback: 'Revise' },
      { id: '2', task: 'Other task', description: '  ' },
    ] } });
    const html = render();
    expect(html).toContain('55 min of 2 h 25 min · 38%');
    expect(html).toContain('1 h 30 min');
    expect(html).not.toMatch(/0\.9167h|allowance|Tasks from the mentor/);
    expect(html).toContain('All programs');
    expect(html).toContain('<summary>Outline</summary>');
    expect(html).toContain('Draft it');
    expect(html).toContain('Intro');
    expect(html).toContain('Revise');
    expect(html).not.toContain('<summary>Other task</summary>');
  });

  it('hides stale tasks and preserves unfamiliar duration text', () => {
    query.mockReturnValue({ currentData: { ...detail, sessions: [
      { ...detail.sessions[0], duration: 'By arrangement' },
    ] } });
    tasks.mockReturnValue({ isFetching: true, data: { data: [{ task: 'Previous student' }] } });
    expect(render()).toContain('By arrangement');
    expect(render()).not.toContain('Previous student');
  });
});
