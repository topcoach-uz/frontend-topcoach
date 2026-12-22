// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { StudentProgram } from 'src/app/services/studentProgramsApi';
import MyProgramsStudentPage from './MyProgramsStudentPage';

const contact = { name: 'Demo Counselor', school: 'Example School', conversationId: 'school-chat' };
const seat = { role: 'student', status: 'active', organization: { id: 'school', status: 'active', name: contact.school } };
const meeting = {
  id: 'visit', studentUserId: 'student', counselorUserId: 'staff', counselorName: contact.name, orgId: 'school',
  status: 'scheduled', confirmedSlotId: 'time',
  slots: [{ id: 'time', startsAt: '2099-11-11T13:00:00Z', endsAt: '2099-11-11T14:00:00Z' }],
};
const auth = { profile: { id: 'student' } };
let school: { currentData: typeof seat[]; isLoading: boolean };
let meetings: typeof meeting[];
let programs: StudentProgram[];
let sharedTasks: StudentProgram['tasks'] = [];
const createMentorChat = vi.fn();

vi.mock('src/app/store', () => ({
  useTypedSelector: (selector: (s: { auth: typeof auth }) => unknown) => selector({ auth }),
}));
vi.mock('src/app/services/studentProgramsApi', () => ({
  useGetMyMentoringProgramsQuery: () => ({
    currentData: { data: { programs, unscopedSessions: [], unscopedTasks: sharedTasks } },
  }),
}));
vi.mock('src/app/services/student-hub/orgMembershipApi', () => ({ useGetMyOrgMembershipQuery: () => school }));
vi.mock('src/app/services/orgMeetingsApi', () => ({ useGetMyCounselorMeetingsQuery: () => ({ currentData: meetings }) }));
vi.mock('src/app/services/fullSupportApi', () => ({}));
vi.mock('src/app/services/chat/chatApi', () => ({
  useFindOrCreateConversationMutation: () => [createMentorChat, {}],
  useGetConversationsQuery: () => ({
    currentData: { conversations: [{ id: contact.conversationId, conversationType: 'COUNSELOR_STUDENT', studentId: 'student', mentorId: 'staff' }] },
  }),
}));
vi.mock('src/components/chat/ChatModal', () => ({
  default: ({ conversationId }: { conversationId: string }) => <div role="dialog">{conversationId}</div>,
}));
vi.mock('src/hooks/useSegmentLens', () => ({ useSegmentLens: () => ({}) }));
vi.mock('src/components/student-hub/ui', () => ({ ViewTabs: () => null }));
vi.mock('src/components/session-recording/SessionRecording', () => ({ SessionRecording: () => null }));
vi.mock('src/app/services/programReports', () => ({ downloadProgramReport: vi.fn() }));
vi.mock('src/app/services/fullSupportCheckoutApi', () => ({}));
vi.mock('./ProgramPayments', () => ({ ProgramPayments: () => null }));

