// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// src/constants/storage reads localStorage at import time, and Node's own
// experimental global localStorage can shadow jsdom's, so neutralise the module.
vi.mock('src/constants/storage', () => ({ ACCESS_TOKEN: 'TOP_COACH_ACCESS_TOKEN' }));
vi.mock('antd', () => ({ message: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { message } from 'antd';
import { ACCESS_TOKEN } from 'src/constants/storage';
import { useVdoCipherOtp } from './useVdoCipherOtp';
import { OTP_REFRESH_MS, OTP_REQUEST_TIMEOUT_MS } from './vdoOtpTiming';

const okResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as unknown as Response;

let fetchMock: ReturnType<typeof vi.fn>;
let counter = 0;
const nextOtp = () => {
  counter += 1;
  return { otp: `otp-${counter}`, playbackInfo: `pb-${counter}` };
};

const setHidden = (v: boolean) =>
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => v });
const setFullscreen = (el: Element | null) =>
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => el });

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
};

const setup = (initial: { videoId: string | null } = { videoId: 'vid-1' }) => {
  const onUnauthorized = vi.fn();
  const hook = renderHook(
    ({ videoId }: { videoId: string | null }) => useVdoCipherOtp({ videoId, onUnauthorized }),
    { initialProps: initial },
  );
  return { ...hook, onUnauthorized };
};

const memoryStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
};

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  counter = 0;
  localStorage.setItem(ACCESS_TOKEN, 'jwt');
  setHidden(false);
  setFullscreen(null);
  fetchMock = vi.fn(async () => okResponse(nextOtp()));
  vi.stubGlobal('fetch', fetchMock);
  vi.mocked(message.error).mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useVdoCipherOtp', () => {
  it('starts loading on the very first render of each video without leaking a previous token', async () => {
    const renders: ReturnType<typeof useVdoCipherOtp>[] = [];
    const initialProps: { videoId: string | null } = { videoId: 'a' };
    const { result, rerender } = renderHook(({ videoId }) => {
      const value = useVdoCipherOtp({ videoId, onUnauthorized: vi.fn() });
      renders.push(value);
      return value;
    }, { initialProps });
    const pending = { otp: null, playbackInfo: null, loading: true, hasPlayed: false };
    expect(renders[0]).toMatchObject(pending);
    await flush();
    act(() => result.current.markPlayed());
    expect(result.current).toMatchObject({ otp: 'otp-1', hasPlayed: true });
    renders.length = 0;
    rerender({ videoId: 'b' });
    expect(renders[0]).toMatchObject(pending);
    await flush();
    expect(result.current).toMatchObject({ otp: 'otp-2', playbackInfo: 'pb-2', loading: false });
    renders.length = 0;
    rerender({ videoId: null });
    expect(renders[0]).toMatchObject({ ...pending, loading: false });
  });

  it('aborts a stalled initial request and allows immediate retry before the automatic backoff', async () => {
    const late = deferred<Response>();
    fetchMock.mockImplementationOnce(() => late.promise);
    const { result } = setup();
    const signal: AbortSignal = fetchMock.mock.calls[0][1].signal;
    await advance(OTP_REQUEST_TIMEOUT_MS - 1);
    expect(result.current.loading).toBe(true);
    await advance(1);
    expect(signal.aborted).toBe(true);
    expect(result.current).toMatchObject({ otp: null, playbackInfo: null, loading: false });
    expect(message.error).not.toHaveBeenCalled();
    await act(async () => { expect(await result.current.refreshNow()).toBe(true); });
    late.resolve(okResponse({ otp: 'late', playbackInfo: 'late-pb' }));
    await advance(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ otp: 'otp-1', playbackInfo: 'pb-1', loading: false });
  });

  it('settles a hung recovery without removing the current player and permits another attempt', async () => {
    const { result } = setup();
    await flush();
    act(() => result.current.markPlayed());
    fetchMock.mockImplementationOnce(() => deferred<Response>().promise);
    let recovery!: Promise<boolean>;
    act(() => { recovery = result.current.refreshNow(); });
    expect(result.current).toMatchObject({ otp: 'otp-1', loading: true });
    await advance(OTP_REQUEST_TIMEOUT_MS);
    expect(await recovery).toBe(false);
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true);
    expect(result.current).toMatchObject({ otp: 'otp-1', loading: false, hasPlayed: true });
    await act(async () => { expect(await result.current.refreshNow()).toBe(true); });
    expect(result.current.otp).toBe('otp-2');
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([
    null,
    { otp: '', playbackInfo: 'pb' },
    { otp: 'otp', playbackInfo: '   ' },
    { otp: 10, playbackInfo: 'pb' },
    { otp: 'otp' },
  ])('rejects incomplete credentials %j and retries automatically', async (body) => {
    fetchMock.mockImplementationOnce(async () => okResponse(body));
    const { result } = setup();
    await flush();
    expect(result.current).toMatchObject({ otp: null, playbackInfo: null, loading: false });
    expect(message.error).not.toHaveBeenCalled();
    await advance(30_000);
    expect(result.current).toMatchObject({ otp: 'otp-1', playbackInfo: 'pb-1', loading: false });
  });

  it('cancels pending work on a lesson switch and unmount without starting a retry', async () => {
    fetchMock.mockImplementation(() => deferred<Response>().promise);
    const { rerender, unmount } = setup();
    rerender({ videoId: 'vid-2' });
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(false);
    unmount();
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true);
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('1. fetches once initially, then refreshes at 240s and 480s while not played', async () => {
    const { result } = setup();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.otp).toBe('otp-1');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({ videoId: 'vid-1', ttl: 300 });

    await advance(OTP_REFRESH_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.otp).toBe('otp-2');
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.current.otp).toBe('otp-3');
  });

  it('2. stops refreshing after markPlayed', async () => {
    const { result } = setup();
    await flush();
    act(() => result.current.markPlayed());
    expect(result.current.hasPlayed).toBe(true);
    await advance(OTP_REFRESH_MS * 5);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.otp).toBe('otp-1');
  });

  it('3. discards a refresh that resolves after markPlayed', async () => {
    const { result } = setup();
    await flush();
    const d = deferred<Response>();
    fetchMock.mockImplementationOnce(() => d.promise);
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    act(() => result.current.markPlayed());
    await act(async () => { d.resolve(okResponse({ otp: 'late', playbackInfo: 'late-pb' })); });
    await flush();
    expect(result.current.otp).toBe('otp-1');
    expect(result.current.playbackInfo).toBe('pb-1');
  });

  it('4. skips the swap while fullscreen and retries once it ends', async () => {
    const { result } = setup();
    await flush();
    setFullscreen(document.body);
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.current.otp).toBe('otp-1');
    setFullscreen(null);
    await advance(30_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.otp).toBe('otp-2');
  });

  it('retains credentials when fullscreen starts during a refresh and schedules another try', async () => {
    const { result } = setup();
    await flush();
    const request = deferred<Response>();
    fetchMock.mockImplementationOnce(() => request.promise);
    await advance(OTP_REFRESH_MS);
    setFullscreen(document.body);
    request.resolve(okResponse({ otp: 'stale', playbackInfo: 'stale-pb' }));
    await flush();
    expect(result.current.otp).toBe('otp-1');
    setFullscreen(null);
    await advance(30_000);
    expect(result.current.otp).toBe('otp-2');
  });

  it('5. does nothing on the timer while hidden; visibilitychange to visible refreshes a stale token', async () => {
    const { result } = setup();
    await flush();
    setHidden(true);
    await advance(OTP_REFRESH_MS);
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    setHidden(false);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.otp).toBe('otp-2');
  });

  it('5b. visibilitychange with a young token does not refetch', async () => {
    setup();
    await flush();
    await advance(10_000);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('6. online event with a stale token refreshes', async () => {
    const { result } = setup();
    await flush();
    setHidden(true); // timer fires but does nothing, so the token goes stale
    await advance(OTP_REFRESH_MS + 1000);
    setHidden(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => { window.dispatchEvent(new Event('online')); });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.otp).toBe('otp-2');
  });

  it('7. ignores a response for a previous videoId', async () => {
    const dA = deferred<Response>();
    fetchMock.mockImplementationOnce(() => dA.promise);
    const { result, rerender } = setup({ videoId: 'a' });
    await flush();
    expect(result.current.otp).toBeNull();
    rerender({ videoId: 'b' });
    await flush();
    expect(result.current.otp).toBe('otp-1'); // b's own (first generated) token
    await act(async () => { dA.resolve(okResponse({ otp: 'stale-a', playbackInfo: 'stale-pb' })); });
    await flush();
    expect(result.current.otp).toBe('otp-1');
    expect(result.current.playbackInfo).toBe('pb-1');
  });

  it('8. refresh failure keeps the old otp, retries at 30s then 60s, no user error', async () => {
    const { result } = setup();
    await flush();
    fetchMock.mockImplementationOnce(async () => okResponse({ message: 'boom' }, 500));
    fetchMock.mockImplementationOnce(async () => okResponse({ message: 'boom' }, 500));
    await advance(OTP_REFRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current.otp).toBe('otp-1');
    await advance(29_999);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await advance(1); // 30s retry, fails again
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.current.otp).toBe('otp-1');
    await advance(59_999);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await advance(1); // 60s retry succeeds
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result.current.otp).toBe('otp-2');
    expect(message.error).not.toHaveBeenCalled();
  });

  it('9. 401 stops refreshing and calls onUnauthorized', async () => {
    const { result, onUnauthorized } = setup();
    await flush();
    fetchMock.mockImplementationOnce(async () => okResponse({}, 401));
    await advance(OTP_REFRESH_MS);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(result.current.otp).toBe('otp-1');
    await advance(OTP_REFRESH_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('9b. initial 401 calls onUnauthorized and never retries', async () => {
    fetchMock.mockImplementationOnce(async () => okResponse({}, 401));
    const { onUnauthorized } = setup();
    await flush();
    await advance(OTP_REFRESH_MS * 2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('10. null videoId does no fetches and sets no timers', async () => {
    setup({ videoId: null });
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('11. unmount clears timers; nothing fetches afterwards', async () => {
    const { unmount } = setup();
    await flush();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    await advance(OTP_REFRESH_MS * 3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
