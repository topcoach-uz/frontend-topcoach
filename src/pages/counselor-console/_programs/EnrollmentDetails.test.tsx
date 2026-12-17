import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AcademicDetails } from './EnrollmentDetails';

const query = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/studentProgramDetailsApi', () => ({ useGetStudentAcademicDetailQuery: query }));

it('keeps enrollment progress in the summary without claiming a mentor assignment', () => {
  const data = {
    startsAt: '2026-12-17', progress: [{ key: 'Shortlist', percent: 75 }],
    lessons: [], tasks: [{ id: 'task', title: 'Specific task', status: 'assigned' }], milestones: [],
  };
  const render = () => renderToStaticMarkup(<AcademicDetails orgId="org" userId="student" program="full_support" summaryOnly />);
  query.mockReturnValue({ currentData: { ...data, mentors: [] } });
  const html = render();
  expect(html).toContain('Program progress (1)');
  expect(html).toContain('75%');
  expect(html).not.toMatch(/Mentor|Specific task/);
  query.mockReturnValue({ currentData: { ...data, mentors: [{ name: 'Taylor', role: 'legacy' }] } });
  expect(render()).toContain('Mentor progress (1)');
});
