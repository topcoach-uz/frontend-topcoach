// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MessageStatus, MessageType } from 'src/app/services/chat/types';
import MessageBubble from './MessageBubble';
import MessengerExperience from './MessengerExperience';

const student = { id: 'student', profile: { name: 'Demo student' } };
const staff = { id: 'staff', profile: { name: 'Amina' } };
const school = {
  id: 'school', conversationType: 'COUNSELOR_STUDENT',
  studentId: student.id, student, mentorId: staff.id, mentor: staff,
};
const mentor = {
  ...school, id: 'mentor-chat', conversationType: undefined,
  mentorId: 'other', mentor: { id: 'other', profile: { name: 'Bek' } },
};
const mentorQuery = vi.fn();
let schoolOnly = false;
let threadTitle = 'Check-in';
vi.mock('src/hooks/useSchoolSupport', () => ({ useSchoolSupportOnly: (enabled: boolean) => enabled && schoolOnly }));
let viewer = student;
let inbox = [school, mentor];

vi.mock('src/app/store', () => ({
  useAppDispatch: () => vi.fn(),
  useTypedSelector: () => viewer,
}));
vi.mock('src/hooks/useScreenSize', () => ({ useScreenSize: () => ({ screenSize: 1000 }) }));
vi.mock('src/hooks/useSegmentLens', () => ({ useSegmentLens: () => ({}) }));
vi.mock('src/lib/socket', () => ({ useSocket: () => ({}) }));
vi.mock('src/utils', () => ({ getLatestCreatedImg: () => null }));
vi.mock('src/app/services/chat/chatApi', () => ({
  useGetConversationQuery: (id: string) => ({ currentData: inbox.find(c => c.id === id) }),
  useGetThreadsQuery: () => ({ currentData: { threads: [{ id: 'a', title: threadTitle }] } }),
  useGetUnreadCountQuery: () => ({}),
  useGetConversationsQuery: () => ({ data: { conversations: inbox } }),
}));
vi.mock('src/app/services/mentors', () => ({
  useGetMentorDetailQuery: (...args: unknown[]) => mentorQuery(...args),
}));
vi.mock('./MessageList', () => ({ default: () => null }));
vi.mock('./ChatInput', () => ({ default: () => null }));

