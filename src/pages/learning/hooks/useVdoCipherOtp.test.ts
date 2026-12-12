import { describe, expect, it } from 'vitest';
import { OTP_REFRESH_MS, retryDelayMs, shouldRefresh } from './vdoOtpTiming';

describe('shouldRefresh', () => {
  const base = { ageMs: OTP_REFRESH_MS, hasPlayed: false, hidden: false };
  it('refreshes an old, unplayed token in a visible tab', () => {
    expect(shouldRefresh(base)).toBe(true);
  });
  it('does not refresh a young token', () => {
    expect(shouldRefresh({ ...base, ageMs: OTP_REFRESH_MS - 1 })).toBe(false);
  });
  it('never swaps once playback started', () => {
    expect(shouldRefresh({ ...base, hasPlayed: true })).toBe(false);
  });
  it('does nothing in a hidden tab or fullscreen', () => {
    expect(shouldRefresh({ ...base, hidden: true })).toBe(false);
    expect(shouldRefresh({ ...base, fullscreen: true })).toBe(false);
  });
});

describe('retryDelayMs', () => {
  it('backs off 30s then 60s and stays at 60s', () => {
    expect(retryDelayMs(1)).toBe(30_000);
    expect(retryDelayMs(2)).toBe(60_000);
    expect(retryDelayMs(7)).toBe(60_000);
  });
});
