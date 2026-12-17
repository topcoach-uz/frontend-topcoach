import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import FullSupportTab from './FullSupportTab';

const query = vi.hoisted(() => vi.fn());
const tasks = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetStudentFullSupportDetailQuery: query,
}));
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyTasksQuery: tasks,
}));

const render = () => renderToStaticMarkup(<FullSupportTab orgId="school" userId="student" />);
const detail = {
  enrolled: true, mentor: null, milestones: [], pipeline: [],
  hours: { completed: 0.9, logged: 2.4 },
  sessions: [
    { id: 'a', done: true, dateTime: '2026-01-01', duration: '0.9167h' },
    { id: 'b', done: false, dateTime: '2026-01-02', duration: '1.5h' },
  ],
};

describe('Full Support details', () => {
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
