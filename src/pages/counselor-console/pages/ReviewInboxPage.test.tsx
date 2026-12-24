// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import type { InboxItem } from 'src/app/services/schoolReviewInboxApi';
import ReviewInboxPage from './ReviewInboxPage';

const { query, context, letters } = vi.hoisted(() => ({ query: vi.fn(), context: vi.fn(), letters: vi.fn() }));
vi.mock('src/app/services/recommendationsApi', () => ({ useCounselorLettersQuery: letters }));
vi.mock('src/app/services/schoolReviewInboxApi', () => ({ useGetSchoolReviewInboxQuery: query }));
vi.mock('../CounselorConsoleContext', () => ({ useCounselorConsole: context }));

const item: InboxItem = {
  id: 'work &1', userId: 'student', studentName: 'Alice', kind: 'essay',
  title: 'Library', status: 'returned', dueDate: '2026-12-15', updatedAt: '2026-12-14', overdue: false,
};
const data = { counts: { review: 1, available: 2, waiting: 3, done: 4 }, pageSize: 20, items: [item] };
const scope = { orgId: 'school', branchId: 'north' };
const mount = (search = '') => render(
  <MemoryRouter initialEntries={['/reviews' + search]} future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
    <ReviewInboxPage />
  </MemoryRouter>,
);

beforeEach(() => {
  context.mockReturnValue({ ...scope, org: { name: 'School' } });
  query.mockReturnValue({ currentData: data });
  letters.mockReturnValue({ currentData: [] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('School review inbox', () => {
  it('keeps school and branch scope, rejects malformed filters and resets pagination on changes', () => {
    mount('?org=other&queue=bogus&kind=bogus&page=0');
    expect(query.mock.calls[0][0]).toEqual({ ...scope, queue: 'review', kind: 'all', page: 1 });
    expect(screen.getByRole('link').getAttribute('href')).toContain('org=school');
    expect(screen.getByText('Revision returned')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Reviewed 4/ }));
    fireEvent.change(screen.getByLabelText('Filter by work type'), { target: { value: 'document' } });
    expect(query.mock.lastCall?.[0]).toEqual({ ...scope, queue: 'done', page: 1, kind: 'document' });
  });

  it.each(['task', 'essay', 'document'] as const)('links each %s to the exact student and record', kind => {
    query.mockReturnValue({ currentData: { ...data, items: [{ ...item, kind }] } });
    mount();
    const url = new URL(screen.getByRole('link').getAttribute('href')!, 'https://example.test');
    expect(url.pathname).toBe('/counselor-console/students/student');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      org: 'school', from: 'reviews', tab: kind + 's', [kind + 'Id']: item.id,
    });
  });

  it('shows overdue deadlines and starts at page one after switching queues', () => {
    query.mockReturnValue({ currentData: { ...data, items: [{ ...item, overdue: true }] } });
    mount('?queue=waiting&page=2&kind=essay');
    expect(screen.getByText('Overdue')).toBeTruthy();
    expect(screen.getByText('Due 15 Dec 2026')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Needs review/ }));
    expect(query.mock.lastCall?.[0]).toEqual({ ...scope, queue: 'review', page: 1, kind: 'essay' });
  });

  it('offers available drafts from an empty queue', () => {
    query.mockReturnValue({ currentData: { ...data, items: [] } });
    mount();
    fireEvent.click(screen.getByText('Browse drafts and files'));
    expect(query.mock.lastCall?.[0].queue).toBe('available');
  });

  it('hides stale results on failure and retries only on request', () => {
    const refetch = vi.fn();
    query.mockReturnValue({ currentData: data, isError: true, refetch });
    mount();
    expect(screen.queryByText(item.title)).toBeNull();
    fireEvent.click(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('adds assigned letters to the matching queue and links to the request', () => {
    const letter = { id: 'letter', studentId: 'student', studentName: 'Alice', teacherName: 'Ms Rivera',
      subject: 'Physics', dueDate: '2999-01-01', updatedAt: '2026-12-14', status: 'in_review' };
    letters.mockReturnValue({ currentData: [letter, { ...letter, id: 'sent', teacherName: 'Mr Stone', status: 'with_teacher' }] });
    mount('?kind=letter');
    expect(query.mock.lastCall?.[1].skip).toBe(true);
    expect(screen.queryByText('Mr Stone · Physics')).toBeNull();
    const url = new URL(screen.getByRole('link').getAttribute('href')!, 'https://example.test');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      org: 'school', tab: 'essays', recommendationId: 'letter', from: 'reviews',
    });
    fireEvent.click(screen.getByRole('button', { name: /Waiting 1/ }));
    expect(screen.getByText('Mr Stone · Physics')).toBeTruthy();
  });

  it('keeps other work visible when letters fail and retries them separately', () => {
    const refetch = vi.fn();
    letters.mockReturnValue({ isError: true, refetch });
    mount();
    expect(screen.getByText(item.title)).toBeTruthy();
    fireEvent.click(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('does not fetch without a school', () => {
    context.mockReturnValue({});
    mount();
    expect(query).not.toHaveBeenCalled();
    expect(screen.getByText(/Choose a school/)).toBeTruthy();
  });
});
