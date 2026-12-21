// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { TaskDto } from 'src/app/services/fullSupportApi';
import { AssignedTaskList } from './MentorAssignedTasks';

vi.mock('src/app/services/fullSupportApi', () => ({}));
vi.mock('src/app/services/api/const', () => ({ hostName: '' }));
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('School assignment labels', () => {
  it('limits short names to the configured student without changing the stored responses', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'student');
    const task: TaskDto = {
      id: 'task', studentUserId: 'student', task: 'DEMO · Prepare an agenda', mentorName: 'Demo Counselor',
      deadline: '2099-12-24', status: 'submitted', hasFeedback: true, reviewHistory: [],
      submissionText: 'DEMO · Compare the two programs.', feedback: 'DEMO · Bring your notes.',
    };
    function list(schoolName: string) {
      return <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AssignedTaskList schoolName={schoolName} tasks={[task]} onSubmit={vi.fn()} />
      </MemoryRouter>;
    }
    const view = render(list('TopCoach Demo School'));
    expect(screen.queryByRole('article')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /In review/ }));
    expect(screen.getByRole('article').textContent).not.toMatch(/demo/i);
    expect(screen.getByRole('article').textContent).toContain('From Counselor');
    expect(screen.getByText('Prepare an agenda')).toBeTruthy();
    expect(screen.getByText('Compare the two programs.')).toBeTruthy();
    expect(task.submissionText).toBe('DEMO · Compare the two programs.');
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'other');
    view.rerender(list('TopCoach Demo School'));
    expect(screen.getByText('DEMO · Prepare an agenda')).toBeTruthy();
    expect(screen.getByRole('article').textContent).toContain('From Demo Counselor');
  });
});
