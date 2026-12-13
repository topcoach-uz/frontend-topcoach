/**
 * Step 1 of a week: the video player (VdoCipher, or a placeholder while it
 * loads), the week's lesson list and every downloadable / external resource.
 */

import React, { useEffect, useRef, useState } from "react";
import { message } from "antd";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Lock,
} from "lucide-react";
import {
  useMarkVideoCompleteMutation,
  researchPrepErrorMessage,
  type ResearchVideoLesson,
  type WeekLockState,
} from "src/app/services/research-prep";
import { useKeepVideoInView } from "src/hooks/useKeepVideoInView";
import VdoCipherPlayer from "src/pages/learning/components/VdoCipherPlayer";
import { useVdoCipherOtp } from "src/pages/learning/hooks/useVdoCipherOtp";
import RpPanel from "./RpPanel";

// Browser handoffs and sign-in must go back through the Research access checks.
// Only public classroom identifiers belong in a link, never playback credentials.
const classroomPath = (weekNumber: number | undefined, lessonId: string) => {
  const mentor = window.location.pathname.startsWith("/mentor/");
  const query = new URLSearchParams();
  if (!mentor) query.set("section", "research-program");
  if (weekNumber) query.set("week", String(weekNumber));
  query.set("lesson", lessonId);
  return `${mentor ? "/mentor/research-prep" : "/student-hub"}?${query}`;
};

// Research has its own explicit completion mutation and no incremental progress API.
const ignorePlaybackProgress = () => {};

interface MaterialsColumnProps {
  weekId: string;
  weekNumber?: number;
  initialLessonId?: string;
  onSelectLesson?: (lessonId: string) => void;
  weekLocked: boolean;
  lessons: ResearchVideoLesson[];
  videoStates: WeekLockState["videos"];
}

const fmtDuration = (seconds: number) => {
  const m = Math.round(seconds / 60);
  return `${m} min`;
};

