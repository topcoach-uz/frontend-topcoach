// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { App, ConfigProvider } from 'antd';
import { orgMeetingsApi as api, type OrgMeeting } from 'src/app/services/orgMeetingsApi';
import { meetingState, proposalTimes, splitMeetings } from 'src/lib/orgMeetings';
import { StudentCounselorMeetings } from 'src/pages/student-hub/applicant/StudentCounselorMeetings';
import { CounselorMeetings, ScheduleSessionButton } from './CounselorMeetings';

vi.mock('src/constants/storage', () => ({ ACCESS_TOKEN: 'access', LANGUAGE: 'language' }));
vi.mock('src/app/services/api/const', () => ({ baseUrl: 'https://school.test/api', apiTagTypes: ['OrgMeetings'] }));
const scope = { orgId: 'school', userId: 'student', studentName: 'Alice' };
const first = '2099-05-02T08:30';
const second = '2099-05-02T09:00';
const iso = (time: string) => new Date(time).toISOString();
const invitation: OrgMeeting = {
  ...scope, id: 'request', counselorUserId: 'advisor', studentUserId: scope.userId,
  organizationName: 'School', counselorName: 'Bob', title: 'Profile review', agenda: null,
  createdAt: '2026-11-20T11:00:00.000Z', status: 'proposed', confirmedSlotId: null,
  durationMin: 30, mode: 'online', location: null, meetingUrl: 'https://meet.google.com/abc-defg-hij',
  slots: [
    { id: 'early', startsAt: iso(first), endsAt: iso(second) },
    { id: 'late', startsAt: iso(second), endsAt: iso('2099-05-02T09:30') },
  ],
};
const createStore = () => configureStore({
  reducer: { [api.reducerPath]: api.reducer },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});
let store: ReturnType<typeof createStore>;
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const requests = vi.fn<(request: Request) => Promise<Response>>();

function mount(component: React.ReactNode) {
  render(
    <Provider store={store}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ConfigProvider theme={{ token: { motion: false } }}><App>{component}</App></ConfigProvider>
      </MemoryRouter>
    </Provider>,
  );
}

beforeEach(() => {
  store = createStore();
  requests.mockReset();
  vi.stubGlobal('localStorage', { getItem: () => null });
  // Node's fetch implementation does not accept JSDOM's AbortSignal.
  vi.stubGlobal('Request', class extends Request {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, { ...init, signal: undefined });
    }
  });
  vi.stubGlobal('fetch', requests);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addListener: vi.fn(), removeListener: vi.fn() }));
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => styles(element));
});

