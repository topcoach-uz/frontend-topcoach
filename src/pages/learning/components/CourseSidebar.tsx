import React, { useMemo } from 'react';
import { ArrowLeft, Check, FileText, Lock, Radio, Type, Video, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProgressBar } from 'src/components/student-hub/ui';
import { useTranslation } from 'react-i18next';
import './CourseSidebar.scss';

/**
 * Course sidebar: a floating liquid-glass panel (same material as the
 * student workspace's section panel). The header stays put; only the
 * module list scrolls, without a visible scrollbar. Every module is
 * always expanded; lessons are numbered, the current one is highlighted
 * and completed ones show a check.
 */

interface Lesson {
  id: string;
  title: string;
  lessonType?: 'video' | 'pdf' | 'live_session' | 'text';
  duration?: number;
  isPremium?: boolean;
  submoduleId?: string | null;
  /** Admissions lessons open in order; set until the previous one is completed. */
  isLocked?: boolean;
}

interface Submodule {
  id: string;
  title: string;
  lessons?: Lesson[];
}

interface Module {
  id: string;
  title?: string;
  mentorName?: string | null;
  mentor?: { email?: string };
  estimatedDuration?: number;
  lessons?: Lesson[];
  submodules?: Submodule[];
}

interface ProgressEntry {
  lessonId: string;
  isCompleted: boolean;
  progressPercentage?: number;
}

interface UserProgress {
  completedLessons?: number;
  totalLessons?: number;
  progress?: ProgressEntry[];
}

