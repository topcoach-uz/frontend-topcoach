// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import StudentReport from './StudentReport';

const download = vi.hoisted(() => vi.fn());
vi.mock('./reportPdf', () => ({ downloadReport: download }));
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetStudentIeltsDetailQuery: () => ({ currentData: { skills: [] } }),
  useGetStudentProgramsQuery: () => ({ currentData: {} }),
}));
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyDashboardQuery: () => ({ currentData: { data: { stats: {
    totalApplications: 0, submittedApplications: 0, totalEssays: 0, finalizedEssays: 0, totalDocuments: 0,
  } } } }),
  useGetStudentJourneyTasksQuery: () => ({ currentData: { data: [] } }),
  useGetStudentLearningActivityQuery: () => ({ currentData: { data: {
    lessons: 0, researchVideos: 0, liveClasses: 0, mentoring: 0, support: 0,
  } } }),
}));

const report = (userId: string) =>
  <StudentReport orgId="school" userId={userId} school="School" studentName="Student" />;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  download.mockReset();
});

describe('Optional comments in student reports', () => {
  it('keeps edited comments through a language switch and failed export, then clears them on success', async () => {
    const error = vi.spyOn(message, 'error').mockImplementation(vi.fn());
    download.mockRejectedValueOnce(new Error('export failed')).mockResolvedValueOnce(undefined);
    render(report('student'));
    fireEvent.click(screen.getByText(/Counselor comments/));
    fireEvent.change(screen.getByLabelText('Observations'), { target: { value: 'Great work.' } });
    fireEvent.click(screen.getByText('Русский'));
    const field = screen.getByLabelText('Наблюдения') as HTMLTextAreaElement;
    expect(field.value).toBe('Great work.');
    fireEvent.click(screen.getByText('Скачать PDF'));
    await waitFor(() => expect(error).toHaveBeenCalled());
    expect(field.value).toBe('Great work.');
    fireEvent.click(screen.getByText('Скачать PDF'));
    await waitFor(() => expect(field.value).toBe(''));
    expect(download.mock.calls[1][0].notes.fields[0]).toEqual({
      key: 'observations', label: 'Наблюдения', text: 'Great work.',
    });
  });
  it('discards unsaved comments when changing students', () => {
    const view = render(report('first'));
    fireEvent.change(screen.getByLabelText('Next steps'), { target: { value: 'First student only' } });
    view.rerender(report('second'));
    expect((screen.getByLabelText('Next steps') as HTMLTextAreaElement).value).toBe('');
  });
});
