// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { StudentEssay } from 'src/app/services/student-hub/types';
import type { SchoolEssayReview } from 'src/app/services/schoolEssayReviewsApi';
import { CounselorEssayReview, EssayReviewStatus } from './CounselorEssayReview';

vi.mock('src/constants/storage', () => ({ ACCESS_TOKEN: 'access', LANGUAGE: 'language' }));
const send = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/schoolEssayReviewsApi', async importOriginal => {
  const data = await importOriginal<typeof import('src/app/services/schoolEssayReviewsApi')>();
  return { ...data, useSendSchoolEssayReviewMutation: () => [send, { isLoading: false }] };
});

const essay: StudentEssay = {
  id: 'essay', studentProfileId: 'profile', title: 'Building a library', prompt: 'What changed?',
  essayType: 'personal_statement', status: 'draft', content: 'First paragraph.\r\n\r\n  Second paragraph. ',
  wordCount: 4, characterCount: 42, isTemplate: false, isShared: false,
  createdAt: '2026-01-01', updatedAt: '2026-01-02', metadata: { wordLimit: 100 },
};
const round: SchoolEssayReview = {
  id: 'old', orgId: 'school', essayId: essay.id, studentUserId: 'student', counselorUserId: 'staff',
  schoolName: 'School', counselorName: 'Jade', essayStatus: 'draft', snapshotTitle: essay.title,
  snapshotContent: 'First paragraph.\nBefore revision.', snapshotWordCount: 4, snapshotVersion: 1,
  snapshotPrompt: essay.prompt, paragraphIndex: 1, feedback: 'Explain the change.',
  status: 'returned', dueDate: '2098-08-13', createdAt: '2026-08-01', updatedAt: '2026-08-12',
  returnedAt: '2026-08-12', returnedContent: essay.content,
};
const base = {
  orgId: 'school', userId: 'student', studentName: 'Alice', essay,
  reviews: [] as SchoolEssayReview[], reviewAvailable: true, refreshing: false, refresh: vi.fn(),
};
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const note = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
const deadline = (date: string) => fireEvent.change(screen.getByLabelText('Revision due'), { target: { value: date } });