afterEach(() => {
  cleanup();
  store.dispatch(api.util.resetApiState());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('counselor session proposals', () => {
  it('rejects invalid counts, past or overlapping options and normalizes local time to UTC', () => {
    expect(proposalTimes([first], 30).error).toBeTruthy();
    expect(proposalTimes([first, second, first, second], 30).error).toBeTruthy();
    expect(proposalTimes(['2000-01-01T10:00', first], 30).error).toBeTruthy();
    expect(proposalTimes([first, second], 45).error).toBeTruthy();
    expect(proposalTimes([first, first], 30).error).toBeTruthy();
    expect(proposalTimes([second, first], 30).slots).toEqual([iso(first), iso(second)]);
  });

  it('expires old offers and moves finished or cancelled sessions to history', () => {
    const past = { ...invitation, status: 'scheduled', confirmedSlotId: 'early' } as const;
    expect(meetingState(invitation, Date.parse(second))).toBe('expired');
    expect(meetingState(past, Date.parse(first))).toBe('scheduled');
    expect(splitMeetings([past, { ...invitation, status: 'cancelled' }], Date.parse(second)).history).toHaveLength(2);
  });

  it('sends three offline options without leaking a discarded online link', async () => {
    requests.mockResolvedValueOnce(response(invitation));
    mount(<ScheduleSessionButton {...scope} />);
    fireEvent.click(screen.getByRole('button', { name: 'Schedule a session' }));
    const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    set('Session title', ' Profile review ');
    set('Google Meet or Zoom link', invitation.meetingUrl!);
    fireEvent.click(screen.getByText('Offline'));
    set('Meeting location', 'Room 123');
    set('Option 1', first);
    set('Option 2', second);
    fireEvent.click(screen.getByText('Add a third time'));
    set('Option 3', '2099-05-02T11:00');
    fireEvent.click(screen.getByText('Send invitation'));
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
    const sent = requests.mock.calls[0][0];
    expect(sent.url).toBe('https://school.test/api/org/school/students/student/meetings');
    expect(await sent.json()).toEqual({
      title: 'Profile review', mode: 'offline', durationMin: 30, location: 'Room 123',
      slots: [iso(first), iso(second), iso('2099-05-02T11:00')],
    });
  });

  it('rejects unsupported links and sends two valid online options', async () => {
    requests.mockResolvedValueOnce(response(invitation));
    mount(<ScheduleSessionButton {...scope} />);
    fireEvent.click(screen.getByRole('button', { name: 'Schedule a session' }));
    const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    set('Session title', 'Profile review');
    set('Google Meet or Zoom link', 'https://meet.google.com.example.com');
    set('Option 1', first);
    set('Option 2', second);
    fireEvent.click(screen.getByText('Send invitation'));
    await screen.findByText('Enter an HTTPS link to Google Meet or Zoom.');
    expect(requests).not.toHaveBeenCalled();
    set('Google Meet or Zoom link', invitation.meetingUrl!);
    fireEvent.click(screen.getByText('Send invitation'));
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
    expect(await requests.mock.calls[0][0].json()).toEqual({
      title: 'Profile review', mode: 'online', durationMin: 30, meetingUrl: invitation.meetingUrl,
      slots: [iso(first), iso(second)],
    });
  });

  it('lets the invited student confirm exactly one option and shows the refreshed join link', async () => {
    const confirmed = { ...invitation, status: 'scheduled', confirmedSlotId: 'late' };
    requests.mockResolvedValueOnce(response([invitation])).mockResolvedValueOnce(response(confirmed)).mockResolvedValueOnce(response([confirmed]));
    mount(<StudentCounselorMeetings userId="student" />);
    const button = await screen.findByRole('button', { name: 'Confirm time' });
    expect(button.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getAllByRole('radio')[1]);
    fireEvent.click(button);
    expect((await screen.findByRole('link', { name: /Join meeting/ })).getAttribute('href')).toEqual(invitation.meetingUrl);
    expect(requests.mock.calls[0][0].url).toBe('https://school.test/api/org-meetings/me');
    expect(requests.mock.calls[1][0].url).toBe('https://school.test/api/org-meetings/request/confirm');
    expect(await requests.mock.calls[1][0].json()).toEqual({ slotId: 'late' });
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('hides expired options and recovers from a time conflict', async () => {
    const expired = { id: 'stale', startsAt: '2000-01-01T10:00:00Z', endsAt: '2000-01-01T10:30:00Z' };
    const options = { ...invitation, slots: [expired, ...invitation.slots] };
    requests.mockResolvedValueOnce(response([options])).mockResolvedValueOnce(response({}, 409)).mockResolvedValueOnce(response([options]));
    mount(<StudentCounselorMeetings userId="student" />);
    const radios = await screen.findAllByRole('radio');
    expect(radios.map((radio) => radio.getAttribute('value'))).toEqual(['early', 'late']);
    fireEvent.click(radios[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm time' }));
    await screen.findByText(/That option is no longer available/);
    expect(screen.getByRole('button', { name: 'Confirm time' }).hasAttribute('disabled')).toBe(true);
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(3));
  });

  it('allows declining without picking an option and fetches the updated status', async () => {
    const declined = { ...invitation, status: 'declined' };
    requests.mockResolvedValueOnce(response([invitation])).mockResolvedValueOnce(response(declined)).mockResolvedValueOnce(response([declined]));
    mount(<StudentCounselorMeetings userId="student" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    await screen.findByText('Decline this invitation?');
    fireEvent.click(screen.getAllByRole('button', { name: 'Decline' })[1]);
    await screen.findByText('Declined');
    expect(requests.mock.calls[1][0].url).toBe('https://school.test/api/org-meetings/request/decline');
    expect(requests.mock.calls[1][0].body).toBeNull();
  });

  it('requires confirmation before cancelling an invitation and refreshes the list', async () => {
    const cancelled = { ...invitation, status: 'cancelled' };
    requests.mockResolvedValueOnce(response([invitation])).mockResolvedValueOnce(response(cancelled)).mockResolvedValueOnce(response([cancelled]));
    mount(<CounselorMeetings {...scope} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(requests).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByText('Yes, cancel'));
    await screen.findByText('Cancelled');
    expect(requests.mock.calls[1][0].url).toBe('https://school.test/api/org/school/students/student/meetings/request/cancel');
  });
});
