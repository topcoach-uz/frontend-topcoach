import { useCallback, useEffect, useRef, useState } from 'react';
import { ACCESS_TOKEN } from 'src/constants/storage';
import { baseUrl } from 'src/app/services/api/const';
import { OTP_TTL_SECONDS, OTP_REFRESH_MS, OTP_REQUEST_TIMEOUT_MS, OTP_RETRY_DELAYS_MS, shouldRefresh, retryDelayMs } from './vdoOtpTiming';

export { OTP_TTL_SECONDS, OTP_REFRESH_MS, OTP_RETRY_DELAYS_MS, shouldRefresh, retryDelayMs } from './vdoOtpTiming';

const buildDomains = (): string[] => {
  let domain = window.location.hostname;
  if (domain.startsWith('www.')) {
    domain = domain.substring(4);
  }
  if (domain === 'localhost' || domain === '127.0.0.1') {
    return ['localhost', '127.0.0.1'];
  }
  const domains = [domain];
  const port = window.location.port;
  if (port && port !== '80' && port !== '443') {
    domains.push(`${domain}:${port}`);
  }
  return domains;
};

class UnauthorizedError extends Error {}

interface Options {
  /** Only lessons with useVdoCipher && a video id are active. */
  videoId: string | null | undefined;
  onUnauthorized: () => void;
}

interface VideoState {
  videoId: Options['videoId'];
  otp: string | null;
  playbackInfo: string | null;
  loading: boolean;
  hasPlayed: boolean;
}

const initialVideoState = (videoId: Options['videoId']): VideoState => ({
  videoId,
  otp: null,
  playbackInfo: null,
  loading: !!videoId,
  hasPlayed: false,
});