interface CourseSidebarProps {
  courseStructure: Module[];
  userProgress: UserProgress | null | undefined;
  selectedLessonId: string | null;
  onLessonSelect: (lessonId: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  courseLabel?: string;
  /** The course overview page; shows an icon Back button in the header. */
  backTo?: { to: string; label: string };
}

const formatDuration = (minutes?: number): string => {
  if (!minutes || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
};

const firstNameOf = (module: Module): string => {
  const raw = module.mentorName || module.mentor?.email?.split('@')[0] || '';
  return raw.split(' ')[0] || '';
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

const TYPE_ICON: Record<NonNullable<Lesson['lessonType']>, React.ReactNode> = {
  video: <Video size={12} aria-hidden />,
  pdf: <FileText size={12} aria-hidden />,
  text: <Type size={12} aria-hidden />,
  live_session: <Radio size={12} aria-hidden />,
};
const TYPE_LABEL: Record<NonNullable<Lesson['lessonType']>, string> = {
  video: 'Video',
  pdf: 'PDF',
  text: 'Reading',
  live_session: 'Live',
};

const CourseSidebar: React.FC<CourseSidebarProps> = ({
  courseStructure,
  userProgress,
  selectedLessonId,
  onLessonSelect,
  collapsed,
  onToggleCollapse,
  courseLabel,
  backTo,
}) => {
  const { t } = useTranslation();
  const listRef = React.useRef<HTMLElement>(null);

  // The mobile drawer mounts on demand. Open long lists at the active lesson.
  React.useLayoutEffect(() => {
    if (collapsed) return;
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !current) return;
    const row = current.getBoundingClientRect();
    const viewport = list.getBoundingClientRect();
    if (row.top < viewport.top || row.bottom > viewport.bottom) {
      list.scrollTop += row.top - viewport.top - (viewport.height - row.height) / 2;
    }
  }, [collapsed, selectedLessonId]);

  const { totalLessons, completedLessons } = useMemo(() => {
    let total = 0;
    courseStructure?.forEach((m) => {
      total += m.lessons?.filter((l) => !l.submoduleId).length ?? 0;
      total += m.submodules?.reduce(
        (acc, sm) => acc + (sm.lessons?.length ?? 0),
        0,
      ) ?? 0;
    });
    return {
      totalLessons: total,
      completedLessons: userProgress?.completedLessons ?? 0,
    };
  }, [courseStructure, userProgress?.completedLessons]);

  const isLessonCompleted = (lessonId: string): boolean =>
    !!userProgress?.progress?.some((p) => p.lessonId === lessonId && p.isCompleted);

  const overallPct =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  let runningLessonNo = 0;

  const renderLessonRow = (lesson: Lesson) => {
    runningLessonNo += 1;
    const completed = isLessonCompleted(lesson.id);
    const current = selectedLessonId === lesson.id;
    const locked = !!lesson.isLocked && !completed;
    return (
      <button
        type="button"
        key={lesson.id}
        className={[
          'cs-row',
          current ? 'cs-row--current' : '',
          completed ? 'cs-row--done' : '',
          locked ? 'cs-row--locked' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => {
          if (!locked) onLessonSelect(lesson.id);
        }}
        aria-current={current ? 'true' : undefined}
        aria-disabled={locked || undefined}
        title={locked ? (t('Finish the previous lesson to unlock this one') as string) : undefined}
      >
        <span className="cs-row__num" aria-hidden>
          {completed ? (
            <Check size={12} strokeWidth={3} />
          ) : locked ? (
            <Lock size={12} strokeWidth={2.5} />
          ) : (
            pad2(runningLessonNo)
          )}
        </span>
        <span className="cs-row__body">
          <span className="cs-row__title">
            {lesson.title}
            {lesson.isPremium && <span className="cs-row__premium" aria-label="Premium">★</span>}
          </span>
          {Boolean(lesson.lessonType || lesson.duration) && (
            <span className="cs-row__meta">
              {lesson.lessonType && TYPE_ICON[lesson.lessonType]}
              {lesson.lessonType && <span>{t(TYPE_LABEL[lesson.lessonType])}</span>}
              {lesson.lessonType && lesson.duration ? <span aria-hidden>·</span> : null}
              {lesson.duration ? <span>{formatDuration(lesson.duration)}</span> : null}
            </span>
          )}
        </span>
        {completed && <span className="tc-visually-hidden">{t('Completed')}</span>}
        {locked && <span className="tc-visually-hidden">{t('Locked')}</span>}
      </button>
    );
  };

  return (
    <>
      {/* Stays mounted when folded so the slot can clip it as it closes;
          `is-hidden` takes it out of view and focus once folded. */}
      <div className={`course-sidebar${collapsed ? ' is-hidden' : ''}`} aria-hidden={collapsed || undefined}>
        {/* Header */}
        <header className="cs-header">
          <div className="cs-header__eyebrow">
            {courseLabel ? `${t('Course')} · ${courseLabel}` : t('Course')}
          </div>
          <div className="cs-header__title-row">
            {backTo && (
              <Link
                to={backTo.to}
                className="cs-header__back"
                aria-label={backTo.label}
                title={backTo.label}
              >
                <ArrowLeft size={16} aria-hidden />
              </Link>
            )}
            <h2 className="cs-header__title">{t('Course Content')}</h2>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="cs-header__close"
              aria-label={t('Collapse course sidebar') as string}
              title={t('Collapse course sidebar') as string}
            >
              <X size={16} aria-hidden />
            </button>
          </div>

          <ProgressBar
            value={overallPct}
            label={`${completedLessons} / ${totalLessons} ${t('lessons')}`}
          />
        </header>

        {/* Modules — all always-expanded */}
        <nav ref={listRef} className="cs-toc" aria-label={t('Course modules') as string}>
          {courseStructure?.map((module, moduleIndex) => {
            const mentor = firstNameOf(module);
            const directLessonCount = module.lessons?.filter((l) => !l.submoduleId).length ?? 0;
            const subLessonCount =
              module.submodules?.reduce((acc, sm) => acc + (sm.lessons?.length ?? 0), 0) ?? 0;
            const totalForModule = directLessonCount + subLessonCount;
            return (
              <section className="cs-module" key={module.id ?? moduleIndex}>
                <header className="cs-module__head">
                  <div className="cs-module__eyebrow">
                    {t('Module')} {pad2(moduleIndex + 1)}
                  </div>
                  <h3 className="cs-module__title">
                    {module.title || `Module ${moduleIndex + 1}`}
                  </h3>
                  <div className="cs-module__meta">
                    {mentor && <em>{mentor}</em>}
                    {mentor && (totalForModule > 0 || module.estimatedDuration) && <span aria-hidden> · </span>}
                    {totalForModule > 0 && <span>{totalForModule} {t('lessons')}</span>}
                    {module.estimatedDuration ? (
                      <>
                        <span aria-hidden> · </span>
                        <span>{formatDuration(module.estimatedDuration)}</span>
                      </>
                    ) : null}
                  </div>
                </header>

                <div className="cs-module__rows">
                  {module.lessons
                    ?.filter((l) => !l.submoduleId)
                    .map((lesson) => renderLessonRow(lesson))}

                  {module.submodules?.map((submodule) => (
                    <div className="cs-submodule" key={submodule.id}>
                      <div className="cs-submodule__title">{submodule.title}</div>
                      <div className="cs-submodule__rows">
                        {submodule.lessons?.map((lesson) => renderLessonRow(lesson))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </nav>
      </div>
    </>
  );
};

export default CourseSidebar;