const fmtBytes = (b?: number) => {
  if (!b) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const MaterialsColumn: React.FC<MaterialsColumnProps> = ({
  weekId,
  weekNumber,
  initialLessonId,
  onSelectLesson,
  weekLocked,
  lessons,
  videoStates,
}) => {
  const playerRef = useRef<HTMLDivElement>(null);
  const [selectedId, setSelectedId] = useState(initialLessonId);
  const activeVideoId = onSelectLesson ? initialLessonId : selectedId;
  const [unauthorizedId, setUnauthorizedId] = useState<string>();
  const [markVideo, { isLoading }] = useMarkVideoCompleteMutation();

  const activeVideo = lessons.find((l) => l.id === activeVideoId) ?? lessons[0];
  const activeState = activeVideo
    ? (videoStates[activeVideo.id] ?? { completed: false, progressPercent: 0 })
    : null;

  const videoId = weekLocked ? undefined : activeVideo?.vdocipherVideoId?.trim() || undefined;
  const { otp, playbackInfo, loading, markPlayed, refreshNow } = useVdoCipherOtp({
    videoId,
    onUnauthorized: () => setUnauthorizedId(videoId),
  });
  const needsSignIn = !!videoId && unauthorizedId === videoId;
  const canMark = !weekLocked && !needsSignIn && (!videoId || !!(otp && playbackInfo));

  useEffect(() => setUnauthorizedId(undefined), [videoId]);
  useKeepVideoInView(playerRef, videoId);

  useEffect(() => {
    const stage = playerRef.current;
    if (!stage) return;
    // The workspace scrolls to the top on query changes. Bring the selected
    // lesson above the phone dock after that reset, including on week entry.
    const phone = window.innerWidth <= 760 || (window.innerWidth <= 1024 && window.innerHeight <= 540);
    if (!activeVideoId && !phone) return;
    const frame = window.requestAnimationFrame(() => {
      const panel = phone && window.innerHeight > window.innerWidth
        ? stage.closest(".rp-player")
        : null;
      (panel ?? stage).scrollIntoView?.({ block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeVideoId, activeVideo?.id, weekLocked]);

  const handleMarkWatched = async () => {
    if (!canMark || !activeVideo || activeState?.completed || isLoading) return;
    try {
      await markVideo({ weekId, videoId: activeVideo.id }).unwrap();
      message.success("Lesson marked as watched.");
    } catch (err: any) {
      message.error(
        researchPrepErrorMessage(err, "Could not update progress."),
      );
    }
  };

  const watched = lessons.filter((l) => videoStates[l.id]?.completed).length;
  const allWatched = lessons.length > 0 && watched === lessons.length;
  const totalMinutes = Math.round(
    lessons.reduce((sum, l) => sum + l.durationSeconds, 0) / 60,
  );

  if (!activeVideo) {
    return (
      <RpPanel step={1} title="Lessons">
        <p className="rp-empty">No lessons have been added to this week yet.</p>
      </RpPanel>
    );
  }

  if (weekLocked) {
    return (
      <RpPanel step={1} title="Lessons">
        <p className="rp-notice">
          <Lock size={14} aria-hidden /> This week is locked. Finish the
          previous week to unlock it.
        </p>
      </RpPanel>
    );
  }

  // Every lesson's attachments in one list.
  const allAttachments = lessons.flatMap((l) =>
    l.attachments.map((a) => ({ ...a, lessonTitle: l.title })),
  );

  // One lesson: the side column becomes the lesson's own panel (title, status,
  // action, resources, what's next) so it fills the height beside the player
  // instead of holding a lone resource. Several lessons: list + resources.
  const isSingle = lessons.length === 1;
  const lessonPath = classroomPath(weekNumber, activeVideo.id);
  const stateText = activeState?.completed
    ? "Watched"
    : activeState && activeState.progressPercent > 0
      ? `${activeState.progressPercent}% watched`
      : "Not watched yet";
  const statePill = activeState?.completed ? "graded" : "in-progress";

  const markButton = !activeState?.completed && canMark && (
    <button
      type="button"
      className="rp-btn rp-btn--secondary rp-btn--sm"
      onClick={handleMarkWatched}
      disabled={isLoading}
    >
      <CheckCircle2 size={15} aria-hidden />
      {isLoading ? "Saving…" : "Mark as watched"}
    </button>
  );

  const resources = allAttachments.length > 0 && (
    <div className="rp-subsection">
      <h3 className="rp-subhead">Resources</h3>
      <ul className="rp-resources">
        {allAttachments.map((a) => (
          <li key={a.id}>
            <a
              className="rp-resource"
              href={a.url}
              target="_blank"
              rel="noreferrer"
            >
              <span className="rp-resource__icon" aria-hidden>
                {a.kind === "link" ? (
                  <Link2 size={15} />
                ) : (
                  <FileText size={15} />
                )}
              </span>
              <span className="rp-resource__text">
                <strong>{a.title || a.url}</strong>
                <small>
                  {a.kind === "link"
                    ? new URL(
                        a.url,
                        window.location.origin,
                      ).hostname.replace(/^www\./, "")
                    : `${(a.fileName?.split(".").pop() ?? "file").toUpperCase()}${
                        a.fileSizeBytes
                          ? ` · ${fmtBytes(a.fileSizeBytes)}`
                          : ""
                      }`}
                </small>
              </span>
              <span className="rp-resource__go" aria-hidden>
                {a.kind === "link" ? (
                  <ExternalLink size={15} />
                ) : (
                  <Download size={15} />
                )}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <RpPanel
      className="rp-lessons-panel"
      step={1}
      title="Lessons"
      subtitle={`${lessons.length} video${lessons.length === 1 ? "" : "s"} · ${totalMinutes} min`}
      done={allWatched}
      aside={
        <span className="rp-panel__count">
          {watched}/{lessons.length} watched
        </span>
      }
    >
      <div className={`rp-lessons-layout${isSingle ? " is-single" : ""}`}>
        <div className="rp-player">
          <div className="rp-player__stage" ref={playerRef}>
            {videoId && otp && playbackInfo && !needsSignIn ? (
              <VdoCipherPlayer
                key={activeVideo.id}
                title={activeVideo.title}
                videoId={videoId}
                lessonUrl={window.location.origin + lessonPath}
                otp={otp}
                playbackInfo={playbackInfo}
                onPlay={markPlayed}
                onTrackingUnavailable={markPlayed}
                onRequestNewOtp={refreshNow}
                restrictShortcutsToPlayer
                onProgressUpdate={ignorePlaybackProgress}
                onComplete={ignorePlaybackProgress}
                isCompleted={activeState?.completed}
                canComplete={false}
                showCompleteAction={false}
              />
            ) : (
              <div className="rp-player__frame" role="status">
                {!videoId ? (
                  <p>This lesson has no video yet.</p>
                ) : needsSignIn ? (
                  <>
                    <p>Sign in again to watch this lesson.</p>
                    <a
                      className="rp-btn rp-btn--secondary"
                      href={`/auth/signin?redirect=${encodeURIComponent(lessonPath)}`}
                    >
                      Sign in
                    </a>
                  </>
                ) : loading ? (
                  <p>Preparing video…</p>
                ) : (
                  <>
                    <p>We couldn’t load this video.</p>
                    <button
                      type="button"
                      className="rp-btn rp-btn--secondary"
                      onClick={() => void refreshNow()}
                    >
                      Retry
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {!isSingle && (
            <div className="rp-player__meta">
              <div className="rp-player__titles">
                <strong>{activeVideo.title}</strong>
                <small>
                  {fmtDuration(activeVideo.durationSeconds)} · {stateText}
                </small>
              </div>
              {markButton}
            </div>
          )}
        </div>

        {isSingle && (
          <div className="rp-lessons-aside rp-lesson-card">
            <div className="rp-lesson-card__head">
              <h3 className="rp-lesson-card__title">{activeVideo.title}</h3>
              {activeVideo.description && (
                <p className="rp-lesson-card__desc">{activeVideo.description}</p>
              )}
              <div className="rp-lesson-card__facts">
                <span className="rp-lesson-card__fact">
                  <Clock3 size={14} aria-hidden />
                  {fmtDuration(activeVideo.durationSeconds)}
                </span>
                <span className={`rp-pill rp-pill--${statePill}`}>
                  {activeState?.completed && <Check size={12} strokeWidth={3} aria-hidden />}
                  {stateText}
                </span>
              </div>
              {!activeState?.completed &&
                activeState &&
                activeState.progressPercent > 0 && (
                  <div
                    className="rp-meter__bar rp-lesson-card__progress"
                    role="progressbar"
                    aria-valuenow={activeState.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Watch progress"
                  >
                    <span style={{ width: `${activeState.progressPercent}%` }} />
                  </div>
                )}
              {markButton}
            </div>

            {resources}

            <p className="rp-lesson-card__next">
              <ArrowRight size={15} aria-hidden />
              <span>
                <strong>Up next · Knowledge check</strong>
                {activeState?.completed
                  ? "Unlocked. You'll need 100% to open the assignment."
                  : "Unlocks once you've watched this lesson."}
              </span>
            </p>
          </div>
        )}

        {!isSingle && (
          <div className="rp-lessons-aside">
            <div className="rp-subsection">
              <h3 className="rp-subhead">In this week</h3>
              <ul className="rp-lessons">
                {lessons.map((l, i) => {
                  const s = videoStates[l.id] ?? {
                    completed: false,
                    progressPercent: 0,
                  };
                  const isActive = l.id === activeVideo.id;
                  return (
                    <li key={l.id}>
                      <button
                        type="button"
                        className={`rp-lesson${isActive ? " is-active" : ""}${s.completed ? " is-done" : ""}`}
                        onClick={() => (onSelectLesson ?? setSelectedId)(l.id)}
                        aria-current={isActive ? "true" : undefined}
                      >
                        <span className="rp-lesson__icon" aria-hidden>
                          {s.completed ? (
                            <Check size={13} strokeWidth={3} />
                          ) : (
                            i + 1
                          )}
                        </span>
                        <span className="rp-lesson__title">{l.title}</span>
                        <span className="rp-lesson__time">
                          {fmtDuration(l.durationSeconds)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {resources}
          </div>
        )}
      </div>
    </RpPanel>
  );
};

export default MaterialsColumn;
