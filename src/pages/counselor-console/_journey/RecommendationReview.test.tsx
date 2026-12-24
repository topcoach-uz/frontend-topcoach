// @vitest-environment jsdom
import { act as settle, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FinalLetter, Letter } from 'src/app/services/recommendationsApi';
import { InboxRecommendations } from '../pages/InboxRecommendations';
import { RecommendationReview } from './RecommendationReview.tsx';
import { StudentRecommendations } from './StudentRecommendations';
import { buildFeedback } from './recommendationReview';

const { act, load, list } = vi.hoisted(() => ({ act: vi.fn(), load: vi.fn(), list: vi.fn() }));
vi.mock('src/app/services/recommendationsApi', () => ({
  useCounselorLetterActionMutation: () => [act, { isLoading: false }],
  useCounselorLettersQuery: list,
  fetchFinalLetter: load,
}));

const letter: Letter = {
  id: 'letter', orgId: 'school', studentId: 'student', studentName: 'Alice', counselorId: 'counselor',
  counselorName: 'Counselor', teacherName: 'Ms Rivera', teacherEmail: 'rivera@example.test', subject: 'Physics',
  grades: '11', dueDate: '2999-01-01', answers: { whyTeacher: 'She taught me', goals: 'Engineering' }, note: '',
  status: 'in_review', version: 3, feedback: [], updatedAt: '2026-12-14T00:00:00Z', submittedAt: null,
};
const refresh = vi.fn();
const view = (change: Partial<Letter> = {}) =>
  <RecommendationReview letter={{ ...letter, ...change }} orgId="school" refreshing={false} refresh={refresh} />;
const button = (name: string) => screen.getByRole('button', { name });
const general = () => screen.getByLabelText<HTMLTextAreaElement>('General feedback');
const submitted = (change: Partial<Letter> = {}) => view({ status: 'submitted', ...change });
const final = (text: string): FinalLetter => ({ text, submittedAt: '2026-12-20T00:00:00Z' });
const signal = (call: number): AbortSignal => load.mock.calls[call][1];

/** A request that settles only when told to, even after it was aborted. */
function pending() {
  let resolve!: (value: FinalLetter) => void;
  let reject!: (cause: unknown) => void;
  load.mockReturnValueOnce(new Promise<FinalLetter>((yes, no) => { resolve = yes; reject = no; }));
  return {
    resolve: (text: string) => settle(async () => resolve(final(text))),
    reject: (status: number) => settle(async () => reject({ status })),
  };
}

function expectPrivate(element: HTMLElement) {
  expect(element.hasAttribute('data-sentry-block')).toBe(true);
  expect(element.getAttribute('data-clarity-mask')).toBe('true');
  expect([...element.classList]).toEqual(expect.arrayContaining(['sentry-block', 'ph-no-capture', 'ph-block']));
}

