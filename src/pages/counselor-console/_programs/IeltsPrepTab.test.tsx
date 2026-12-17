import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IeltsPrepTab from './IeltsPrepTab';

const query = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetStudentIeltsDetailQuery: query,
}));

const render = () => renderToStaticMarkup(<IeltsPrepTab userId="student" orgId="school" />);
const activity = {
  skills: [
    { skill: 'reading', attempts: 9, latestBand: 0, bestBand: 7.5, lastActivity: '2026-12-01' },
    { skill: 'speaking', attempts: 1, latestBand: null, bestBand: null, lastActivity: '2026-12-01' },
  ],
  recent: [
    { id: '1', skill: 'reading', testType: 'academic', book: '21', test: 2, correct: 0, answered: 6, band: 0 },
    { id: '2', skill: 'speaking', state: 'assessed', band: null },
  ],
};

describe('Counselor IELTS detail', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('preserves the practice disclosure and original labels for other students', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'selected');
    query.mockReturnValue({ currentData: activity });
    const sample = (userId: string) => renderToStaticMarkup(<IeltsPrepTab userId={userId} orgId="school" showDemoLabel />);
    expect(sample('selected')).toContain('Fictional sample results.');
    expect(sample('selected')).not.toMatch(/demo/i);
    expect(sample('other')).toContain('demo student');
  });

  it('shows real practice counts and keeps speaking feedback separate from band estimates', () => {
    query.mockReturnValue({ currentData: activity });
    const html = render();
    expect(query).toHaveBeenCalledWith({ userId: 'student', orgId: 'school' }, expect.anything());
    expect(html).toContain('Academic · Book 21, test 2');
    expect(html).toContain('0 correct · 6 answered');
    expect(html).toContain('0.0');
    expect(html).toContain('7.5');
    expect(html).toContain('Feedback ready');
  });

  it('only changes the disclosure when demo labels are hidden', () => {
    query.mockReturnValue({ currentData: activity });
    const marked = renderToStaticMarkup(<IeltsPrepTab userId="student" orgId="school" showDemoLabel />);
    const unmarked = renderToStaticMarkup(<IeltsPrepTab userId="student" orgId="school" showDemoLabel={false} />);
    expect(marked).toContain('Fictional sample results');
    expect(unmarked).not.toContain('Fictional sample results');
    expect(unmarked).toContain('Bands are practice estimates');
    expect(unmarked.slice(unmarked.indexOf('<table'))).toBe(marked.slice(marked.indexOf('<table')));
  });

  it('never renders stale data when switching students or after access is denied', () => {
    query.mockReturnValue({ data: activity, isFetching: true });
    expect(render()).not.toContain('Book 21');
    query.mockReturnValue({ currentData: activity, isError: true });
    expect(render()).toContain('Try again');
    expect(render()).not.toContain('Book 21');
    query.mockReturnValue({ currentData: { skills: [], recent: [] } });
    expect(render()).toContain('No IELTS submissions yet');
  });
});