beforeEach(() => {
  schoolOnly = false;
  threadTitle = 'Check-in';
  viewer = student;
  inbox = [school, mentor];
  mentorQuery.mockReset().mockReturnValue({});
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function open(id: string, general = true) {
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <MessengerExperience conversationId={id} openToGeneralConversation={general} onConversationChange={vi.fn()} />
    </MemoryRouter>,
  );
}

it('keeps the school conversation out of Mentors and skips the mentor profile even in general chat', () => {
  open(school.id);
  const header = within(screen.getByRole('main'));
  expect(header.getByText('School counselor')).toBeTruthy();
  expect(header.getByRole('button', { name: /Amina/ }).hasAttribute('disabled')).toBe(true);
  expect(mentorQuery).toHaveBeenCalledWith({ mentorId: staff.id }, { skip: true });
  const list = within(screen.getByRole('complementary'));
  fireEvent.click(list.getByRole('tab', { name: 'Mentors' }));
  expect(list.queryByText('Amina')).toBeNull();
  expect(list.getByText('Bek')).toBeTruthy();
  fireEvent.click(list.getByRole('tab', { name: 'Counselors' }));
  expect(list.getByText('School counselor')).toBeTruthy();
  expect(list.queryByText('Bek')).toBeNull();
});

it('shows school counselor in the thread picker and omits an empty Mentors filter', () => {
  inbox = [school];
  open(school.id, false);
  expect(screen.queryByRole('tab', { name: 'Mentors' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Toggle session threads' }));
  expect(screen.getByText('Amina (School counselor) - Check-in')).toBeTruthy();
});

it('opens counselor-only messages on the school filter and keeps past contacts available in All', () => {
  schoolOnly = true;
  open(school.id);
  const list = within(screen.getByRole('complementary'));
  expect(list.getByRole('tab', { name: 'Counselors' }).getAttribute('aria-selected')).toBe('true');
  expect(list.queryByRole('tab', { name: 'Mentors' })).toBeNull();
  expect(list.queryByText('Bek')).toBeNull();
  fireEvent.click(list.getByRole('tab', { name: 'All' }));
  expect(list.getByText('Bek')).toBeTruthy();
});

it('keeps a previous staff role out of the active student counselor filter', () => {
  schoolOnly = true;
  const pastStudent = { id: 'former', profile: { name: 'Previous student' } };
  inbox.push({ ...school, id: 'past-school', mentorId: student.id, mentor: student, studentId: pastStudent.id, student: pastStudent });
  open(school.id);
  const list = within(screen.getByRole('complementary'));
  expect(list.getByRole('tab', { name: 'Counselors' }).getAttribute('aria-selected')).toBe('true');
  expect(list.getByText('Amina')).toBeTruthy();
  expect(list.queryByRole('tab', { name: 'Mentors' })).toBeNull();
  expect(list.queryByText('Previous student')).toBeNull();
  fireEvent.click(list.getByRole('tab', { name: 'All' }));
  expect(list.getByText('Previous student')).toBeTruthy();
});

it('shows Student to the counselor', () => {
  viewer = staff;
  inbox = [school];
  open(school.id);
  expect(within(screen.getByRole('main')).getByText('Student')).toBeTruthy();
});

it('retains the mentor profile link for legacy mentorship chats', () => {
  open(mentor.id, false);
  const header = within(screen.getByRole('main'));
  expect(header.getByText('Mentor')).toBeTruthy();
  expect(header.getByRole('button', { name: /Bek/ }).hasAttribute('disabled')).toBe(false);
  expect(mentorQuery).toHaveBeenCalledWith({ mentorId: mentor.mentorId }, { skip: false });
});

it('uses the configured school labels in the student inbox, conversation and thread picker', () => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', student.id);
  const counselor = { ...staff, profile: { name: 'Demo Counselor' } };
  inbox = [{ ...school, mentor: counselor }];
  threadTitle = 'TopCoach Demo School';
  open(school.id, false);
  expect(within(screen.getByRole('complementary')).getByText('Counselor')).toBeTruthy();
  expect(within(screen.getByRole('main')).getByText('Counselor')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Toggle session threads' }));
  expect(screen.getByText('Counselor (School counselor) - TopCoach School')).toBeTruthy();
  expect(counselor.profile.name).toBe('Demo Counselor');
});

it('shows the school alias to the counselor without renaming the student', () => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', student.id);
  viewer = staff;
  inbox = [school];
  threadTitle = 'TopCoach Demo School';
  open(school.id, false);
  fireEvent.click(screen.getByRole('button', { name: 'Toggle session threads' }));
  expect(screen.getByText('Demo student (Student) - TopCoach School')).toBeTruthy();
});

it('keeps names unchanged for other students and other chat types', () => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'another-student');
  const counselor = { ...staff, profile: { name: 'Demo Counselor' } };
  inbox = [{ ...school, mentor: counselor }];
  open(school.id);
  expect(within(screen.getByRole('main')).getByText('Demo Counselor')).toBeTruthy();
  cleanup();
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', student.id);
  inbox = [{ ...school, conversationType: 'PEER', mentor: counselor }];
  open(school.id);
  expect(within(screen.getByRole('main')).getByText('Demo Counselor')).toBeTruthy();
});

it('uses the counselor alias for a message sender and preserves the original message', () => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', student.id);
  const date = '2026-12-17T12:00:00Z';
  render(
    <MessageBubble
      conversation={{
        id: school.id, conversationType: 'COUNSELOR_STUDENT', mentorId: staff.id, studentId: student.id,
        unreadCountStudent: 0, unreadCountMentor: 0, createdAt: date, updatedAt: date,
      }}
      message={{
        id: 'msg', conversationId: school.id, senderId: staff.id, messageType: MessageType.TEXT,
        status: MessageStatus.SENT, message: 'Welcome to TopCoach Demo School', editHistory: [],
        sender: { id: staff.id, email: 'staff@example.com', profile: { name: 'Demo Counselor' } },
        metadata: {}, sentAt: date, createdAt: date, updatedAt: date,
      }}
    />,
  );
  expect(screen.getByText('Counselor')).toBeTruthy();
  expect(screen.getByText('Welcome to TopCoach Demo School')).toBeTruthy();
});

it('distinguishes school staff without a profile from the existing counselor', () => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', student.id);
  const missing = { ...school, id: 'second', mentorId: 'staff2', mentor: { id: 'staff2', profile: null, email: 'private@example.org' } };
  inbox = [{ ...school, mentor: { ...staff, profile: { name: 'Demo Counselor' } } }, missing as unknown as typeof school];
  open(missing.id);
  const list = within(screen.getByRole('complementary'));
  expect(list.getByText('Counselor')).toBeTruthy();
  expect(list.getByText('School staff')).toBeTruthy();
  expect(within(screen.getByRole('main')).getByText('School staff')).toBeTruthy();
  expect(screen.queryByText('Unknown User')).toBeNull();
  expect(screen.queryByText('private@example.org')).toBeNull();
  expect(missing.mentor.profile).toBeNull();
});

it('uses the public username before the school staff fallback', () => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', student.id);
  const contact = { ...staff, profile: { name: ' ', username: '@schoolcontact' } };
  inbox = [{ ...school, mentor: contact }];
  open(school.id);
  expect(within(screen.getByRole('main')).getByText('@schoolcontact')).toBeTruthy();
});