beforeEach(() => {
  send.mockReturnValue({ unwrap: async () => ({ ...round, status: 'feedback_sent' }) });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn() }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('Counselor essay decisions', () => {
  it('scopes school and reviewer labels without changing the reviewed essay', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'student');
    const review = { ...round, counselorName: 'Demo Counselor', schoolName: 'TopCoach Demo School' };
    const view = render(<CounselorEssayReview {...base} reviews={[review]} />);
    expect(view.container.textContent).toContain('School counselor · TopCoach School');
    expect(view.container.textContent).not.toMatch(/demo/i);
    expect(view.container.textContent).toContain(review.feedback);
    view.rerender(<CounselorEssayReview {...base} userId="other" reviews={[{ ...review, studentUserId: 'other' }]} />);
    expect(view.container.textContent).toContain('Demo Counselor · School counselor · TopCoach Demo School');
  });

  it('sends the exact saved draft, selected paragraph, prior review and due date only after confirmation', async () => {
    render(<CounselorEssayReview {...base} reviews={[round]} college="Example College" />);
    expect(screen.getByText('Example College')).toBeTruthy();
    click('2 Second paragraph.');
    note('  Tell us more here.  ');
    deadline('2099-01-11');
    click('Request revision');
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByText(/Ask Alice to return/)).toBeTruthy();
    click('Cancel');
    expect(send).not.toHaveBeenCalled();
    click('Request revision');
    click('Confirm and send');
    await waitFor(() => expect(send).toHaveBeenCalledWith({
      userId: 'student', orgId: 'school', essayId: essay.id, decision: 'revision_requested',
      feedback: 'Tell us more here.', paragraphIndex: 1, expectedContent: essay.content,
      previousId: 'old', dueDate: '2099-01-11',
    }));
  });

  it('requires feedback and a current due date for revisions, but only sends feedback for a standalone note', async () => {
    render(<CounselorEssayReview {...base} />);
    click('Request revision');
    expect(screen.getByText(/Write feedback before/)).toBeTruthy();
    note('One change');
    deadline('2000-08-04');
    click('Request revision');
    expect(screen.getByText(/Choose a revision due date/)).toBeTruthy();
    click('Send note only');
    click('Confirm and send');
    await screen.findByText(/Visible to Alice/);
    expect(send.mock.calls[0][0]).toMatchObject({ decision: 'feedback_sent', feedback: 'One change' });
    expect(send.mock.calls[0][0].dueDate).toBeUndefined();
    expect(send.mock.calls[0][0].paragraphIndex).toBeUndefined();
  });

  it('confirms readiness independently of application status and without requiring a note', async () => {
    render(<CounselorEssayReview {...base} />);
    click('Mark ready');
    click('Confirm and send');
    await screen.findByText(/Visible to Alice/);
    expect(send.mock.calls[0][0]).toMatchObject({ decision: 'ready', expectedContent: essay.content });
    expect(send.mock.calls[0][0]).not.toHaveProperty('status');
    expect(send.mock.calls[0][0].feedback).toBeUndefined();
  });

  it('blocks pending revisions, missing permissions, submitted essays and uploads without draft text', () => {
    const ui = render(<CounselorEssayReview {...base} reviews={[{ ...round, status: 'revision_requested' }]} />);
    expect(screen.getByText(/Waiting for a revision/)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    ui.rerender(<CounselorEssayReview {...base} reviewAvailable={false} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    ui.rerender(<CounselorEssayReview {...base} essay={{ ...essay, status: 'submitted' }} />);
    expect(screen.queryByRole('textbox')).toBeNull();
    ui.rerender(<CounselorEssayReview {...base} essay={{ ...essay, content: '' }} download="Download file" />);
    expect(screen.getByText('Download file')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('preserves notes on conflict, refreshes and requires the reviewer to re-anchor against new text', async () => {
    send.mockReturnValueOnce({ unwrap: async () => { throw { status: 409 }; } });
    const ui = render(<CounselorEssayReview {...base} />);
    click('2 Second paragraph.');
    note('Try a new ending.');
    click('Send note only');
    click('Confirm and send');
    await screen.findByText('The draft or review has changed.');
    expect(base.refresh).toHaveBeenCalledOnce();
    ui.rerender(<CounselorEssayReview {...base} essay={{ ...essay, content: 'Revised.' }} />);
    expect(screen.getByDisplayValue('Try a new ending.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send note only' }).hasAttribute('disabled')).toBe(true);
    click('Use latest');
    expect(screen.getByText('General feedback')).toBeTruthy();
    click('Send note only');
    click('Confirm and send');
    await screen.findByText(/Visible to Alice/);
    expect(send.mock.calls[1][0]).toMatchObject({ expectedContent: 'Revised.', paragraphIndex: undefined });
  });

  it('compares frozen snapshots even when the current essay has changed again', () => {
    render(<CounselorEssayReview {...base} reviews={[round]} essay={{ ...essay, content: 'Newer draft' }} />);
    expect(screen.getByText(/The current draft differs/)).toBeTruthy();
    fireEvent.click(screen.getByText('Compare reviewed and returned drafts'));
    expect(screen.getByText('Before revision.')).toBeTruthy();
    expect(screen.getByText('Second paragraph.')).toBeTruthy();
    expect(screen.getByText(/Jade · School counselor/)).toBeTruthy();
    expect(screen.getByText('Explain the change.')).toBeTruthy();
  });

  it('does not present earlier approval as approval of newer text', () => {
    render(<EssayReviewStatus essay={essay} latest={{ ...round, status: 'ready' }} />);
    expect(screen.getByText('Updated draft')).toBeTruthy();
  });
});
