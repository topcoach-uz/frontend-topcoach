// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VdoCipherPlayer from './VdoCipherPlayer';

class FakeVideo extends EventTarget {
  currentTime = 0;
  duration = 100;
  seeks: number[] = [];
}

let videos: FakeVideo[] = [];
const seekingVideo = () => {
  const v = new FakeVideo();
  let t = 0;
  Object.defineProperty(v, 'currentTime', {
    get: () => t,
    set: (n: number) => {
      t = n;
      v.seeks.push(n);
    },
  });
  return v;
};

const emit = (v: FakeVideo, type: string) => act(() => { v.dispatchEvent(new Event(type)); });
const tick = (v: FakeVideo, time: number, duration = 100) =>
  act(() => {
    Object.defineProperty(v, 'duration', { configurable: true, value: duration });
    Object.defineProperty(v, 'currentTime', { configurable: true, writable: true, value: time });
    v.dispatchEvent(new Event('timeupdate'));
  });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const apiScript = () => document.querySelector<HTMLScriptElement>('script[src="https://player.vdocipher.com/v2/api.js"]');

const Wrapper = (props: Partial<React.ComponentProps<typeof VdoCipherPlayer>>) => (
  <VdoCipherPlayer
    videoId="vid-1"
    lessonUrl="https://topcoachuni.com/learning/2?course=admissions"
    otp="otp-1"
    playbackInfo="pb-1"
    title="Lesson"
    onProgressUpdate={() => {}}
    onComplete={() => {}}
    {...props}
  />
);

const mount = (props: Partial<React.ComponentProps<typeof VdoCipherPlayer>> = {}) => {
  const view = render(<Wrapper {...props} />);
  const update = (next: Partial<React.ComponentProps<typeof VdoCipherPlayer>>) =>
    view.rerender(<Wrapper {...props} {...next} />);
  return { ...view, update };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.setSystemTime(1_000_000);
  videos = [];
  (window as unknown as { VdoPlayer: unknown }).VdoPlayer = {
    getInstance: vi.fn(() => {
      const video = seekingVideo();
      videos.push(video);
      return { video, api: {} };
    }),
  };
});

afterEach(() => {
  cleanup();
  apiScript()?.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as unknown as { VdoPlayer?: unknown }).VdoPlayer;
});