beforeEach(() => {
  act.mockReturnValue({ unwrap: async () => ({ ...letter, version: 4, status: 'approved' }) });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe('Recommendation review', () => {
  it('requires feedback to return a request and sends the reviewed version', async () => {
    render(view());
    fireEvent.click(button('Return for revision'));
    expect(screen.getByText(/Add at least one comment/)).toBeTruthy();
    fireEvent.change(general(), { target: { value: ' Add an example ' } });
    fireEvent.click(button('Return for revision'));
    fireEvent.click(button('Confirm'));
    await screen.findByText(/Returned to Alice/);
    expect(act).toHaveBeenCalledWith({
      orgId: 'school', id: 'letter', version: 3, action: 'return',
      feedback: [{ field: 'general', comment: 'Add an example', suggestion: '' }],
    });
  });

  it('does not contact the teacher until approval is followed by an explicit send', async () => {
    render(view());
    expect(screen.queryByRole('button', { name: 'Send to teacher' })).toBeNull();
    fireEvent.click(button('Approve'));
    fireEvent.click(button('Confirm'));
    fireEvent.click(await screen.findByRole('button', { name: 'Send to teacher' }));
    expect(act).toHaveBeenCalledOnce();
    fireEvent.click(button('Send email'));
    expect(act.mock.lastCall?.[0]).toMatchObject({ action: 'send', version: 4 });
    await screen.findByText(/Request sent/);
  });

  it('keeps feedback after a conflict until the counselor accepts the latest version', async () => {
    act.mockReturnValue({ unwrap: () => Promise.reject({ status: 409 }) });
    const { rerender } = render(view());
    fireEvent.change(general(), { target: { value: 'Keep me' } });
    fireEvent.click(button('Approve'));
    fireEvent.click(button('Confirm'));
    await screen.findByText('This request has changed');
    expect(refresh).toHaveBeenCalledOnce();
    rerender(view({ version: 5 }));
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    fireEvent.click(button('Use latest'));
    expect(general().value).toBe('Keep me');
    fireEvent.click(button('Approve'));
    fireEvent.click(button('Confirm'));
    expect(act.mock.lastCall?.[0].version).toBe(5);
    await screen.findByText('This request has changed');
  });

  it('keeps feedback on several answers while switching, and after a failed save', async () => {
    act.mockReturnValue({ unwrap: () => Promise.reject({ status: 500 }) });
    render(view());
    const answer = (name: RegExp) => screen.getByRole('button', { name });
    const field = (name: string) => screen.getByLabelText<HTMLTextAreaElement>(name);

    fireEvent.click(answer(/Why this teacher/));
    expect(document.activeElement).toBe(field('Comment on “Why this teacher”'));
    fireEvent.change(field('Comment on “Why this teacher”'), { target: { value: 'Add an example' } });
    fireEvent.click(answer(/Goals/));
    expect(answer(/Goals/).getAttribute('aria-pressed')).toBe('true');
    expect(field('Comment on “Goals”').value).toBe('');
    fireEvent.click(button('Suggest a replacement'));
    fireEvent.change(field('Replacement for “Goals”'), { target: { value: 'Civil engineering' } });

    fireEvent.click(button('Return for revision'));
    fireEvent.click(button('Confirm'));
    await screen.findByText(/Your feedback is still here/);
    expect(act.mock.lastCall?.[0].feedback).toEqual([
      { field: 'whyTeacher', comment: 'Add an example', suggestion: '' },
      { field: 'goals', comment: '', suggestion: 'Civil engineering' },
    ]);
    expect(field('Replacement for “Goals”').value).toBe('Civil engineering');
    fireEvent.click(button('Back to answer'));
    expect(document.activeElement).toBe(answer(/Goals/));
    fireEvent.click(answer(/Why this teacher/));
    expect(field('Comment on “Why this teacher”').value).toBe('Add an example');
  });

  it('leaves out blank answers unless they have earlier feedback', () => {
    render(view({ feedback: [{ field: 'awards', comment: 'List one award', suggestion: '' }] }));
    expect(screen.queryByText('Activities')).toBeNull();
    expect(screen.getByRole('button', { name: /Awards.*Not answered/ })).toBeTruthy();
    expect(screen.getByText('List one award')).toBeTruthy();
  });

  it.each([
    ['10–11', 'Physics · Grades 10–11'],
    ['Grade 10', 'Physics · Grade 10'],
    ['Grades 10–11, final mark A', 'Physics · Grades 10–11, final mark A'],
    ['11th grade', 'Physics · 11th grade'],
    ['  ', 'Physics'],
  ])('labels grades %j once', (grades, course) => {
    render(view({ grades }));
    expect(screen.getByText(course)).toBeTruthy();
  });

  it('opens a request from its row action', () => {
    const onSelect = vi.fn();
    list.mockReturnValue({ currentData: [letter], isError: false, isFetching: false, refetch: refresh });
    render(<StudentRecommendations orgId="school" userId="student" selectedId={null} onSelect={onSelect} />);
    fireEvent.click(button('Review request to Ms Rivera'));
    expect(onSelect).toHaveBeenCalledWith('letter');
  });

  it('explains the reminder limit', async () => {
    act.mockReturnValue({ unwrap: () => Promise.reject({ status: 429 }) });
    render(view({ status: 'with_teacher' }));
    fireEvent.click(button('Send reminder'));
    fireEvent.click(button('Send email'));
    await screen.findByText(/already sent in the last 24 hours/);
    expect(button('Reminder sent recently').hasAttribute('disabled')).toBe(true);
  });

  it('loads the private letter only on request, and discards it on hide', async () => {
    load.mockResolvedValueOnce(final('Private letter'));
    render(submitted());
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(button('Read letter'));
    expect(load).toHaveBeenCalledWith({ orgId: 'school', id: 'letter' }, expect.any(AbortSignal));
    await screen.findByText('Private letter');

    fireEvent.click(button('Hide letter'));
    expect(screen.queryByText('Private letter')).toBeNull();

    // Reading again asks the server again, so lost access takes effect.
    const second = pending();
    fireEvent.click(button('Read letter'));
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Private letter')).toBeNull();
    await second.reject(403);
    expect(screen.getByText(/no longer have access/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('ignores a response that arrives after the letter is hidden', async () => {
    const request = pending();
    render(submitted());
    fireEvent.click(button('Read letter'));
    fireEvent.click(button('Hide letter'));
    expect(signal(0).aborted).toBe(true);
    await request.resolve('Private letter');
    expect(screen.queryByText('Private letter')).toBeNull();
    expect(button('Read letter')).toBeTruthy();
  });

  it('never shows one letter’s late response under another letter', async () => {
    const first = pending();
    const { rerender } = render(submitted());
    fireEvent.click(button('Read letter'));

    rerender(submitted({ id: 'other' }));
    expect(signal(0).aborted).toBe(true);
    const second = pending();
    fireEvent.click(button('Read letter'));
    expect(load.mock.lastCall?.[0]).toEqual({ orgId: 'school', id: 'other' });

    await first.resolve('First letter');
    expect(screen.queryByText('First letter')).toBeNull();
    await second.resolve('Second letter');
    expect(screen.getByText('Second letter')).toBeTruthy();

    rerender(submitted({ id: 'third' }));
    expect(screen.queryByText('Second letter')).toBeNull();
    expect(button('Read letter')).toBeTruthy();
  });

  it('aborts on unmount and lets the counselor retry a failed load', async () => {
    load.mockRejectedValueOnce({ status: 500 });
    const { unmount } = render(submitted());
    fireEvent.click(button('Read letter'));
    await screen.findByText('Couldn’t load the letter');
    pending();
    fireEvent.click(button('Try again'));
    expect(load).toHaveBeenCalledTimes(2);
    unmount();
    expect(signal(1).aborted).toBe(true);
  });

  it('blocks every recommendation section from session replay', () => {
    list.mockReturnValue({ currentData: [letter], isError: false, isFetching: false, refetch: refresh });
    render(<MemoryRouter>
      {submitted()}
      <StudentRecommendations orgId="school" userId="student" selectedId={null} onSelect={vi.fn()} />
      <InboxRecommendations orgId="school" letters={[letter]} allBranches />
    </MemoryRouter>);
    for (const name of [
      'Recommendation letter review', 'Submitted letter', 'Recommendation requests', 'Recommendation letters',
    ]) expectPrivate(screen.getByRole('region', { name }));
  });

  it('sends only replacements the counselor actually changed', () => {
    const notes = {
      whyTeacher: { comment: '', suggestion: 'Old answer', original: 'Old answer' },
      goals: { comment: '', suggestion: 'Civil engineering', original: 'Engineering' },
    };
    expect(buildFeedback(notes, letter.answers)).toEqual([
      { field: 'goals', comment: '', suggestion: 'Civil engineering' },
    ]);
  });
});
