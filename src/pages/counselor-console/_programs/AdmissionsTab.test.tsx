import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AdmissionsLesson, StudentAdmissionsDetail } from 'src/app/services/studentProgramDetailsApi';
import AdmissionsTab from './AdmissionsTab';

const queries = vi.hoisted(() => ({ detail: vi.fn(), dashboard: vi.fn() }));
vi.mock('src/app/services/studentProgramDetailsApi', () => ({
  useGetStudentAdmissionsDetailQuery: queries.detail,
}));
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyDashboardQuery: queries.dashboard,
}));
vi.mock('../_journey/StudentMaterials', () => ({
  CollegeList: ({ userId }: { userId: string }) => <div>Colleges for {userId}</div>,
}));

const render = () => renderToStaticMarkup(<AdmissionsTab orgId="school" userId="student" />);
const lesson: AdmissionsLesson = {
  id: '1', title: 'Getting started', type: 'video', submodule: null,
  status: 'completed', progress: 100, timeWatched: 3600, completedAt: '2026-12-04',
  lastWatchedAt: '2026-12-04', quiz: { total: 5, answered: 5, correct: 4, percentage: 80, passed: true },
};
const detail: StudentAdmissionsDetail = {
  enrolled: true, source: 'course', enrolledAt: '2026-11-01',
  modules: [
    { id: 'a', title: 'Foundation', lessons: [lesson] },
    { id: 'b', title: 'Applications', lessons: [
      { ...lesson, id: '2', title: 'Writing essays', type: 'text', status: 'not_started', progress: 0,
        timeWatched: 0, completedAt: null, lastWatchedAt: null, quiz: null },
      { ...lesson, id: '3', title: 'Choosing colleges', submodule: 'Shortlisting', status: 'in_progress',
        progress: 25, timeWatched: 480, completedAt: null, lastWatchedAt: '2026-12-06',
        quiz: { total: 3, answered: 1, correct: 0, percentage: 0, passed: false } },
    ] },
  ],
};

describe('Counselor Admissions detail', () => {
  it('expands the current chapter and shows course, quiz and application details', () => {
    queries.detail.mockReturnValue({ currentData: detail });
    queries.dashboard.mockReturnValue({ currentData: { data: {
      admissions: { goals: ['improve_sat'], academicInterests: ['computer_science'], targetUniversities: ['mit'] },
      stats: { submittedApplications: 1, totalApplications: 3, finalizedEssays: 0, totalEssays: 2 },
    } } });
    const html = render();
    expect(queries.detail).toHaveBeenCalledWith({ orgId: 'school', userId: 'student' }, expect.anything());
    expect(queries.dashboard).toHaveBeenCalledWith('student');
    expect(html).toContain('aria-valuenow="33"');
    expect(html).toMatch(/Next lesson<\/span><strong>Choosing colleges/);
    expect(html).toMatch(/<details[^>]*open=""[^>]*><summary>.*?Applications<\/strong>/);
    expect(html.match(/<details[^>]*open/g)).toHaveLength(1);
    for (const text of ['1h 8m', 'Enrolled 1 Nov 2026', 'Completed 4 Dec 2026', 'Last watched 6 Dec 2026',
      'Shortlisting', 'In progress · 25%', '1 of 2 quizzes passed', '4 correct · 80% · Passed',
      '1/3 answered · 0 correct · 0% · In progress', 'Writing essays', 'Computer Science',
      'Improve SAT score', 'MIT', 'Applications submitted 1/3', 'Colleges for student']) {
      expect(html).toContain(text);
    }
  });

  it('shows included access before a first lesson and when no lessons have been published', () => {
    queries.dashboard.mockReturnValue({ currentData: { data: {} } });
    const included = { enrolled: true, source: 'included', enrolledAt: null };
    queries.detail.mockReturnValue({ currentData: { ...included, modules: [] } });
    expect(render()).toContain('Admissions included');
    queries.detail.mockReturnValue({ currentData: { ...included, modules: [
      { id: 'new', title: 'Start', lessons: [detail.modules[1].lessons[0]] },
    ] } });
    const html = render();
    expect(html).toContain('Included access');
    expect(html).toContain('No activity yet');
    expect(html).toContain('Writing essays');
    expect(html).not.toMatch(/Not enrolled|no active course enrollment|Invalid Date/);
  });

  it('does not suggest another lesson when all lessons are complete', () => {
    queries.dashboard.mockReturnValue({ currentData: { data: {} } });
    queries.detail.mockReturnValue({ currentData: { ...detail, modules: [detail.modules[0]] } });
    const html = render();
    expect(html).toContain('aria-valuenow="100"');
    expect(html).not.toContain('Next lesson');
  });

  it('never displays another student’s or revoked data', () => {
    queries.detail.mockReturnValue({ data: detail, isFetching: true });
    expect(render()).not.toContain('Getting started');
    queries.detail.mockReturnValue({ currentData: detail, isError: true });
    const html = render();
    expect(html).toContain('Try again');
    expect(html).not.toMatch(/Getting started|Colleges for student/);
    queries.detail.mockReturnValue({ currentData: { enrolled: false, source: null, modules: [] } });
    expect(render()).toContain('no active course enrollment');
  });
});
