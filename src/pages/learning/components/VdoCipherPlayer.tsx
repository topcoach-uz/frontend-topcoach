import React, { useEffect, useMemo, useRef, useState } from 'react';
import { message } from 'antd';
import { CheckCircle2 } from 'lucide-react';
import { buildOpenInBrowserUrl, detectInAppBrowser } from '../utils/inAppBrowser';
import { LoadingMark } from 'src/components/loader';
import './VdoCipherPlayer.scss';

interface VdoCipherPlayerProps {
  videoId: string;
  /** Public page URL for this lesson, without any playback credentials. */
  lessonUrl: string;
  otp: string;
  playbackInfo: string;
  title: string;
  onProgressUpdate: (progress: number) => void;
  onComplete: () => void;
  isCompleted?: boolean;
  /** Mark-as-complete disabled until quiz threshold met. */
  canComplete?: boolean;
  /** Tooltip + footnote shown when canComplete is false. */
  completeLockReason?: string;
  /** Render the Mark-as-complete row under the video (off when the page
   *  puts that action in its own header). */
  showCompleteAction?: boolean;
  /** Keep editing and clipboard shortcuts available in the research workspace. */
  restrictShortcutsToPlayer?: boolean;
  /** Fired on the first sign of playback, even if we missed the play event. */
  onPlay?: () => void;
  /** The iframe may be playing without events. Suspend background OTP swaps. */
  onTrackingUnavailable?: () => void;
  /** Ask the parent for a fresh OTP (resolves true when one was applied). */
  onRequestNewOtp?: () => Promise<boolean>;
}

/** Automatic recoveries from a player error before asking the student to retry. */
const MAX_AUTO_RECOVERIES = 2;

/** Best-effort extraction of a code/message from whatever the player's
 *  `error` event (or the underlying media element) exposes. Never throws. */
const readPlayerError = (evt: unknown, video: unknown): string | null => {
  try {
    const e = evt as { code?: unknown; message?: unknown; detail?: { code?: unknown; message?: unknown } } | null;
    const v = video as { error?: { code?: unknown; message?: unknown } | null } | null;
    const parts = [
      e?.code ?? e?.detail?.code ?? v?.error?.code,
      e?.message ?? e?.detail?.message ?? v?.error?.message,
    ].filter((x) => x !== undefined && x !== null && x !== '');
    return parts.length ? parts.join(' - ') : null;
  } catch {
    return null;
  }
};

const VDO_API_SRC = 'https://player.vdocipher.com/v2/api.js';

/** Minimum seconds between two progress writes — `timeupdate` fires ~4x/second
 *  and every call reaches the lesson-progress endpoint. */
const PROGRESS_REPORT_INTERVAL_MS = 10000;

declare global {
  interface Window {
    VdoPlayer?: {
      getInstance: (iframe: HTMLIFrameElement) => {
        video: HTMLVideoElement;
        api: unknown;
      };
    };
  }
}

/** The player events (play/timeupdate/ended) are only delivered through
 *  VdoCipher's own api.js — the iframe speaks a handshake protocol, not plain
 *  postMessage, so listening to `window.message` by hand receives nothing past
 *  `@vdo/readyToHandshake`. Loaded once per document and shared. */
const apiWaiters = new WeakMap<HTMLScriptElement, number>();

const loadVdoCipherApi = (signal: AbortSignal): Promise<void> => {
  if (window.VdoPlayer) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${VDO_API_SRC}"]`,
    );
    const script = existing ?? document.createElement('script');
    apiWaiters.set(script, (apiWaiters.get(script) ?? 0) + 1);

    // Share a single script across players. A failed or abandoned script
    // cannot fire another load event for the next lesson, so let it retry.
    const finish = () => {
      script.removeEventListener('load', finish);
      script.removeEventListener('error', finish);
      signal.removeEventListener('abort', finish);
      const remaining = (apiWaiters.get(script) ?? 1) - 1;
      apiWaiters.set(script, remaining);
      if (window.VdoPlayer) {
        resolve();
      } else {
        if (!remaining) script.remove();
        reject(new Error('Failed to load the VdoCipher player API'));
      }
    };
    script.addEventListener('load', finish);
    script.addEventListener('error', finish);
    signal.addEventListener('abort', finish);
    if (!existing) {
      script.src = VDO_API_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });
};

