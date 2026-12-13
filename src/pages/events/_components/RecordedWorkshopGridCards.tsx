import { useEffect, useRef, useState } from 'react';
import { Button, Modal, Tag } from 'antd';
import { CustomText } from 'src/components/common';
import useColors from 'src/hooks/useColors';
import { themeFontSize, themeFontWeight } from 'src/constants/theme';
import { recordedWorkshops } from './recordedWorkshops';
import styles from '../events.module.scss';

type Workshop = (typeof recordedWorkshops)[number];

function WorkshopRecording({ workshop }: { workshop: Workshop }) {
  const video = useRef<HTMLVideoElement>(null);
  const lastPosition = useRef(0);
  const resumeAt = useRef(0);
  const [status, setStatus] = useState<'waiting' | 'stalled' | 'failed' | null>(null);

  // A slow connection can catch up. Never reload the video merely because
  // playback buffered, the phone rotated, or the browser returned to the tab.
  useEffect(() => {
    if (status !== 'waiting') return;
    const timeout = window.setTimeout(() => setStatus('stalled'), 12_000);
    return () => window.clearTimeout(timeout);
  }, [status]);

  const retry = async () => {
    const player = video.current;
    if (!player) return;
    resumeAt.current = lastPosition.current;
    setStatus('waiting');
    try {
      player.load();
      await player.play();
    } catch (error) {
      if (video.current !== player) return;
      // Native controls remain available when a browser requires a second tap.
      const name = (error as Error)?.name;
      if (name === 'NotAllowedError' || name === 'AbortError') {
        setStatus((current) => current === 'waiting' ? null : current);
      } else {
        setStatus('failed');
      }
    }
  };

  return (
    <>
      <p className={styles.replaySpeaker}>{workshop.speaker}</p>
      <video
        ref={video}
        className={styles.replayPlayer}
        src={workshop.video}
        controls
        autoPlay
        playsInline
        preload="metadata"
        aria-label={`${workshop.title} recording`}
        onTimeUpdate={({ currentTarget }) => {
          const time = currentTarget.currentTime;
          if (time > 0 && Number.isFinite(time) && !resumeAt.current) {
            lastPosition.current = time;
          }
        }}
        onLoadedMetadata={({ currentTarget }) => {
          const target = resumeAt.current;
          resumeAt.current = 0;
          if (target > 0 && (!Number.isFinite(currentTarget.duration) || target < currentTarget.duration)) {
            try {
              currentTarget.currentTime = target;
            } catch {
              // Some mobile players only become seekable after playback begins.
            }
          }
        }}
        onWaiting={() => setStatus((current) => current ?? 'waiting')}
        onPause={() => setStatus((current) => current === 'failed' ? current : null)}
        onPlaying={() => setStatus(null)}
        onEnded={() => { lastPosition.current = 0; setStatus(null); }}
        onError={() => setStatus('failed')}
      >
        Your browser does not support video playback.
      </video>
      {(status === 'failed' || status === 'stalled') && (
        <div className={styles.replayRecovery} role="alert">
          <p>{status === 'failed' ? 'The recording could not load.' : 'The recording is still buffering.'}</p>
          <Button type="primary" onClick={retry}>Retry</Button>
          <a href={workshop.video} target="_blank" rel="noopener noreferrer">Open the recording directly</a>
        </div>
      )}
    </>
  );
}

export default function RecordedWorkshopGridCards() {
  const colors = useColors();
  const [selected, setSelected] = useState<Workshop | null>(null);
  return (
    <>
      {recordedWorkshops.map(workshop => (
        <div
          key={workshop.id}
          className={styles.card}
          role="button"
          tabIndex={0}
          aria-label={`Watch ${workshop.title}`}
          aria-haspopup="dialog"
          onClick={() => setSelected(workshop)}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setSelected(workshop);
            }
          }}
        >
          <div className={styles.img_mask}>
            <img
              src={workshop.poster}
              alt={`${workshop.title} with ${workshop.speaker}`}
              className={styles.event_image}
              loading="lazy"
              decoding="async"
              style={{ objectPosition: 'center 15%' }}
            />
            <Tag className={styles.upcoming_badge}>Recording</Tag>
          </div>
          <div className={styles.card_description}>
            <CustomText color={colors.colorTextSecondary} lineHeight={1.4}>Workshop replay · Watch anytime</CustomText>
            <CustomText
              color={colors.colorTextBase}
              fontSize={themeFontSize.fontSizeTitle5}
              fontWeight={themeFontWeight.fontWeightSemibold}
              className={styles.event_name}
              as="p"
            >
              {workshop.title}
            </CustomText>
          </div>
        </div>
      ))}
      {/* Keep the floating chat launcher (z-index 9999) below the video controls. */}
      <Modal
        className={styles.replayDialog}
        wrapClassName={styles.replayWrap}
        zIndex={10000}
        open={!!selected}
        onCancel={() => setSelected(null)}
        footer={null}
        width={960}
        title={selected?.title}
        destroyOnClose
      >
        {selected && <WorkshopRecording key={selected.id} workshop={selected} />}
      </Modal>
    </>
  );
}