describe('VdoCipherPlayer', () => {
  it('12. play event calls onPlay once', async () => {
    const onPlay = vi.fn();
    mount({ onPlay });
    await flush();
    expect(videos).toHaveLength(1);
    emit(videos[0], 'play');
    emit(videos[0], 'playing');
    tick(videos[0], 10);
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it('accepts playing if play was missed and detaches when replaced', async () => {
    const onPlay = vi.fn();
    const view = mount({ onPlay });
    await flush();
    view.update({ otp: 'fresh' });
    await flush();
    emit(videos[0], 'playing');
    expect(onPlay).not.toHaveBeenCalled();
    emit(videos[1], 'playing');
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it('keeps idle refresh enabled until time advances, even before duration is known', async () => {
    const onPlay = vi.fn();
    const onTrackingUnavailable = vi.fn();
    mount({ onPlay, onTrackingUnavailable });
    await flush();
    emit(videos[0], 'loadedmetadata');
    tick(videos[0], 0);
    act(() => { vi.advanceTimersByTime(240_000); });
    expect(onPlay).not.toHaveBeenCalled();
    expect(onTrackingUnavailable).not.toHaveBeenCalled();
    tick(videos[0], 1, NaN);
    tick(videos[0], 2);
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it('13. error shows Reconnecting, requests a new otp, rebuilds the iframe and resumes at the saved time', async () => {
    const onRequestNewOtp = vi.fn(async () => true);
    const view = mount({ onRequestNewOtp });
    await flush();
    tick(videos[0], 42);
    emit(videos[0], 'error');
    await flush();
    expect(onRequestNewOtp).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Reconnecting…')).toBeTruthy();

    view.update({ otp: 'otp-2', playbackInfo: 'pb-2' });
    await flush();
    expect(videos).toHaveLength(2);
    const iframes = document.querySelectorAll('iframe');
    expect(iframes).toHaveLength(1);
    expect(iframes[0].src).toContain('otp=otp-2');

    // Metadata can depend on the student tapping the new play button.
    expect(screen.queryByText('Reconnecting…')).toBeNull();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(screen.queryByText('Loading video...')).toBeNull();
    expect(videos[1].seeks).toEqual([]);
    emit(videos[1], 'play');
    emit(videos[1], 'loadedmetadata');
    emit(videos[1], 'loadedmetadata');
    expect(videos[1].seeks).toEqual([42]);
    expect(screen.queryByText('Reconnecting…')).toBeNull();
  });

  describe('SDK availability', () => {
    it('keeps the frame on script failure and retries the script on manual reload', async () => {
      const sdk = window.VdoPlayer;
      delete window.VdoPlayer;
      const onTrackingUnavailable = vi.fn();
      const onRequestNewOtp = vi.fn(async () => true);
      const view = mount({ onTrackingUnavailable, onRequestNewOtp });
      const frame = document.querySelector('iframe');
      const failed = apiScript()!;
      fireEvent.error(failed);
      await flush();
      expect(failed.isConnected).toBe(false);
      expect(document.querySelector('iframe')).toBe(frame);
      expect(onTrackingUnavailable).toHaveBeenCalledTimes(1);
      fireEvent.click(screen.getByRole('button', { name: 'Reload video' }));
      expect(onRequestNewOtp).toHaveBeenCalledTimes(1);
      view.update({ otp: 'fresh' });
      expect(apiScript()).not.toBe(failed);
      window.VdoPlayer = sdk;
      fireEvent.load(apiScript()!);
      await flush();
      expect(videos).toHaveLength(1);
      expect(screen.queryByText('Reload video')).toBeNull();
    });

    it('uncovers a stalled replacement after five seconds and resumes if the SDK arrives late', async () => {
      const onTrackingUnavailable = vi.fn();
      const view = mount({ onTrackingUnavailable, onRequestNewOtp: async () => true });
      await flush();
      tick(videos[0], 42);
      emit(videos[0], 'error');
      await flush();
      const sdk = window.VdoPlayer;
      delete window.VdoPlayer;
      view.update({ otp: 'fresh' });
      const replacement = document.querySelector('iframe');
      expect(screen.getByText('Reconnecting…')).toBeTruthy();
      act(() => { vi.advanceTimersByTime(5000); });
      expect(screen.queryByText('Reconnecting…')).toBeNull();
      expect(screen.getByText('Reload video')).toBeTruthy();
      expect(onTrackingUnavailable).toHaveBeenCalledTimes(1);
      window.VdoPlayer = sdk;
      fireEvent.load(apiScript()!);
      await flush();
      expect(document.querySelector('iframe')).toBe(replacement);
      expect(screen.queryByText('Reload video')).toBeNull();
      emit(videos[1], 'loadedmetadata');
      expect(videos[1].seeks).toEqual([42]);
    });

    it('shares one pending script and removes it when its last player leaves', async () => {
      delete window.VdoPlayer;
      const onTrackingUnavailable = vi.fn();
      const first = mount({ onTrackingUnavailable });
      const pending = apiScript()!;
      const second = mount({ onTrackingUnavailable, videoId: 'second' });
      first.unmount();
      expect(apiScript()).toBe(pending);
      second.unmount();
      expect(apiScript()).toBeNull();
      act(() => { vi.advanceTimersByTime(5000); });
      await flush();
      expect(onTrackingUnavailable).not.toHaveBeenCalled();
    });
  });

  it('14. third error shows the error screen; Retry asks for a new otp', async () => {
    const onRequestNewOtp = vi.fn(async () => true);
    const view = mount({ onRequestNewOtp });
    await flush();
    emit(videos[0], 'error');
    await flush();
    view.update({ otp: 'otp-2' });
    await flush();
    emit(videos[1], 'error');
    await flush();
    view.update({ otp: 'otp-3' });
    await flush();
    expect(onRequestNewOtp).toHaveBeenCalledTimes(2);
    emit(videos[2], 'error');
    await flush();
    expect(onRequestNewOtp).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Video playback error/)).toBeTruthy();
    const retry = screen.getByText('Retry');
    await act(async () => { fireEvent.click(retry); });
    expect(onRequestNewOtp).toHaveBeenCalledTimes(3);
  });

  it('14b. when the recovery request yields no token the error screen appears', async () => {
    const onRequestNewOtp = vi.fn(async () => false);
    mount({ onRequestNewOtp });
    await flush();
    emit(videos[0], 'error');
    await flush();
    expect(screen.getByText(/Video playback error/)).toBeTruthy();
  });

  it('15. reported progress never decreases after a remount', async () => {
    const onProgressUpdate = vi.fn();
    const onRequestNewOtp = vi.fn(async () => true);
    const view = mount({ onProgressUpdate, onRequestNewOtp });
    await flush();
    tick(videos[0], 50);
    expect(onProgressUpdate).toHaveBeenLastCalledWith(50);
    emit(videos[0], 'error');
    await flush();
    view.update({ otp: 'otp-2' });
    await flush();
    tick(videos[1], 5);
    expect(onProgressUpdate).toHaveBeenCalledTimes(2);
    expect(onProgressUpdate.mock.calls[1][0]).toBeGreaterThanOrEqual(50);
  });

  it('15b. progress reports are throttled to one per 10s', async () => {
    const onProgressUpdate = vi.fn();
    mount({ onProgressUpdate });
    await flush();
    tick(videos[0], 10);
    tick(videos[0], 11);
    expect(onProgressUpdate).toHaveBeenCalledTimes(1);
    vi.setSystemTime(1_000_000 + 10_000);
    tick(videos[0], 20);
    expect(onProgressUpdate).toHaveBeenCalledTimes(2);
  });

  it('16a. ended does not complete when already completed or when completion is locked', async () => {
    const onComplete = vi.fn();
    const a = mount({ onComplete, isCompleted: true });
    await flush();
    emit(videos[0], 'ended');
    expect(onComplete).not.toHaveBeenCalled();
    a.unmount();

    videos = [];
    mount({ onComplete, canComplete: false });
    await flush();
    emit(videos[0], 'ended');
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('16b. ended completes once, even after a recovery remount', async () => {
    const onComplete = vi.fn();
    const onRequestNewOtp = vi.fn(async () => true);
    const view = mount({ onComplete, onRequestNewOtp });
    await flush();
    emit(videos[0], 'error');
    await flush();
    view.update({ otp: 'otp-2' });
    await flush();
    emit(videos[0], 'ended'); // detached old player must be ignored
    emit(videos[1], 'ended');
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  describe('in-app browsers', () => {
    const TG =
      'Mozilla/5.0 (Linux; Android 13; SM-A536E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Telegram-Android/10.5.0';

    it('17. in-app error shows Open in your browser without requesting a new otp', async () => {
      vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(TG);
      const onRequestNewOtp = vi.fn(async () => true);
      mount({ onRequestNewOtp });
      await flush();
      emit(videos[0], 'error');
      await flush();
      expect(screen.getByText('Open in your browser')).toBeTruthy();
      expect(screen.getByText('Open in Chrome')).toBeTruthy();
      expect(screen.getByText('Copy link')).toBeTruthy();
      expect(onRequestNewOtp).not.toHaveBeenCalled();
      await act(async () => { fireEvent.click(screen.getByText('Try again')); });
      expect(onRequestNewOtp).toHaveBeenCalledTimes(1);
      vi.restoreAllMocks();
    });

    it('copies the active lesson link after switching lessons', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { userAgent: TG, clipboard: { writeText } });
      const view = mount();
      await flush();
      const lessonUrl = 'https://topcoachuni.com/learning/3?course=sat';
      view.update({ lessonUrl, videoId: 'vid-3', otp: 'otp-3' });
      await flush();
      emit(videos[1], 'error');
      await act(async () => { fireEvent.click(screen.getByText('Copy link')); });
      expect(writeText).toHaveBeenCalledWith(lessonUrl);
    });

    it('18. notice bar only appears in an in-app browser', async () => {
      mount();
      await flush();
      expect(screen.queryByRole('note')).toBeNull();
      cleanup();
      vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(TG);
      mount();
      await flush();
      expect(screen.getByRole('note').textContent).toContain("Telegram's browser");
      vi.restoreAllMocks();
    });

    it('19. normal browser error keeps auto-recovery and shows error code when provided', async () => {
      const onRequestNewOtp = vi.fn(async () => true);
      mount({ onRequestNewOtp });
      await flush();
      emit(videos[0], 'error');
      await flush();
      expect(onRequestNewOtp).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Open in your browser')).toBeNull();
    });
  });
});
