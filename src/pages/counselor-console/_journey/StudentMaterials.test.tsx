// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CollegeList } from './StudentMaterials';

const hooks = vi.hoisted(() => ({ colleges: vi.fn(), scholarships: vi.fn() }));
vi.mock('src/constants/storage', () => ({ ACCESS_TOKEN: 'test' }));
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyCollegeApplicationsQuery: hooks.colleges,
  useGetStudentJourneyScholarshipApplicationsQuery: hooks.scholarships,
}));
vi.mock('src/app/services/schoolDocumentReviewsApi', () => ({}));
vi.mock('src/app/services/schoolEssayReviewsApi', () => ({}));
vi.mock('./SchoolDocumentReviewPanel', () => ({}));
vi.mock('./CounselorEssayReview', () => ({}));
vi.mock('./StudentRecommendations', () => ({}));

const award = {
  id: 'award', scholarshipName: 'Accessible Campuses', organization: 'Lakeshore College',
  currency: 'usd', amount: '2500.00', applicationDeadline: '2027-01-11T12:00:00Z',
  status: 'under_review', notes: 'Private award notes', essayPrompt: 'Private essay',
};
const loaded = (data: unknown[]) => ({ currentData: { data }, refetch: vi.fn() });

beforeEach(() => {
  hooks.colleges.mockReturnValue(loaded([{
    id: 'college', universityName: 'Riverbend', degreeLevel: 'bachelor', intake: 'Fall 2027',
    major: 'Computer Science', status: 'applying', notes: 'Private college notes', sharedNotes: 'Private follow-up',
  }]));
  hooks.scholarships.mockReturnValue(loaded([award]));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Counselor college list', () => {
  it('shows the selected student’s programs and scholarships without private content', () => {
    const action = vi.fn(() => <button>Assign task</button>);
    render(<CollegeList userId="student" action={action} />);
    expect(hooks.colleges).toHaveBeenCalledWith('student');
    expect(hooks.scholarships).toHaveBeenCalledWith('student');
    expect(screen.getByText('Computer Science · Bachelor’s · Fall 2027')).toBeTruthy();
    expect(screen.getByText('Assign task')).toBeTruthy();
    expect(action).toHaveBeenCalledOnce();
    expect(screen.getByText('Accessible Campuses')).toBeTruthy();
    expect(screen.getByText('Lakeshore College · $2,500')).toBeTruthy();
    expect(screen.getByText('Under review')).toBeTruthy();
    expect(document.querySelector('time')?.dateTime).toBe(award.applicationDeadline);
    expect(screen.queryByText(/Private/)).toBeNull();
  });

  it('formats decimals and omits incomplete amounts or invalid dates', () => {
    hooks.scholarships.mockReturnValue(loaded([
      { id: 'a', amount: 75.25, currency: 'EUR' },
      { id: 'b', amount: ' ', currency: 'USD', applicationDeadline: 'invalid' },
      { id: 'c', amount: 50, currency: 'unknown' },
      { id: 'd', amount: 'NaN', currency: 'USD' },
    ]));
    render(<CollegeList userId="student" />);
    expect(screen.getByText('€75.25')).toBeTruthy();
    expect(screen.queryByText(/NaN|Invalid Date|\$|50/)).toBeNull();
    expect(document.querySelector('time')).toBeNull();
  });

  it('retries scholarships independently and ignores stale rows from another student', () => {
    const retry = vi.fn();
    hooks.scholarships.mockReturnValue({ isError: true, refetch: retry });
    const view = render(<CollegeList userId="student" />);
    expect(screen.getByText('Riverbend')).toBeTruthy();
    fireEvent.click(screen.getByText('Try again'));
    expect(retry).toHaveBeenCalledOnce();
    hooks.scholarships.mockReturnValue({ ...loaded([]), data: { data: [award] } });
    view.rerender(<CollegeList userId="other" />);
    expect(screen.getByText('No scholarships saved yet')).toBeTruthy();
    expect(screen.queryByText(award.scholarshipName)).toBeNull();
  });
});
