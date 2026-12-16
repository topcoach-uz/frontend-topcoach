// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { counselorAlert } from 'src/lib/router/counselorAlert';
import CounselorConsoleGate from './CounselorConsoleGate';

const school = 'c226faaa-f9f0-47a6-a061-74e19bd4516d';
const conversation = 'fdcff221-f2a8-4720-9410-ef3c368854db';
const thread = 'b1475998-ae85-4e7e-bd43-b585d6fd506b';
const link = `/counselor-console?org=${school}&conversationId=${conversation}&branch=all`;
const auth = { isAuthenticated: true, profile: { id: 'staff' } };
const membership = {
  role: 'counselor', status: 'active', organization: { id: school, status: 'active' },
};
const fetchConversation = vi.fn();

vi.mock('src/app/store', () => ({
  useTypedSelector: (selector: (s: { auth: typeof auth }) => unknown) => selector({ auth }),
}));
vi.mock('src/app/services/users', () => ({ useGetMeQuery: () => ({ data: auth.profile }) }));
vi.mock('src/app/services/counselorConsoleApi', () => ({
  useGetMyOrgsQuery: () => ({ data: [membership] }),
  useGetOrgBranchesQuery: () => ({}),
}));
vi.mock('src/app/services/chat/chatApi', () => ({
  useGetConversationQuery: (id: string) => fetchConversation(id),
  useGetThreadsQuery: () => ({ currentData: { threads: [{ id: thread }] } }),
}));
vi.mock('src/components/chat/ChatModal', () => ({
  default: ({ conversationId, threadId, onClose }: { conversationId: string; threadId: string; onClose: () => void }) =>
    <button onClick={onClose}>Close {conversationId} {threadId}</button>,
}));
vi.mock('src/components/loader', () => ({ default: () => null }));
vi.mock('antd', () => ({ Alert: ({ message }: { message: string }) => <div>{message}</div> }));

function Location() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

function visit(url: string) {
  render(
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Location />
      <Routes>
        <Route path="/counselor-console/*" element={<CounselorConsoleGate />} />
        <Route path="/auth/signin" element={null} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  auth.isAuthenticated = true;
  fetchConversation.mockReset().mockReturnValue({
    currentData: { id: conversation, mentorId: auth.profile.id, conversationType: 'COUNSELOR_STUDENT' },
  });
});
afterEach(cleanup);

it('opens only the existing chat and removes its parameter on close', () => {
  visit(link);
  expect(fetchConversation).toHaveBeenCalledWith(conversation);
  fireEvent.click(screen.getByRole('button', { name: `Close ${conversation}` }));
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByRole('status').textContent).toBe(`/counselor-console?org=${school}&branch=all`);
});

it('opens a valid thread and removes both link parameters on close', () => {
  visit(link + '&threadId=' + thread);
  fireEvent.click(screen.getByRole('button', { name: `Close ${conversation} ${thread}` }));
  expect(screen.getByRole('status').textContent).toBe(`/counselor-console?org=${school}&branch=all`);
});

it('does not open a thread outside the conversation', () => {
  visit(link + '&threadId=' + school);
  expect(screen.queryByRole('button')).toBeNull();
});

it.each([link.replace(school, conversation), link.replace(conversation, 'malformed'), link + '&threadId=bad'])(
  'ignores an unrelated school or invalid conversation in %s', path => {
    visit(path);
    expect(fetchConversation).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).toBeNull();
  },
);

it('does not open the messenger if the logged-in user is not the counselor', () => {
  fetchConversation.mockReturnValue({ currentData: { mentorId: 'other', conversationType: 'COUNSELOR_STUDENT' } });
  visit(link);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('This chat is unavailable.')).toBeTruthy();
});

it.each([
  link,
  `/counselor-console/students/${conversation}?org=${school}&tab=tasks`,
  `/counselor-console/students/${conversation}?org=${school}&tab=mentor`,
])('returns to the original alert after sign-in for %s', path => {
  auth.isAuthenticated = false;
  visit(path);
  expect(screen.getByRole('status').textContent).toBe(`/auth/signin?redirect=${encodeURIComponent(path)}`);
  expect(fetchConversation).not.toHaveBeenCalled();
});

it.each(['//example.test' + link, 'https://example.test' + link, '/auth/..' + link, link.replace(school, '..')])(
  'does not accept %s as a counselor redirect', path => {
    expect(counselorAlert(path)).toBeNull();
  },
);
