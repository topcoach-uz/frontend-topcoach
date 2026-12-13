// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OTP_REFRESH_MS } from 'src/pages/learning/hooks/vdoOtpTiming';
import MaterialsColumn from './MaterialsColumn';

const markVideo = vi.hoisted(() => vi.fn(() => ({ unwrap: async () => {} })));
vi.mock('src/app/services/research-prep', () => ({
  useMarkVideoCompleteMutation: () => [markVideo, { isLoading: false }],
  researchPrepErrorMessage: vi.fn(),
}));
vi.mock('src/constants/storage', () => ({ ACCESS_TOKEN: 'token' }));
vi.mock('antd', () => ({ message: { error: vi.fn(), success: vi.fn() } }));

const lessons = ['Starting a study', 'Choosing sources'].map((title, i) => ({
  id: 'lesson-' + i, title, vdocipherVideoId: 'media-' + i, durationSeconds: 120, attachments: [],
}));
const mount = (props: Partial<ComponentProps<typeof MaterialsColumn>> = {}) => render(
  <MemoryRouter initialEntries={['/student-hub?section=research-program&week=1']}>
    <MaterialsColumn weekId="week-a" weekNumber={1} weekLocked={false} lessons={lessons} videoStates={{}} {...props} />
    <textarea aria-label="Research notes" />
  </MemoryRouter>,
);
const frame = () => document.querySelector('iframe');
const advance = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const videos: HTMLVideoElement[] = [];
let serial = 0;
const request = vi.fn<typeof fetch>(async () =>
  Response.json({ otp: 'token-' + ++serial, playbackInfo: 'fixture' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'performance', 'setTimeout', 'clearTimeout'] });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.stubGlobal('localStorage', { getItem: () => 'signed-in' });
  vi.stubGlobal('fetch', request);
  window.VdoPlayer = {
    getInstance: () => {
      const video = document.createElement('video');
      videos.push(video);
      return { video, api: {} };
    },
  };
});

afterEach(() => {
  cleanup();
  delete window.VdoPlayer;
  videos.length = 0;
  serial = 0;
  markVideo.mockClear();
  request.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Research Prep lesson playback', () => {
  it('does not request a locked or missing video or offer a fake play action', async () => {
    const locked = mount({ weekLocked: true });
    await advance();
    expect(frame()).toBeNull();
    expect(screen.queryByRole('button', { name: /mark as watched/i })).toBeNull();
    locked.unmount();
    mount({ lessons: [{ ...lessons[0], vdocipherVideoId: undefined }] });
    await advance();
    expect(frame()).toBeNull();
    expect(within(screen.getByRole('status')).queryByRole('button')).toBeNull();
    expect(request).not.toHaveBeenCalled();
    expect(markVideo).not.toHaveBeenCalled();
    // Non-video materials still need an explicit way to unlock the quiz.
    fireEvent.click(screen.getByRole('button', { name: /mark as watched/i }));
    await advance();
    expect(markVideo).toHaveBeenCalledWith({ weekId: 'week-a', videoId: 'lesson-0' });
  });

  it('switches lessons without attachments, drops stale credentials and retries only the selected lesson', async () => {
    mount();
    await advance();
    expect(frame()?.title).toBe(lessons[0].title);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    request.mockResolvedValueOnce(Response.json({}, { status: 503 }));
    fireEvent.click(screen.getByRole('button', { name: /choosing sources/i }));
    expect(frame()).toBeNull();
    await advance();
    expect(frame()).toBeNull();
    expect(screen.queryByRole('button', { name: /mark.*watched/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await advance();
    expect(request.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).videoId))
      .toEqual(['media-0', 'media-1', 'media-1']);
    expect(frame()?.title).toBe(lessons[1].title);
    fireEvent.play(videos[1]);
    fireEvent.ended(videos[1]);
    expect(markVideo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /mark as watched/i }));
    await advance();
    expect(markVideo).toHaveBeenCalledTimes(1);
    expect(markVideo).toHaveBeenCalledWith({ weekId: 'week-a', videoId: 'lesson-1' });
  });

  it('refreshes idle access but preserves playback and research editing after a missed play event', async () => {
    mount();
    await advance();
    await advance(OTP_REFRESH_MS);
    expect(request).toHaveBeenCalledTimes(2);
    const active = frame();
    videos[1].currentTime = 42;
    fireEvent.timeUpdate(videos[1]);
    await advance(2 * OTP_REFRESH_MS);
    expect(request).toHaveBeenCalledTimes(2);
    expect(frame()).toBe(active);
    const notes = screen.getByRole('textbox');
    expect(fireEvent.contextMenu(notes)).toBe(true);
    expect(fireEvent.keyDown(notes, { key: 'c', ctrlKey: true })).toBe(true);
  });

  it('reconnects a failed player at 42 seconds without marking the lesson complete', async () => {
    mount();
    await advance();
    videos[0].currentTime = 42;
    fireEvent.timeUpdate(videos[0]);
    fireEvent.error(videos[0]);
    await advance();
    expect(request).toHaveBeenCalledTimes(2);
    fireEvent.loadedMetadata(videos[1]);
    expect(videos[1].currentTime).toBe(42);
    expect(markVideo).not.toHaveBeenCalled();
  });

  it('keeps an untracked iframe intact until the student chooses to reload it', async () => {
    window.VdoPlayer = { getInstance: () => { throw new Error('Player tracking unavailable'); } };
    mount();
    await advance();
    const active = frame();
    expect(active).toBeTruthy();
    await advance(2 * OTP_REFRESH_MS);
    expect(frame()).toBe(active);
    expect(request).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /reload video/i }));
    await advance();
    expect(request).toHaveBeenCalledTimes(2);
    expect(frame()).not.toBe(active);
  });

  it('hands off the selected lesson from a blocked in-app browser without copying video credentials', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { userAgent: 'Telegram Android', clipboard: { writeText } });
    mount({ initialLessonId: 'lesson-1' });
    await advance();
    fireEvent.error(videos[0]);
    fireEvent.click(screen.getByRole('button', { name: /copy link/i }));
    await advance();
    expect(writeText).toHaveBeenCalledWith(
      window.location.origin + '/student-hub?section=research-program&week=1&lesson=lesson-1',
    );
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('offers sign-in with a return to the selected lesson and stops retrying on 401', async () => {
    request.mockResolvedValueOnce(Response.json({}, { status: 401 }));
    mount({ initialLessonId: 'lesson-1' });
    await advance();
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: /sign in/i });
    const destination = new URL(link.href);
    expect(destination.pathname).toBe('/auth/signin');
    expect(destination.searchParams.get('redirect')).toContain('lesson=lesson-1');
    await advance(2 * OTP_REFRESH_MS);
    expect(request).toHaveBeenCalledTimes(1);
    expect(frame()).toBeNull();
  });
});