function visit(url = '/student-hub?section=others&target=full-support&program=full_support') {
  return render(
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <MyProgramsStudentPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  school = { currentData: [seat], isLoading: false };
  meetings = [meeting];
  sharedTasks = [];
  programs = [{
    id: 'current', program: 'full_support', state: 'active', startsAt: '2026-01-01', teachingEndsAt: null,
    accessEndsAt: null, roles: ['essays', 'application'], mentors: [], allocatedMinutes: null, usedMinutes: 0,
    remainingMinutes: null, roadmapUrl: null, sessions: [], tasks: [], milestones: [],
  }];
  createMentorChat.mockReset();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('Student program contact', () => {
  it('shortens the TopCoach school card without losing the scheduled session or private thread', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'student');
    school = { currentData: [{ ...seat, organization: { ...seat.organization, name: 'TopCoach Demo School' } }], isLoading: false };
    sharedTasks = [{ id: 'mine', task: 'Feedback', deadline: '2099-11-10', status: 'submitted', mentorUserId: 'staff', mentorName: contact.name }];
    const { container } = visit();
    expect(container.textContent).not.toMatch(/demo/i);
    const card = screen.getByRole('region', { name: 'Your school counselor' });
    expect(card.textContent).not.toMatch(/demo/i);
    expect(card.querySelector('h3')?.textContent).toBe('Counselor');
    expect(card.textContent).toContain('TopCoach School');
    expect(screen.getByRole('link', { name: 'View sessions' }).getAttribute('href')).toBe('/student-hub/sessions?meeting=visit');
    fireEvent.click(screen.getByRole('button', { name: 'Message counselor' }));
    expect(screen.getByRole('dialog').textContent).toBe('school-chat');
    fireEvent.click(screen.getByRole('link', { name: 'Lessons' }));
    expect(container.textContent).not.toMatch(/demo/i);
    fireEvent.click(screen.getByRole('link', { name: 'All programs' }));
    expect(container.textContent).not.toMatch(/demo/i);
  });

  it('displays a school contact and opens the existing counselor thread across program tabs', () => {
    programs[0].tasks = [{ id: 'task', task: 'Essay outline', deadline: '2099-11-10', status: 'assigned', mentorUserId: '', mentorName: 'Mentor' }];
    const { container } = visit();
    expect(screen.getByText(contact.name)).toBeTruthy();
    expect(screen.getByText(contact.school)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View sessions' }).getAttribute('href')).toBe('/student-hub/sessions?meeting=visit');
    expect(screen.getByText('Essay outline')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Message counselor' }));
    expect(screen.getByRole('dialog').textContent).toBe(contact.conversationId);
    expect(container.textContent).not.toMatch(/mentor|not assigned/i);
    fireEvent.click(screen.getByRole('link', { name: 'Counselor' }));
    expect(screen.getByText(contact.name)).toBeTruthy();
    expect(container.textContent).not.toMatch(/mentor|matching/i);
    fireEvent.click(screen.getByRole('link', { name: 'Lessons' }));
    expect(screen.getByRole('link', { name: 'View counselor sessions' }).getAttribute('href')).toBe('/student-hub/sessions?meeting=visit');
    expect(container.textContent).toContain('2099');
    expect(container.textContent).not.toMatch(/no lessons|teaching time/i);
    expect(container.textContent).not.toMatch(/mentor/i);
    // Program tasks live on the shared Tasks page (no Tasks tab here).
    expect(screen.queryByRole('link', { name: 'Tasks' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Message counselor' }));
    expect(screen.getByRole('dialog').textContent).toBe(contact.conversationId);
    expect(createMentorChat).not.toHaveBeenCalled();
  });

  it('shows the actual school appointment and assignments alongside goal progress', () => {
    programs[0].milestones = [{ id: 'one', label: 'Finish the outline', date: null, done: true }];
    sharedTasks = [
      { id: 'mine', task: 'Feedback', deadline: '2099-11-10', status: 'submitted', mentorUserId: 'staff', mentorName: contact.name },
      { id: 'other', task: 'Older task', deadline: '2099-11-10', status: 'approved', mentorUserId: 'different', mentorName: 'Previous contact' },
    ];
    visit();
    expect(screen.getByRole('img', { name: '1 of 1 goals met' })).toBeTruthy();
    expect(screen.getByText('Next meeting')).toBeTruthy();
    expect(screen.getByText('Counselor tasks done').parentElement?.textContent).toContain('0 of 1 assigned');
  });

  it('links school activity directly without showing misleading empty program counts', () => {
    meetings = [];
    const { container } = visit();
    expect(screen.getByRole('link', { name: 'View assigned tasks' }).getAttribute('href')).toBe('/student-hub/tasks?source=assigned');
    expect(container.textContent).not.toMatch(/caught up/i);
    // No Tasks tab: assigned work opens on the shared Tasks page (link above).
    expect(screen.queryByRole('link', { name: 'Tasks' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Lessons' }));
    expect(screen.getByRole('link', { name: 'View counselor sessions' }).getAttribute('href')).toBe('/student-hub/sessions');
    expect(container.textContent).not.toMatch(/no lessons|nothing scheduled/i);
  });

  it('opens the proposed counselor meeting from Lessons', () => {
    meetings = [{ ...meeting, id: 'time options', status: 'proposed', confirmedSlotId: '' }];
    visit('/student-hub/my-programs?program=full_support&tab=lessons');
    expect(screen.getByRole('link', { name: 'Choose a time' }).getAttribute('href')).toBe('/student-hub/sessions?meeting=time%20options');
  });

  it('handles a previous Mentors bookmark and labels only the eligible program in a mixed list', () => {
    programs.push({ ...programs[0], id: 'other', program: 'research', roles: ['research'], mentors: [{ id: 'm1', name: 'Instructor', role: 'research' }] });
    visit('/student-hub/my-programs?program=full_support&tab=mentors');
    expect(screen.getByRole('link', { name: 'Counselor' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('link', { name: 'Programs' }));
    expect(screen.getByRole('article', { name: 'Full Support' }).textContent).toContain(contact.name);
    expect(screen.getByRole('article', { name: 'Research' }).textContent).toContain('Mentors1 of 1');
  });

  it('retains an actual mentor on a school student’s program', () => {
    programs[0].mentors = [{ id: 'm1', name: 'Essay Instructor', role: 'essays' }];
    visit();
    expect(screen.getByText('Essay Instructor')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Message mentor' })).toBeTruthy();
    expect(screen.queryByText(contact.name)).toBeNull();
    expect(screen.queryByText('School assignments')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Lessons' }));
    expect(screen.getByText('No lessons recorded for this program yet.')).toBeTruthy();
    expect(screen.queryByText('School sessions')).toBeNull();
  });

  it('keeps ended enrollments separate from the current counselor', () => {
    programs.push({ ...programs[0], id: 'previous', state: 'revoked', mentors: [{ id: 'm0', name: 'Earlier Instructor', role: 'application' }] });
    visit('/student-hub/my-programs?program=full_support&enrollment=previous');
    expect(screen.getByText('Earlier Instructor')).toBeTruthy();
    expect(screen.queryByText(contact.name)).toBeNull();
  });

  it('keeps the original matching screen for an unpaired account', () => {
    school.currentData = [];
    visit('/student-hub/my-programs?program=full_support&tab=mentors');
    expect(screen.getByText('Your program team')).toBeTruthy();
    expect(screen.queryByText(contact.name)).toBeNull();
  });

  it('avoids flashing unassigned mentors while a school link is loading', () => {
    school = { currentData: [], isLoading: true };
    visit();
    expect(screen.getByText(/Loading your programs/)).toBeTruthy();
    expect(screen.queryByText('Your mentor team')).toBeNull();
  });

  it('uses the school name without offering an old conversation if no meeting identifies the counselor', () => {
    meetings = [];
    visit('/student-hub/my-programs?program=full_support&tab=programs');
    expect(screen.getByRole('article', { name: 'Full Support' }).textContent).toContain(contact.school);
    expect(screen.queryByRole('button', { name: 'Message counselor' })).toBeNull();
  });
});

describe('Full Support navigation', () => {
  it('opens on the program list and a card opens that program with a way back', () => {
    visit('/student-hub?section=others&target=full-support');
    // The list comes first: no program tabs yet.
    expect(screen.queryByRole('navigation', { name: 'Program sections' })).toBeNull();
    const card = screen.getByRole('article', { name: 'Full Support' });
    fireEvent.click(within(card).getByRole('link', { name: 'Open program' }));
    expect(screen.getByRole('navigation', { name: 'Program sections' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Tasks' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /All programs/ }));
    expect(screen.queryByRole('navigation', { name: 'Program sections' })).toBeNull();
  });
});
