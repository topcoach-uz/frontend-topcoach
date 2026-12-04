import type { ReactNode } from 'react';
import { Button } from 'antd';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Lock, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Breadcrumb } from 'src/pages/student-hub/applicant/ApplicantPage';
import { useMyLearningPath } from 'src/pages/student-hub/applicant/useMyLearningPath';
// Same classes as the Admissions lesson preview, so the three pages match.
import styles from 'src/pages/student-hub/community/communityHubMock.module.scss';
import './lessonPreview.scss';

export interface LessonPreviewCard {
  id: string;
  title: string;
  description: string;
  /** Chip on the thumbnail: a duration ("4:09") or a size ("20 lessons"). */
  chip: string;
  /** A photo thumbnail, or a cover drawn from an icon when there's no photo. */
  thumbnail?: string;
  cover?: { icon: ReactNode; label: string };
  kind: 'video' | 'locked' | 'open';
  onClick: () => void;
}

/**
 * Lesson preview page for a program (SAT, IELTS), laid out like the
 * Admissions lesson preview: breadcrumb + back, hero, a list header with the
 * program's one action, then lesson cards.
 */
export function LessonPreviewPage({
  title,
  eyebrow,
  heroTitle,
  heroDescription,
  listTitle,
  listMeta,
  cta,
  secondary,
  cards = [],
  children,
}: {
  title: string;
  eyebrow: string;
  heroTitle: string;
  heroDescription: string;
  listTitle: string;
  listMeta: string;
  cta: { label: string; locked?: boolean; onClick: () => void };
  /** Optional quiet action next to the main one (e.g. watch the intro). */
  secondary?: { label: string; icon?: ReactNode; onClick: () => void };
  cards?: LessonPreviewCard[];
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const myLearningPath = useMyLearningPath();

  return (
    // Same wrapper classes as the Admissions section embedded in the
    // workspace, so the workspace's Admissions design layer applies here too.
    <div className={`${styles.hubEmbedded} ${styles.admissionsShellOuter}`}>
      <div className="lesson-preview">
      <header className={styles.admissionsShellHeader}>
        <div className={styles.admissionsShellInner}>
          <Breadcrumb>
            <Link to={myLearningPath}>{t('studentHub.hub.myLearning', 'My learning')}</Link>
            <span>/</span>
            {title}
          </Breadcrumb>
          <button type="button" className={styles.admissionsBackBtn} onClick={() => navigate(myLearningPath)}>
            <ArrowLeft size={13} />
            {t('studentHub.hub.backToMainMenu', 'Back to My learning')}
          </button>
        </div>
        <div className={styles.admissionsHero}>
          <div className={styles.admissionsEyebrow}>{eyebrow}</div>
          <h1 className={styles.admissionsTitle}>{heroTitle}</h1>
          <p className={styles.admissionsSub}>{heroDescription}</p>
        </div>
      </header>

      <div className={styles.admissionsBody}>
        <div className={styles.admissionsListHeader}>
          <div>
            <h2 className={styles.admissionsListTitle}>{listTitle}</h2>
            <div className={styles.admissionsListMeta}>{listMeta}</div>
          </div>
          <div className="lp-actions">
          {secondary && (
            <button type="button" className="lp-secondary" onClick={secondary.onClick}>
              {secondary.icon}
              {secondary.label}
            </button>
          )}
          <Button type="primary" size="large" className={styles.programShortcutCta} onClick={cta.onClick}>
            {cta.label}
            {cta.locked ? (
              <Lock size={16} aria-hidden className={styles.ctaArrow} />
            ) : (
              <ArrowRight size={18} aria-hidden className={styles.ctaArrow} />
            )}
          </Button>
          </div>
        </div>

        {cards.length > 0 && (
        <div className={styles.admissionsVideoGrid}>
          {cards.map((card) => (
            <button key={card.id} type="button" className={styles.admissionsVideoCard} onClick={card.onClick}>
              <div className={styles.admissionsVideoThumb}>
                {card.thumbnail ? (
                  <img src={card.thumbnail} alt="" className={styles.admissionsVideoThumbImg} loading="lazy" />
                ) : card.cover ? (
                  <span className="lesson-preview__cover" aria-hidden>
                    <span className="lesson-preview__cover-icon">{card.cover.icon}</span>
                    <span className="lesson-preview__cover-label">{card.cover.label}</span>
                  </span>
                ) : null}
                {card.kind === 'video' && (
                  <span className={styles.videoPlayFab}>
                    <Play size={22} color="#8b0000" />
                  </span>
                )}
                {card.kind === 'locked' && (
                  <span className="lesson-preview__lock" aria-label={t('Locked') as string}>
                    <Lock size={13} />
                  </span>
                )}
                <span className={styles.admissionsVideoDurChip}>{card.chip}</span>
              </div>
              <div className={styles.admissionsVideoMeta}>
                <div className={styles.admissionsVideoTitle}>{card.title}</div>
                <div className={styles.admissionsVideoDesc}>{card.description}</div>
              </div>
            </button>
          ))}
        </div>
        )}
        {children}
      </div>
      </div>
    </div>
  );
}
