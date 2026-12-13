// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PersonalStatementWorkshopCard from './PersonalStatementWorkshopCard';
import PersonalStatementWorkshopGridCard from './PersonalStatementWorkshopGridCard';
import RecordedWorkshopGridCards from './RecordedWorkshopGridCards';
import { recordedWorkshops } from './recordedWorkshops';

vi.mock('./workshopReplay', () => ({ workshopHasVideo: false, WORKSHOP_EMBED_URL: '', WORKSHOP_WATCH_URL: '' }));
vi.mock('src/hooks/useColors', () => ({ default: () => ({}) }));
vi.mock('src/components/common', () => ({
  CustomText: ({ children }: PropsWithChildren) => <span>{children}</span>,
}));

const open = (index = 0) => {
  const { title } = recordedWorkshops[index];
  fireEvent.click(screen.getByRole('button', { name: 'Watch ' + title }));
  return screen.getByLabelText<HTMLVideoElement>(title + ' recording');
};

beforeEach(() => {
  // Ant Design checks a scrollbar pseudo-element that jsdom doesn't implement.
  const computedStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation(element => computedStyle(element));
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('workshop replay cards', () => {
  it('links to workshop details without advertising playback when a recording is missing', () => {
    render(
      <MemoryRouter>
        <PersonalStatementWorkshopGridCard />
        <PersonalStatementWorkshopCard />
      </MemoryRouter>,
    );
    const details = screen.getByRole('link', { name: /personal statement/i });
    expect(details.getAttribute('href')).toBe('/events/personal-statement-workshop');
    expect(screen.getAllByText('Recording unavailable')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /play|watch/i })).toBeNull();
    expect(document.querySelector('iframe,video')).toBeNull();
  });

  it('mounts only the chosen recording and retains the inline player on rotation', () => {
    render(<RecordedWorkshopGridCards />);
    expect(document.querySelector('video')).toBeNull();
    const video = open();
    expect(video.src).toBe(recordedWorkshops[0].video);
    expect(video.controls && video.playsInline).toBe(true);
    expect(video.preload).toBe('metadata');
    video.currentTime = 42;
    fireEvent.timeUpdate(video);
    fireEvent(window, new Event('orientationchange'));
    fireEvent(window, new Event('resize'));
    expect(document.querySelector('video')).toBe(video);
    expect(video.currentTime).toBe(42);
    expect(video.load).not.toHaveBeenCalled();
  });

  it('offers the same file on error and retries from the last position exactly once', () => {
    render(<RecordedWorkshopGridCards />);
    const video = open();
    video.currentTime = 42;
    fireEvent.timeUpdate(video);
    fireEvent.error(video);
    fireEvent.pause(video);
    const fallback = screen.getByRole('alert').querySelector('a');
    expect(fallback?.href).toBe(recordedWorkshops[0].video);
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(video.load).toHaveBeenCalledTimes(1);
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();

    video.currentTime = 0;
    Object.defineProperty(video, 'duration', { value: 120 });
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(42);
    video.currentTime = 60;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(60);
  });

  it('waits out short buffering and offers help on a long stall without reloading the video', () => {
    render(<RecordedWorkshopGridCards />);
    const video = open();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.waiting(video);
    act(() => { vi.advanceTimersByTime(6000); });
    fireEvent.playing(video);
    act(() => { vi.advanceTimersByTime(7000); });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.waiting(video);
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.getByRole('alert').textContent).toMatch(/buffering/i);
    fireEvent.playing(video);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.waiting(video);
    fireEvent.pause(video);
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(video.load).not.toHaveBeenCalled();
  });

  it('leaves playback controls accessible when a phone requires a second tap', async () => {
    render(<RecordedWorkshopGridCards />);
    const video = open();
    vi.mocked(video.play).mockRejectedValueOnce(new DOMException('Tap again', 'NotAllowedError'));
    fireEvent.error(video);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /retry/i })); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.querySelector('video')).toBe(video);
    expect(video.controls).toBe(true);
  });

  it('never transfers a playback failure or resume position to another workshop', () => {
    render(<RecordedWorkshopGridCards />);
    const first = open();
    first.currentTime = 42;
    fireEvent.timeUpdate(first);
    fireEvent.error(first);
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    const next = open(1);
    expect(next.src).toBe(recordedWorkshops[1].video);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.loadedMetadata(next);
    expect(next.currentTime).toBe(0);
  });
});
