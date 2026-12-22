// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { Modal, message } from 'antd';
import { authApi as api } from 'src/app/services/users';
import CounselorTelegramAlerts from './CounselorTelegramAlerts';

vi.mock('src/constants/storage', () => ({ ACCESS_TOKEN: 'access', LANGUAGE: 'language' }));

const makeStore = () => configureStore({
  reducer: { [api.reducerPath]: api.reducer },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});
let store: ReturnType<typeof makeStore>;
const requests = vi.fn<(request: Request) => Promise<Response>>();
const onOpen = vi.fn();

function mount(connected: boolean, showLabels = true) {
  requests.mockImplementation(async (request) => {
    const path = new URL(request.url).pathname;
    if (path === '/api/users/telegram-status') {
      return Response.json({ status: connected ? 'connected' : null, phoneNumber: 'PRIVATE-PHONE' });
    }
    if (path === '/api/telegram/verify-code') {
      if ((await request.clone().json()).code === 'EXPIRE') {
        return Response.json({ message: 'This code expired.' }, { status: 400 });
      }
      connected = true;
    } else if (path === '/api/telegram/unlink') connected = false;
    else throw new Error(`Unexpected request to ${path}`);
    return Response.json({ success: true });
  });
  render(
    <Provider store={store}>
      <CounselorTelegramAlerts showLabels={showLabels} onOpen={onOpen} />
    </Provider>,
  );
}

beforeEach(() => {
  store = makeStore();
  vi.clearAllMocks();
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.stubGlobal('fetch', requests);
  // Node's Request cannot consume JSDOM's AbortSignal.
  vi.stubGlobal('Request', class extends Request {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, { ...init, signal: undefined });
    }
  });
  const styles = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => styles(element));
});

afterEach(() => {
  cleanup();
  Modal.destroyAll();
  message.destroy();
  store.dispatch(api.util.resetApiState());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Counselor Telegram alerts', () => {
  it('connects the current account with the bot code and refreshes the sidebar', async () => {
    mount(false);
    fireEvent.click(await screen.findByRole('button', { name: /Telegram alerts, Connect your account/ }));
    expect(onOpen).toHaveBeenCalledOnce();
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('link').getAttribute('href')).toBe('https://t.me/topcoach_official_bot');
    expect(dialog.getByText(/private alerts for new student messages/)).toBeTruthy();
    const verify = dialog.getByRole('button', { name: 'Verify and connect' });
    expect(verify.hasAttribute('disabled')).toBe(true);
    fireEvent.change(dialog.getByLabelText('Telegram connection code'), { target: { value: 'ab12cd' } });
    fireEvent.click(verify);
    await screen.findByRole('button', { name: 'Telegram alerts, Connected' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const posts = requests.mock.calls.map(([req]) => req).filter((req) => req.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0].url).toMatch(/\/telegram\/verify-code$/);
    expect(await posts[0].json()).toEqual({ code: 'AB12CD' });
  });

  it('keeps the dialog open for another attempt if the code expired', async () => {
    mount(false);
    fireEvent.click(await screen.findByRole('button', { name: /Telegram alerts, Connect your account/ }));
    fireEvent.change(await screen.findByLabelText('Telegram connection code'), { target: { value: 'EXPIRE' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify and connect' }));
    expect((await screen.findByRole('alert')).textContent).toContain('This code expired.');
    expect(screen.queryByText('Connected')).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Verify and connect' }).hasAttribute('disabled')).toBe(false));
  });

  it('supports a collapsed sidebar and waits for confirmation before unlinking', async () => {
    mount(true, false);
    fireEvent.click(await screen.findByRole('button', { name: 'Telegram alerts, Connected' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));
    const confirm = await screen.findByText('Disconnect Telegram?');
    expect(document.body.textContent).not.toContain('PRIVATE-PHONE');
    expect(requests.mock.calls.every(([req]) => req.method === 'GET')).toBe(true);
    fireEvent.click(within(confirm.closest<HTMLElement>('[role="dialog"]')!).getByRole('button', { name: 'Disconnect' }));
    await screen.findByRole('button', { name: 'Telegram alerts, Connect your account' });
    expect(requests.mock.calls.some(([req]) => req.method === 'POST' && req.url.endsWith('/telegram/unlink'))).toBe(true);
  });
});
