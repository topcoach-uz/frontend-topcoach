// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import StudentReport from './StudentReport';

const download = vi.hoisted(() => vi.fn());
const tasks = vi.hoisted(() => [] as { task: string; status: string }[]);
const meetings = vi.hoisted(() => vi.fn(() => ({ currentData: [] as unknown[] })));
vi.mock('src/app/services/orgMeetingsApi', () => ({ useGetCounselorMeetingsQuery: meetings }));
vi.mock('./reportPdf', () => ({ downloadReport: download }));
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetStudentIeltsDetailQuery: () => ({ currentData: { skills: [] } }),
  useGetStudentProgramsQuery: () => ({ currentData: {} }),
}));
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyDashboardQuery: () => ({ currentData: { data: { stats: {
    totalApplications: 0, submittedApplications: 0, totalEssays: 0, finalizedEssays: 0, totalDocuments: 0, totalScholarships: 3,
  } } } }),
  useGetStudentJourneyTasksQuery: () => ({ currentData: { data: tasks } }),
  useGetStudentLearningActivityQuery: () => ({ currentData: { data: {
    lessons: 0, researchVideos: 0, liveClasses: 0, mentoring: 0, support: 0,
  } } }),
}));

const report = (userId: string) =>
  <StudentReport orgId="school" userId={userId} school="School" studentName="Student" />;

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  download.mockReset();
  tasks.length = 0;
  meetings.mockReturnValue({ currentData: [] });
});

describe('Student report preview and PDF', () => {
  it.each([
    ['English', 'Fictional sample data'],
    ['Русский', 'Демонстрационные данные'],
    ['O‘zbekcha', 'Namunaviy ma’lumotlar'],
  ])('keeps preview and PDF labels consistent in %s without changing tasks', async (language, label) => {
    tasks.push({ task: 'DEMO · Compare programs', status: 'assigned' });
    const props = { orgId: 'school', userId: 'student', school: 'TopCoach School', studentName: 'Student' };
    const view = render(<StudentReport {...props} demoLabels="visible" />);
    fireEvent.click(screen.getByText(language));
    expect(screen.getByText(new RegExp(label))).toBeTruthy();
    expect(screen.getByText('DEMO · Compare programs')).toBeTruthy();
    view.rerender(<StudentReport {...props} demoLabels="hidden" />);
    expect(screen.queryByText(new RegExp(label))).toBeNull();
    expect(screen.getByText('Compare programs')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /PDF/ }));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    const pdf = download.mock.calls[0][0];
    expect(pdf.student).toBe('Student');
    expect(pdf.tables.at(-1).rows[0][0]).toBe('Compare programs');
    expect(tasks[0].task).toBe('DEMO · Compare programs');
    view.rerender(<StudentReport {...props} />);
    expect(screen.getByText('DEMO · Compare programs')).toBeTruthy();
  });

  it('uses the selected school label and identifies fictional data in every PDF language', async () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'selected');
    const form = (userId: string) =>
      <StudentReport userId={userId} orgId="school" studentName="Student" school="TopCoach Demo School" demoLabels="visible" />;
    const view = render(form('selected'));
    for (const [language, button, sample] of [
      ['English', 'Download PDF', 'Fictional sample data'],
      ['Русский', 'Скачать PDF', 'Вымышленные данные'],
      ['O‘zbekcha', 'PDF yuklab olish', 'Namunaviy ma’lumotlar'],
    ]) {
      fireEvent.click(screen.getByText(language));
      expect(view.container.textContent).toContain(sample);
      expect(view.container.textContent).not.toMatch(/demo|демо/i);
      fireEvent.click(screen.getByText(button));
      await waitFor(() => expect(download).toHaveBeenCalledOnce());
      const pdf = download.mock.calls[0][0];
      expect(pdf.school).toBe('TopCoach School');
      expect(pdf.student).toContain(sample);
      expect(JSON.stringify(pdf)).not.toMatch(/demo|демо/i);
      download.mockClear();
    }
    view.rerender(<StudentReport userId="selected" orgId="school" studentName="Student"
      school="TopCoach Demo School" demoLabels="hidden" />);
    expect(view.container.textContent).not.toMatch(/demo|демо|Namunaviy/i);
    fireEvent.click(screen.getByText('PDF yuklab olish'));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    expect(download.mock.calls[0][0]).toMatchObject({ school: 'TopCoach School', student: 'Student' });
    download.mockClear();
    view.rerender(form('other'));
    fireEvent.click(screen.getByText('Download PDF'));
    await waitFor(() => expect(download).toHaveBeenCalledOnce());
    expect(download.mock.calls[0][0].school).toBe('TopCoach Demo School');
  });

  it('counts only scoped future meetings and active invitations, without exporting appointment details', async () => {
    const scheduled = {
      id: 'visit', orgId: 'school', studentUserId: 'student', counselorUserId: 'staff', title: 'Private subject',
      status: 'scheduled', confirmedSlotId: 'slot',
      slots: [{ id: 'slot', startsAt: '2099-05-15T10:00:00Z', endsAt: '2099-05-15T11:00:00Z' }],
    };
    const past = { ...scheduled, slots: [{ id: 'slot', startsAt: '2001-05-15T10:00:00Z', endsAt: '2001-05-15T11:00:00Z' }] };
    meetings.mockReturnValue({ currentData: [
      scheduled, past, { ...scheduled, orgId: 'other' }, { ...scheduled, studentUserId: 'other' },
      { ...scheduled, status: 'cancelled' }, { ...scheduled, confirmedSlotId: null },
      { ...past, status: 'proposed' }, { ...scheduled, status: 'proposed' }, { ...scheduled, status: 'proposed' },
    ] });
    render(report('student'));
    const preview = () => screen.getAllByRole('row').slice(1).map(row => Array.from(row.children, cell => cell.textContent));
    expect(preview()).toContainEqual(['Confirmed upcoming counselor sessions', '1']);
    expect(preview()).toContainEqual(['Counselor invitations awaiting reply', '2']);
    expect(preview()).toContainEqual(['Scholarship applications', '3']);
    expect(screen.queryByText('Mentor appointments attended')).toBeNull();
    for (const [language, button] of [['English', 'Download PDF'], ['Русский', 'Скачать PDF'], ['O‘zbekcha', 'PDF yuklab olish']]) {
      fireEvent.click(screen.getByText(language));
      fireEvent.click(screen.getByText(button));
      await waitFor(() => expect(download).toHaveBeenCalled());
      expect(download.mock.calls[0][0].tables[0].rows).toEqual(preview());
      expect(JSON.stringify(download.mock.calls[0][0])).not.toContain('Private subject');
      download.mockClear();
    }
  });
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
