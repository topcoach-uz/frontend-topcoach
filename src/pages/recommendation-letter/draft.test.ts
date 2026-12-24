import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InvitationError, type Invitation } from './api';
import { LetterDraft } from './draft';

const invitation = (change: Partial<Invitation> = {}): Invitation => ({
  studentName: 'Student',
  teacherName: 'Teacher',
  subject: 'Physics',
  grades: '10',
  dueDate: '2027-01-10',
  answers: {},
  text: 'Start',
  version: 1,
  status: 'with_teacher',
  ...change,
});

const setup = () => {
  const client = {
    open: vi.fn<(token: string) => Promise<Invitation>>(),
    save: vi.fn(async (_token: string, version: number, text: string) =>
      invitation({ version: version + 1, text })),
    submit: vi.fn<(token: string, version: number, text: string) => Promise<void>>(async () => {}),
  };
  return { client, draft: new LetterDraft('token', invitation(), client) };
};

describe('LetterDraft', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces typing into one save and carries the new version forward', async () => {
    const { client, draft } = setup();
    draft.setText('A');
    draft.setText('AB');
    await vi.advanceTimersByTimeAsync(1_200);
    expect(client.save.mock.calls).toEqual([['token', 1, 'AB']]);
    expect(draft.getSnapshot().saveState).toBe('saved');

    draft.setText('ABC');
    await vi.advanceTimersByTimeAsync(1_200);
    expect(client.save).toHaveBeenLastCalledWith('token', 2, 'ABC');
  });

  it('keeps text and retries after a failed save', async () => {
    const { client, draft } = setup();
    client.save.mockRejectedValueOnce(new InvitationError('unavailable'));
    draft.setText('Kept');
    await vi.advanceTimersByTimeAsync(1_200);
    expect(draft.getSnapshot()).toMatchObject({ saveState: 'error', text: 'Kept' });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(draft.getSnapshot()).toMatchObject({ saveState: 'saved', text: 'Kept', saveProblem: '' });
  });

  it('recovers silently when a lost reply had in fact been saved', async () => {
    const { client, draft } = setup();
    client.save
      .mockRejectedValueOnce(new InvitationError('unavailable'))
      .mockRejectedValueOnce(new InvitationError('conflict'));
    client.open.mockResolvedValue(invitation({ version: 2, text: 'Mine' }));
    draft.setText('Mine');
    await vi.advanceTimersByTimeAsync(6_200);
    expect(draft.getSnapshot()).toMatchObject({ phase: 'editing', saveState: 'saved' });
  });

  it('asks the teacher to choose when another version was saved', async () => {
    const { client, draft } = setup();
    client.save.mockRejectedValueOnce(new InvitationError('conflict'));
    client.open.mockResolvedValue(invitation({ version: 5, text: 'Other' }));
    draft.setText('Mine');
    await draft.flush();
    expect(draft.getSnapshot()).toMatchObject({ phase: 'conflict', text: 'Mine', latestText: 'Other' });

    draft.keepMine();
    await vi.advanceTimersByTimeAsync(0);
    expect(client.save).toHaveBeenLastCalledWith('token', 5, 'Mine');
    expect(draft.getSnapshot()).toMatchObject({ phase: 'editing', saveState: 'saved' });
  });

  it('waits for a running save before submitting with its version', async () => {
    const { client, draft } = setup();
    draft.setText('Final');
    void draft.flush();
    await draft.submit();
    expect(client.submit.mock.calls).toEqual([['token', 2, 'Final']]);
    expect(draft.getSnapshot()).toMatchObject({ phase: 'submitted', text: '' });
  });

  it('flags an unconfirmed submit when the link then turns out to be closed', async () => {
    const { client, draft } = setup();
    client.submit
      .mockRejectedValueOnce(new InvitationError('unavailable'))
      .mockRejectedValueOnce(new InvitationError('closed'));
    await draft.submit();
    expect(draft.getSnapshot()).toMatchObject({ phase: 'editing', submitUncertain: true });
    await draft.submit();
    expect(draft.getSnapshot()).toMatchObject({ phase: 'closed', submitUncertain: true, text: 'Start' });
  });
});
