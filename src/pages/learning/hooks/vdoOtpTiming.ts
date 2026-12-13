/** OTP lifetime requested from the backend. VdoCipher only checks it when
 *  playback STARTS, so it must still be valid at the moment of the first play. */
export const OTP_TTL_SECONDS = 300;
/** Refresh while the student has not pressed play, comfortably inside the TTL. */
export const OTP_REFRESH_MS = 240_000;
/** Bound both the initial load and recovery when a mobile connection stalls. */
export const OTP_REQUEST_TIMEOUT_MS = 15_000;
/** Backoff after a failed refresh: 30s, then 60s (repeated). */
export const OTP_RETRY_DELAYS_MS = [30_000, 60_000];

export interface ShouldRefreshInput {
  ageMs: number;
  hasPlayed: boolean;
  hidden: boolean;
  fullscreen?: boolean;
}

/** Pure decision helper: a token is swapped only before playback has started,
 *  while the tab is visible and not fullscreen, once it is old enough. */
export const shouldRefresh = ({
  ageMs,
  hasPlayed,
  hidden,
  fullscreen = false,
}: ShouldRefreshInput): boolean =>
  !hasPlayed && !hidden && !fullscreen && ageMs >= OTP_REFRESH_MS;

export const retryDelayMs = (failures: number): number =>
  OTP_RETRY_DELAYS_MS[Math.min(Math.max(failures - 1, 0), OTP_RETRY_DELAYS_MS.length - 1)];