export const useVdoCipherOtp = ({ videoId, onUnauthorized }: Options) => {
  const [state, setState] = useState(() => initialVideoState(videoId));

  const videoIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const fetchedAtRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);
  const stoppedRef = useRef(false);
  const failuresRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<{ controller: AbortController; result: Promise<boolean> } | null>(null);
  const hasOtpRef = useRef(false);
  const onUnauthorizedRef = useRef(onUnauthorized);
  onUnauthorizedRef.current = onUnauthorized;

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const requestOtp = useCallback(async (id: string, signal: AbortSignal) => {
    const token = localStorage.getItem(ACCESS_TOKEN);
    if (!token) {
      throw new UnauthorizedError('No authentication token found');
    }
    const response = await fetch(`${baseUrl}/vdocipher/generate-otp`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        videoId: id,
        ttl: OTP_TTL_SECONDS,
        domain: buildDomains(), // Pass array of allowed domains
      }),
    });
    if (response.status === 401) {
      throw new UnauthorizedError('Unauthorized');
    }
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: 'Unknown error' }));
      throw new Error(
        `Failed to generate OTP: ${response.status} - ${errorData.message || 'Unknown error'}`,
      );
    }
    const data: { otp?: unknown; playbackInfo?: unknown } | null = await response.json();
    if (
      typeof data?.otp !== 'string' || !data.otp.trim() ||
      typeof data?.playbackInfo !== 'string' || !data.playbackInfo.trim()
    ) {
      throw new Error('Missing VdoCipher playback credentials');
    }
    return { otp: data.otp, playbackInfo: data.playbackInfo };
  }, []);

  const scheduleRef = useRef<(delay: number) => void>(() => {});

  /** Returns true only when a fresh token was applied. */
  const doFetch = useCallback(
    (id: string, mode: 'initial' | 'background' | 'forced'): Promise<boolean> => {
      if (inFlightRef.current) {
        return inFlightRef.current.result;
      }
      const reqId = ++requestIdRef.current;
      if (mode !== 'background') {
        setState((prev) => prev.loading ? prev : { ...prev, loading: true });
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), OTP_REQUEST_TIMEOUT_MS);
      // Release the UI even if a fetch wrapper fails to settle on abort.
      const aborted = new Promise<never>((_, reject) => {
        controller.signal.onabort = () => reject(new Error('Video access request aborted'));
      });
      const run = (async () => {
        try {
          const data = await Promise.race([requestOtp(id, controller.signal), aborted]);
          // Stale-response guard: a newer request or another lesson won.
          if (reqId !== requestIdRef.current || videoIdRef.current !== id) {
            return false;
          }
          if (mode === 'background') {
            // The student may have started playing (or gone fullscreen) while
            // the request was in flight; swapping now would rebuild the iframe.
            if (hasPlayedRef.current || document.hidden) return false;
            if (document.fullscreenElement) {
              scheduleRef.current(OTP_RETRY_DELAYS_MS[0]);
              return false;
            }
          }
          setState((prev) => ({ ...prev, ...data, videoId: id }));
          hasOtpRef.current = true;
          fetchedAtRef.current = performance.now();
          failuresRef.current = 0;
          if (!hasPlayedRef.current) {
            scheduleRef.current(OTP_REFRESH_MS);
          }
          return true;
        } catch (error) {
          if (reqId !== requestIdRef.current || videoIdRef.current !== id) {
            return false;
          }
          if (error instanceof UnauthorizedError) {
            stoppedRef.current = true;
            clearTimer();
            onUnauthorizedRef.current();
            return false;
          }
          failuresRef.current += 1;
          console.error('Failed to generate VdoCipher OTP:', error);
          // The lesson page shows inline retry when the first load fails.
          if (!hasPlayedRef.current || !hasOtpRef.current) {
            scheduleRef.current(retryDelayMs(failuresRef.current));
          }
          return false;
        } finally {
          clearTimeout(timeout);
          controller.signal.onabort = null;
          if (reqId === requestIdRef.current) {
            inFlightRef.current = null;
            if (mode !== 'background') {
              setState((prev) => ({ ...prev, loading: false }));
            }
          }
        }
      })();
      inFlightRef.current = { controller, result: run };
      return run;
    },
    [requestOtp],
  );

  // Lesson lifecycle: fetch once, then keep the token fresh until first play.
  useEffect(() => {
    videoIdRef.current = videoId ?? null;
    requestIdRef.current += 1; // invalidate anything in flight for the old lesson
    inFlightRef.current = null;
    fetchedAtRef.current = null;
    hasPlayedRef.current = false;
    stoppedRef.current = false;
    failuresRef.current = 0;
    hasOtpRef.current = false;
    setState(initialVideoState(videoId));
    clearTimer();

    if (!videoId) {
      return undefined;
    }
    const id = videoId;

    const ageMs = () =>
      fetchedAtRef.current === null ? Infinity : performance.now() - fetchedAtRef.current;

    scheduleRef.current = (delay: number) => {
      clearTimer();
      if (stoppedRef.current) return;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (stoppedRef.current || (hasPlayedRef.current && hasOtpRef.current)) return;
        // No timer work in a background tab: visibilitychange picks it up.
        if (document.hidden) return;
        if (document.fullscreenElement && hasOtpRef.current) {
          scheduleRef.current(OTP_RETRY_DELAYS_MS[0]);
          return;
        }
        void doFetch(id, hasOtpRef.current ? 'background' : 'initial');
      }, delay);
    };

    const catchUp = () => {
      if (stoppedRef.current) return;
      if (!hasOtpRef.current) {
        // First fetch failed earlier (offline, hidden tab…): try again now.
        if (!inFlightRef.current && !document.hidden) void doFetch(id, 'initial');
        return;
      }
      if (
        shouldRefresh({
          ageMs: ageMs(),
          hasPlayed: hasPlayedRef.current,
          hidden: document.hidden,
          fullscreen: !!document.fullscreenElement,
        })
      ) {
        void doFetch(id, 'background');
      }
    };

    const onVisibility = () => {
      if (!document.hidden) catchUp();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', catchUp);

    void doFetch(id, 'initial');

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', catchUp);
      clearTimer();
      requestIdRef.current += 1;
      inFlightRef.current?.controller.abort();
      inFlightRef.current = null;
      scheduleRef.current = () => {};
      videoIdRef.current = null;
    };
  }, [videoId, doFetch]);

  const markPlayed = useCallback(() => {
    if (hasPlayedRef.current) return;
    hasPlayedRef.current = true;
    setState((prev) => ({ ...prev, hasPlayed: true }));
    clearTimer();
  }, []);

  /** Force a new token (player error recovery). Resolves true when applied. */
  const refreshNow = useCallback(async (): Promise<boolean> => {
    const id = videoIdRef.current;
    if (!id || stoppedRef.current) return false;
    clearTimer();
    if (inFlightRef.current) {
      // A background refresh may be mid-flight (and may discard its result
      // because playback started); only trust it if it actually applied.
      const applied = await inFlightRef.current.result;
      if (applied) return true;
      if (videoIdRef.current !== id || stoppedRef.current) return false;
    }
    return doFetch(id, 'forced');
  }, [doFetch]);

  // A lesson switch renders before its effect runs. Never expose the previous
  // lesson's credentials or flash the retry button during that first render.
  const { otp, playbackInfo, loading, hasPlayed } =
    state.videoId === videoId ? state : initialVideoState(videoId);
  return { otp, playbackInfo, loading, hasPlayed, markPlayed, refreshNow };
};
