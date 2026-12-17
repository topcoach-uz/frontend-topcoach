import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import ResearchPrepTab from './ResearchPrepTab';

const query = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetStudentResearchDetailQuery: query,
}));

const render = () => renderToStaticMarkup(<ResearchPrepTab orgId="school" userId="student" />);
const detail = {
  enrolled: true, submissions: [],
  summary: { weeksCompleted: 0, currentWeekNumber: 1, overallPercent: 0, totalAssignmentsGraded: 0, totalAssignmentsPending: 0 },
  weeks: [{
    id: 'w1', weekNumber: 1, title: 'Ideas',
    videoLessons: [{ id: 'l1', title: 'Finding a topic', durationSeconds: 65 }],
    quiz: { title: 'Sources', questions: [{ prompt: 'Hidden question' }] },
    assignment: { title: 'Shortlist', instructionsMd: 'List three topics' },
  }],
  lockState: [{
    weekNumber: 1, weekLocked: false, videos: { l1: { completed: false, progressPercent: 48 } },
    quiz: { passed: false, attempts: 0 }, assignment: { submissionStatus: 'none' },
  }],
};

describe('Research Prep details', () => {
  it('shows curriculum and partial progress without exposing quiz questions', () => {
    query.mockReturnValue({ currentData: detail });
    const html = render();
    expect(html).toContain('<summary>Week 1 details</summary>');
    expect(html).toContain('Finding a topic · 1:05 · 48% watched');
    expect(html).toContain('Sources · 1 question');
    expect(html).toContain('Shortlist');
    expect(html).toContain('List three topics');
    expect(html).not.toMatch(/Hidden question|no activity yet/);
  });

  it('hides previous student activity when the requested student changes', () => {
    query.mockReturnValue({ data: detail, isFetching: true });
    expect(render()).not.toContain('Finding a topic');
  });
});
