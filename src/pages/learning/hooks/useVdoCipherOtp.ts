import { useCallback, useEffect, useRef, useState } from 'react';
import { message } from 'antd';
import { ACCESS_TOKEN } from 'src/constants/storage';
import { baseUrl } from 'src/app/services/api/const';
import { OTP_TTL_SECONDS, OTP_REFRESH_MS, OTP_RETRY_DELAYS_MS, shouldRefresh, retryDelayMs } from './vdoOtpTiming';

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

export const useVdoCipherOtp = ({ videoId, onUnauthorized }: Options) => {
  const [otp, setOtp] = useState<string | null>(null);
  const [playbackInfo, setPlaybackInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);

  const videoIdRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const fetchedAtRef = useRef<number | null>(null);
  const hasPlayedRef = useRef(false);
  const stoppedRef = useRef(false);
  const failuresRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  const hasOtpRef = useRef(false);
  const onUnauthorizedRef = useRef(onUnauthorized);
  onUnauthorizedRef.current = onUnauthorized;

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const requestOtp = useCallback(async (id: string) => {
    const token = localStorage.getItem(ACCESS_TOKEN);
    if (!token) {
      throw new UnauthorizedError('No authentication token found');
    }
    const response = await fetch(`${baseUrl}/vdocipher/generate-otp`, {
      method: 'POST',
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
    return (await response.json()) as { otp: string; playbackInfo: string };
  }, []);

  const scheduleRef = useRef<(delay: number) => void>(() => {});

  /** Returns true when a fresh token was applied (or the response was
   *  intentionally discarded because it is no longer wanted). */
  const doFetch = useCallback(
    (id: string, mode: 'initial' | 'background' | 'forced'): Promise<boolean> => {
      if (inFlightRef.current) {
        return inFlightRef.current;
      }
      const reqId = ++requestIdRef.current;
      if (mode !== 'background') {
        setLoading(true);
      }
      const run = (async () => {
        try {
          const data = await requestOtp(id);
          // Stale-response guard: a newer request or another lesson won.
          if (reqId !== requestIdRef.current || videoIdRef.current !== id) {
            return false;
          }
          if (mode === 'background') {
            // The student may have started playing (or gone fullscreen) while
            // the request was in flight; swapping now would rebuild the iframe.
            if (hasPlayedRef.current || document.fullscreenElement) {
              return false;
            }
          }
          setOtp(data.otp);
          setPlaybackInfo(data.playbackInfo);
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
          // Only tell the user when there is no token to fall back on.
          if (!hasOtpRef.current && failuresRef.current === 1) {
            message.error('Failed to load secure video. Please try again.');
          }
          if (!hasPlayedRef.current || !hasOtpRef.current) {
            scheduleRef.current(retryDelayMs(failuresRef.current));
          }
          return false;
        } finally {
          if (reqId === requestIdRef.current) {
            inFlightRef.current = null;
            setLoading(false);
          }
        }
      })();
      inFlightRef.current = run;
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
    setOtp(null);
    setPlaybackInfo(null);
    setHasPlayed(false);
    setLoading(false);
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
      inFlightRef.current = null;
      scheduleRef.current = () => {};
      videoIdRef.current = null;
    };
  }, [videoId, doFetch]);

  const markPlayed = useCallback(() => {
    if (hasPlayedRef.current) return;
    hasPlayedRef.current = true;
    setHasPlayed(true);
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
      const applied = await inFlightRef.current;
      if (applied) return true;
      if (videoIdRef.current !== id) return false;
    }
    return doFetch(id, 'forced');
  }, [doFetch]);

  return { otp, playbackInfo, loading, hasPlayed, markPlayed, refreshNow };
};