const VdoCipherPlayer: React.FC<VdoCipherPlayerProps> = ({
  otp,
  playbackInfo,
  title,
  onProgressUpdate,
  onComplete,
  isCompleted = false,
  canComplete = true,
  completeLockReason,
  showCompleteAction = true,
  restrictShortcutsToPlayer = false,
  onPlay,
  onTrackingUnavailable,
  onRequestNewOtp,
  videoId,
  lessonUrl,
}) => {
  const playerRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef(title);
  titleRef.current = title;
  const [isLoading, setIsLoading] = useState(true);
  const [trackingUnavailable, setTrackingUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [blockedInApp, setBlockedInApp] = useState(false);

  // In-app WebViews (Telegram, Instagram…) often lack Widevine DRM, so retrying
  // there is pointless — steer the student to a real browser instead.
  const inApp = useMemo(
    () =>
      typeof navigator === 'undefined'
        ? { inApp: false, app: null, platform: 'other' as const }
        : detectInAppBrowser(
            navigator.userAgent,
            typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null,
          ),
    [],
  );
  const appLabel = inApp.app ?? 'this app';
  const openInBrowser = () => {
    const url = buildOpenInBrowserUrl(lessonUrl, inApp.platform);
    if (inApp.platform === 'android') {
      window.location.href = url;
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(lessonUrl);
      message.success('Link copied');
    } catch {
      message.info(lessonUrl);
    }
  };
  const openLabel = inApp.platform === 'android' ? 'Open in Chrome' : 'Open in browser';

  // The parent passes inline arrow functions, so their identity changes on
  // every render. Holding them in refs keeps them out of the effect deps —
  // otherwise the iframe is destroyed and rebuilt on each parent render and
  // the video restarts from zero.
  const onProgressUpdateRef = useRef(onProgressUpdate);
  const onCompleteRef = useRef(onComplete);
  const canCompleteRef = useRef(canComplete);
  const isCompletedRef = useRef(isCompleted);
  onProgressUpdateRef.current = onProgressUpdate;
  onCompleteRef.current = onComplete;
  canCompleteRef.current = canComplete;
  isCompletedRef.current = isCompleted;
  const onPlayRef = useRef(onPlay);
  const onTrackingUnavailableRef = useRef(onTrackingUnavailable);
  const onRequestNewOtpRef = useRef(onRequestNewOtp);
  onPlayRef.current = onPlay;
  onTrackingUnavailableRef.current = onTrackingUnavailable;
  onRequestNewOtpRef.current = onRequestNewOtp;

  // Playback bookkeeping that must survive the iframe being rebuilt with a new OTP.
  const lastTimeRef = useRef(0);
  const pendingSeekRef = useRef(0);
  const maxReportedRef = useRef(0);
  const recoveriesRef = useRef(0);
  const recoveringRef = useRef(false);

  // New lesson → forget everything about the previous one.
  useEffect(() => {
    lastTimeRef.current = 0;
    pendingSeekRef.current = 0;
    maxReportedRef.current = 0;
    recoveriesRef.current = 0;
    recoveringRef.current = false;
    setReconnecting(false);
    setErrorCode(null);
    setBlockedInApp(false);
  }, [videoId]);

  const requestRecovery = React.useCallback(async () => {
    if (recoveringRef.current) return;
    const request = onRequestNewOtpRef.current;
    if (!request) {
      window.location.reload();
      return;
    }
    recoveringRef.current = true;
    pendingSeekRef.current = lastTimeRef.current;
    setError(null);
    setBlockedInApp(false);
    setReconnecting(true);
    const ok = await request().catch(() => false);
    if (!ok && recoveringRef.current) {
      // No new token arrived (iframe is not being rebuilt): surface the error.
      recoveringRef.current = false;
      setReconnecting(false);
      setError(
        'Video playback error. Please reload the page, or contact support if the problem continues.',
      );
    }
  }, []);

  useEffect(() => {
    const container = playerRef.current;
    if (!container) {
      return;
    }

    if (!otp || !playbackInfo) {
      setError('Video access token is missing. Please reload the page.');
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    let detachListeners: (() => void) | null = null;

    // The iframe can play independently. If the SDK stalls, leave the
    // controls usable and keep listening in case the script arrives late.
    let unavailable = false;
    const showControls = () => {
      clearTimeout(spinnerFallback);
      setIsLoading(false);
      setReconnecting(false);
    };
    const showUntrackedPlayer = () => {
      if (controller.signal.aborted || unavailable) return;
      unavailable = true;
      showControls();
      setTrackingUnavailable(true);
      onTrackingUnavailableRef.current?.();
    };
    const spinnerFallback = setTimeout(showUntrackedPlayer, 5000);

    setError(null);
    setBlockedInApp(false);
    setTrackingUnavailable(false);
    setIsLoading(true);
    recoveringRef.current = false;

    container.innerHTML = '';

    const iframe = document.createElement('iframe');
    iframe.src = `https://player.vdocipher.com/v2/?otp=${encodeURIComponent(
      otp,
    )}&playbackInfo=${encodeURIComponent(playbackInfo)}`;
    iframe.style.border = '0';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.background = '#000';
    iframe.style.display = 'block';
    iframe.style.position = 'absolute';
    iframe.style.top = '0';
    iframe.style.left = '0';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.title = titleRef.current;
    iframe.allow = 'encrypted-media';
    iframe.allowFullscreen = true;
    container.appendChild(iframe);

    loadVdoCipherApi(controller.signal)
      .then(() => {
        if (controller.signal.aborted) return;

        const player = window.VdoPlayer?.getInstance(iframe);
        const video = player?.video;
        if (!video) {
          throw new Error('VdoCipher player instance is unavailable');
        }

        let lastReportedAt = 0;

        let playbackStarted = false;
        const handlePlay = () => {
          if (playbackStarted) return;
          playbackStarted = true;
          onPlayRef.current?.();
        };
        // Resume where the student was after the iframe was rebuilt.
        let seekDone = false;
        const handleMetadata = () => {
          const target = pendingSeekRef.current;
          if (!seekDone && target > 0) {
            seekDone = true;
            pendingSeekRef.current = 0;
            try {
              video.currentTime = target;
            } catch {
              /* player not seekable yet; the student can seek manually */
            }
          }
        };
        // Reaching the end auto-completes, but only where the button would
        // have allowed it: the parent's onComplete warns about the unfinished
        // quiz, and that warning must not fire on its own at every playthrough.
        const handleEnded = () => {
          if (canCompleteRef.current && !isCompletedRef.current) {
            onCompleteRef.current();
          }
        };
        const handleTimeUpdate = () => {
          const { currentTime, duration } = video;
          if (currentTime > 0 && Number.isFinite(currentTime)) {
            // Some phones begin playing before the SDK attaches. Protect
            // that frame from the idle refresh even without a play event.
            if (currentTime > lastTimeRef.current) handlePlay();
            lastTimeRef.current = currentTime;
          }
          if (!duration || !Number.isFinite(duration)) {
            return;
          }
          const now = Date.now();
          if (now - lastReportedAt < PROGRESS_REPORT_INTERVAL_MS) {
            return;
          }
          lastReportedAt = now;
          // Never report less than what was already reported for this lesson
          // (a rebuilt iframe restarts at 0 until the resume seek lands).
          const pct = Math.max((currentTime / duration) * 100, maxReportedRef.current);
          maxReportedRef.current = pct;
          onProgressUpdateRef.current(pct);
        };
        const handleError = (evt?: Event) => {
          if (recoveringRef.current) {
            return;
          }
          setIsLoading(false);
          setErrorCode(readPlayerError(evt, video));
          if (inApp.inApp) {
            setReconnecting(false);
            setBlockedInApp(true);
            return;
          }
          if (recoveriesRef.current < MAX_AUTO_RECOVERIES && onRequestNewOtpRef.current) {
            recoveriesRef.current += 1;
            void requestRecovery();
            return;
          }
          setReconnecting(false);
          setError(
            'Video playback error. Please reload the page, or contact support if the problem continues.',
          );
        };

        video.addEventListener('loadedmetadata', handleMetadata);
        video.addEventListener('play', handlePlay);
        video.addEventListener('playing', handlePlay);
        video.addEventListener('ended', handleEnded);
        video.addEventListener('timeupdate', handleTimeUpdate);
        video.addEventListener('error', handleError);

        detachListeners = () => {
          video.removeEventListener('loadedmetadata', handleMetadata);
          video.removeEventListener('play', handlePlay);
          video.removeEventListener('playing', handlePlay);
          video.removeEventListener('ended', handleEnded);
          video.removeEventListener('timeupdate', handleTimeUpdate);
          video.removeEventListener('error', handleError);
        };

        // A replacement frame may need a tap before it sends metadata.
        // Keep the pending seek but never cover its play button while waiting.
        showControls();
        setTrackingUnavailable(false);
      })
      .catch(showUntrackedPlayer);

    return () => {
      controller.abort();
      clearTimeout(spinnerFallback);
      detachListeners?.();
      container.innerHTML = '';
    };
  }, [otp, playbackInfo, requestRecovery, inApp.inApp]);

  // Security: Disable right-click and keyboard shortcuts
  useEffect(() => {
    const outsidePlayer = (event: Event) =>
      restrictShortcutsToPlayer && !playerRef.current?.contains(event.target as Node);

    const handleContextMenu = (e: MouseEvent) => {
      if (outsidePlayer(e)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (outsidePlayer(e)) return;
      // Prevent common screen recording shortcuts
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === 's' || e.key === 'c' || e.key === 'v' || e.key === 'p')
      ) {
        e.preventDefault();
      }

      // Prevent F12, Ctrl+Shift+I, Ctrl+U (developer tools)
      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'I') ||
        ((e.ctrlKey || e.metaKey) && e.key === 'u')
      ) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [restrictShortcutsToPlayer]);

  const retry = () => {
    if (onRequestNewOtp) {
      void requestRecovery();
    } else {
      window.location.reload();
    }
  };

  if (blockedInApp) {
    return (
      <div className="vdocipher-player-container">
        <div className="video-title">
          <h3>{title}</h3>
        </div>
        <div className="vdocipher-player vdocipher-player--error">
          <div className="error-overlay">
            <div className="error-content">
              <h3>Open in your browser</h3>
              <p>
                Videos can't play inside {appLabel}'s browser. Open this lesson in Chrome or Safari
                to watch.
              </p>
              <div className="error-actions">
                <button type="button" className="retry-button retry-button--primary" onClick={openInBrowser}>
                  {openLabel}
                </button>
                <button type="button" className="retry-button" onClick={() => void copyLink()}>
                  Copy link
                </button>
              </div>
              <button type="button" className="error-link" onClick={retry}>
                Try again
              </button>
              {errorCode && <p className="error-code">Error code: {errorCode}</p>}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="vdocipher-player-container">
        <div className="video-title">
          <h3>{title}</h3>
        </div>
        <div className="vdocipher-player vdocipher-player--error">
          <div className="error-overlay">
            <div className="error-content">
              <div className="error-icon">⚠️</div>
              <h3>Video Error</h3>
              <p>{error}</p>
              {errorCode && <p className="error-code">Error code: {errorCode}</p>}
              <button className="retry-button" onClick={retry}>
                Retry
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="vdocipher-player-container">
      {/* The Safari incompatibility hint now lives in the lesson header
          as a compact badge; keeping the box here would duplicate it. */}

      {inApp.inApp && (
        <div className="in-app-notice" role="note">
          <span>Video may not play in {appLabel}'s browser.</span>
          <button type="button" className="error-link" onClick={openInBrowser}>
            {openLabel}
          </button>
        </div>
      )}

      <div
        ref={playerRef}
        className="vdocipher-player"
      />

      {(isLoading || reconnecting) && (
        <div className="loading-overlay" role="status">
          <LoadingMark size={36} label={null} style={{ marginBottom: 14 }} />
          <span>{reconnecting ? 'Reconnecting…' : 'Loading video...'}</span>
        </div>
      )}

      {trackingUnavailable && !reconnecting && (
        <div className="in-app-notice" role="status">
          <span>Playback progress may not be saved.</span>
          <button type="button" className="error-link" onClick={retry}>
            Reload video
          </button>
        </div>
      )}

      {/* Complete Button — disabled while quiz threshold isn't met,
          flips to an italic "completed" note once the parent confirms. */}
      {showCompleteAction && (
      <div className="video-actions">
        {isCompleted ? (
          <button
            type="button"
            className="complete-button is-completed"
            disabled
            aria-label="Lesson completed"
          >
            <CheckCircle2 size={16} />
            Completed
          </button>
        ) : (
          <button
            type="button"
            className="complete-button"
            onClick={onComplete}
            disabled={!canComplete}
            title={
              !canComplete
                ? (completeLockReason ?? 'Complete the practice questions first.')
                : undefined
            }
          >
            <CheckCircle2 size={16} />
            Mark as Complete
          </button>
        )}
        {!isCompleted && !canComplete && (
          <span className="complete-lock-note">
            <em>{completeLockReason ?? 'Complete the practice questions (80%) to unlock.'}</em>
          </span>
        )}
      </div>
      )}
    </div>
  );
};

export default VdoCipherPlayer;
