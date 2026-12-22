// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigProvider, message } from 'antd';
import type { StudentDocument } from 'src/app/services/student-hub/types';
import type { SchoolDocumentReview } from 'src/app/services/schoolDocumentReviewsApi';
import { SchoolDocumentReviewPanel } from './SchoolDocumentReviewPanel';

const send = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/schoolDocumentReviewsApi', () => ({
  useReviewSchoolDocumentMutation: () => [send, { isLoading: false }],
}));

const stamp = '2026-12-10T18:00:00Z';
const file: StudentDocument = {
  id: 'file', studentProfileId: 'profile', documentType: 'resume', fileName: 'CV.pdf',
  filePath: '', isVerified: false, uploadedBy: 'student', metadata: {}, updatedAt: stamp, createdAt: stamp,
};
const review: SchoolDocumentReview = {
  id: 'old', orgId: 'school', studentUserId: 'student', schoolName: 'School', counselorName: 'Jade',
  counselorUserId: 'advisor', documentId: file.id, versionId: 'first', version: 1,
  fileName: file.fileName, documentUpdatedAt: stamp, isCurrent: true, status: 'revision_requested',
  feedback: 'Add contact information.', createdAt: stamp,
};
const shared = {
  file, userId: 'student', orgId: 'school', studentName: 'Alice', download: 'Download file',
  onClose: vi.fn(), reload: vi.fn(),
};
const mount = (reviews: SchoolDocumentReview[] = []) => render(
  <ConfigProvider theme={{ token: { motion: false } }}>
    <SchoolDocumentReviewPanel {...shared} reviewHistory={reviews} />
  </ConfigProvider>,
);
const submit = () => screen.getByRole('button', { name: 'Share review' });

beforeEach(() => {
  send.mockReturnValue({ unwrap: async () => review });
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => styles(element));
  vi.spyOn(message, 'success').mockImplementation(vi.fn());
});
afterEach(() => {
  vi.unstubAllEnvs();
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('School document review', () => {
  it('keeps the original review feedback while presenting the selected counselor alias', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'student');
    mount([{ ...review, counselorName: 'Demo Counselor' }]);
    expect(screen.getByText(/^Counselor ·/)).toBeTruthy();
    expect(screen.queryByText(/Demo Counselor/)).toBeNull();
    expect(screen.getByText('Add contact information.')).toBeTruthy();
  });

  it('requires a specific revision note and explicitly shares it for this version only', async () => {
    mount();
    expect(submit().hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByText('Request revision'));
    const field = screen.getByRole('textbox');
    fireEvent.change(field, { target: { value: '  ' } });
    expect(submit().hasAttribute('disabled')).toBe(true);
    fireEvent.change(field, { target: { value: '  Add dates.  ' } });
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(submit());
    await waitFor(() => expect(shared.onClose).toHaveBeenCalledOnce());
    expect(send).toHaveBeenCalledWith({
      orgId: 'school', userId: 'student', decision: 'revision_requested', documentId: file.id,
      expectedUpdatedAt: stamp, feedback: 'Add dates.',
    });
  });

  it('shows earlier decisions and permits approval of a replacement file without a note', async () => {
    mount([{ ...review, isCurrent: false }]);
    expect(screen.getByText('Add contact information.')).toBeTruthy();
    fireEvent.click(screen.getByText('Approve this version'));
    fireEvent.click(submit());
    await waitFor(() => expect(shared.onClose).toHaveBeenCalledOnce());
    expect(send.mock.calls[0][0]).toMatchObject({ decision: 'approved', feedback: undefined });
  });

  it('does not allow a second decision for the same version', () => {
    mount([review]);
    expect(screen.getByText('Download file')).toBeTruthy();
    expect(screen.getByText(/Version 1 · Revision requested/)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText('Share review')).toBeNull();
  });

  it('reloads stale versions on conflict and does not claim success', async () => {
    send.mockReturnValueOnce({ unwrap: async () => { throw { status: 409 }; } });
    mount();
    fireEvent.click(screen.getByText('Approve this version'));
    fireEvent.click(submit());
    await screen.findByText(/file or its review has changed/);
    expect(shared.reload).toHaveBeenCalledOnce();
    expect(shared.onClose).not.toHaveBeenCalled();
    expect(message.success).not.toHaveBeenCalled();
  });
});
