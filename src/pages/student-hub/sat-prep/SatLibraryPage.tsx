/**
 * Library — lessons, practice sets, saved questions and vocabulary.
 * Desktop: a left navigation card (shortcuts, subject, modules with their
 * topics) next to the collection. Phones: the navigation collapses into a
 * subject switch, a module picker and a "Recently opened" toggle.
 *
 * Vocabulary and marked questions are backend-backed (sat_vocabulary,
 * sat_marked_questions tables).
 */

import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  useGetCourseStructureQuery,
  useGetUserProgressQuery,
  useGetEnrollmentStatusQuery,
  type CourseLessonDto,
  useUpdateLessonProgressMutation,
} from "src/app/services/courses";
import { message } from "antd";
import {
  ArrowRight,
  BookmarkCheck,
  BookOpen,
  Calculator,
  Check,
  Clock,
  FileText,
  Flag,
  Folder,
  GraduationCap,
  Library,
  Search,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { EmptyState, ErrorState, Spinner, ViewTabs } from "src/components/student-hub/ui";
import { useSatSkillCountsQuery } from "src/app/services/sat-prep";
import SatHtml from "src/components/sat-prep/SatHtml";
import { ConfirmDialog, RunnerModal } from "src/components/sat-prep/RunnerModal";
import { Card, IconTile, Meter, rise } from "src/components/sat-prep/satx/primitives";
import { markReviewedToday } from "./sat-overview-model";
import {
  useClearVocabularyMutation,
  useGetMarkedQuestionsQuery,
  useGetVocabularyQuery,
  useRemoveVocabularyMutation,
  useUnmarkQuestionMutation,
  type MarkedQuestion,
} from "src/app/services/sat-prep/library";
import "./sat-library.scss";
import SatTextLessonReader from "./SatTextLessonReader";

// Illustrative equations from the approved design, not course-progress data.
const LESSON_EXAMPLES: Record<string, string> = {
  "linear equations in one variable": "3x + 5 = 20",
  "linear equations": "3x + 5 = 20",
  "solving linear equations": "3x + 5 = 20",
  "variables on both sides": "5x − 4 = 2x + 11",
  "slope and intercept": "y = 2x + 1",
  "writing linear models": "C = 5h + 20",
  "linear equations in two variables": "ax + by = c",
  "two variables": "ax + by = c",
  "systems of linear equations": "x + y = 12",
  "systems of equations": "x + y = 12",
  "systems by substitution": "x + y = 12",
  "linear inequalities": "2x + 3 > 11",
};
type Tab = "lessons" | "practice" | "vocabulary" | "marked";
type Subject = "math" | "reading-writing";
const SUBJECT_LABEL: Record<Subject, string> = { math: "Math", "reading-writing": "Reading & Writing" };

/** Which SAT section a course module belongs to, from its title (null when unclear). */
function subjectOf(title: string | undefined): Subject | null {
  if (!title) return null;
  if (
    /algebra|math|geometry|trigonometr|problem.solving|data analysis|statistic|desmos|function|equation|inequalit/i.test(
      title,
    )
  )
    return "math";
  if (
    /reading|writing|craft|structure|information and ideas|expression of ideas|convention|grammar|vocabular|punctuation|transition/i.test(
      title,
    )
  )
    return "reading-writing";
  return null;
}

const lessonTime = (l: CourseLessonDto) => {
  if (l.lessonType === "text") return l.duration ? `${l.duration} min read` : "Text lesson";
  if (l.lessonType === "video") return l.duration ? `${l.duration} min video` : "Video lesson";
  return l.duration ? `${l.duration} min` : "Lesson";
};

const SatLibraryPage: React.FC = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (
    ["lessons", "practice", "vocabulary", "marked"].includes(params.get("tab") ?? "") ? params.get("tab") : "lessons"
  ) as Tab;
  const [recordOpen] = useUpdateLessonProgressMutation();
  const [topic, setTopic] = useState<string | null>(null);
  const [bankDomain, setBankDomain] = useState<string | null>(null);
  const [recentOnly, setRecentOnly] = useState(false);
  const [subtopic, setSubtopic] = useState("all");
  const [search, setSearch] = useState("");
  const [subjectChoice, setSubjectChoice] = useState<Subject | null>(null);
  const [textLesson, setTextLesson] = useState<CourseLessonDto | null>(null);
  const {
    data: enrollment,
    isLoading: enrollmentLoading,
    isError: enrollmentError,
    refetch: refetchEnrollment,
  } = useGetEnrollmentStatusQuery("sat", { skip: tab !== "lessons" });
  const canLoadLessons = enrollment?.isEnrolled === true && enrollment.canAccessLearning === true;
  const skipLessons = tab !== "lessons" || !canLoadLessons;
  const { data: modules = [], isLoading, isError, refetch } = useGetCourseStructureQuery("sat", { skip: skipLessons });
  const {
    data: bankSkills = [],
    isLoading: skillsLoading,
    isError: skillsError,
    refetch: refetchSkills,
  } = useSatSkillCountsQuery();
  const { data: progress } = useGetUserProgressQuery("sat", { skip: skipLessons });
  const { data: vocab = [] } = useGetVocabularyQuery();
  const { data: marked = [] } = useGetMarkedQuestionsQuery();
  const activeModules = modules.filter((m) => m.isActive);
  const lessons = activeModules.flatMap((m) =>
    [...m.lessons, ...m.submodules.filter((s) => s.isActive).flatMap((s) => s.lessons)]
      .filter((l) => l.isActive)
      .map((l) => ({
        ...l,
        topic: m.id,
        topicTitle: m.submodules.find((s) => s.id === l.submoduleId)?.title ?? m.title,
      })),
  );
  const activeTopic = topic ?? modules.find((m) => lessons.some((l) => l.topic === m.id))?.id ?? "all";
  const selected = modules.find((m) => m.id === activeTopic);
  const subtopics = selected?.submodules.filter((s) => s.isActive) ?? [];
  const isDone = (lessonId: string) => !!progress?.progress.find((p) => p.lessonId === lessonId)?.isCompleted;
  const visible = lessons.filter(
    (l) =>
      (activeTopic === "all" || l.topic === activeTopic) &&
      (subtopic === "all" || l.submoduleId === subtopic) &&
      (!recentOnly || progress?.progress.some((p) => p.lessonId === l.id && p.lastWatchedAt)) &&
      `${l.title} ${l.description ?? ""}`.toLowerCase().includes(search.toLowerCase()),
  );
  const bankDomains = useMemo(() => {
    const grouped = new Map<string, { key: string; section: string; domain: string; count: number }>();
    bankSkills.forEach((s) => {
      const key = `${s.section}/${s.domain}`;
      const existing = grouped.get(key);
      if (existing) existing.count += s.count;
      else grouped.set(key, { key, section: s.section, domain: s.domain, count: s.count });
    });
    return Array.from(grouped.values());
  }, [bankSkills]);
  const practiceDomainTitle = bankDomains.find((d) => d.key === bankDomain)?.domain ?? selected?.title ?? "All topics";
  const practiceTopics = useMemo(() => {
    const grouped = new Map<string, { section: string; domain: string; skill: string; count: number }>();
    bankSkills.forEach((s) => {
      const key = `${s.section}/${s.domain}/${s.skill}`;
      const existing = grouped.get(key);
      if (existing) existing.count += s.count;
      else grouped.set(key, { section: s.section, domain: s.domain, skill: s.skill, count: s.count });
    });
    return Array.from(grouped.values()).filter(
      (s) =>
        s.count > 0 &&
        (bankDomain
          ? `${s.section}/${s.domain}` === bankDomain
          : activeTopic === "all" || s.domain.toLowerCase() === selected?.title.toLowerCase()) &&
        `${s.skill} ${s.domain}`.toLowerCase().includes(search.toLowerCase()),
    );
  }, [bankSkills, bankDomain, activeTopic, selected?.title, search]);
  const openLesson = (lesson: CourseLessonDto) => {
    if (lesson.lessonType === "text") {
      setTextLesson(lesson);
      void recordOpen({ lessonId: lesson.id, courseName: "sat", data: {} })
        .unwrap()
        .catch(() => {
          message.error("The lesson is open, but reading history could not be saved.");
        });
      return;
    }
    const id = lesson.id;
    localStorage.setItem("topcoach-selected-lesson-sat", id);
    localStorage.setItem("topcoach-last-viewed-lesson-sat", JSON.stringify({ id, ts: Date.now() }));
    navigate("/learning?course=sat");
  };
  const allCount = tab === "practice" ? bankSkills.reduce((n, s) => n + s.count, 0) : lessons.length;
  const resetToAll = () => {
    setTopic("all");
    setBankDomain(null);
    setSubtopic("all");
    setRecentOnly(false);
    setParams({ tab: tab === "practice" ? "practice" : "lessons" });
  };
  const chooseModule = (id: string) => {
    setTopic(id);
    setSubtopic("all");
    setRecentOnly(false);
    setParams({ tab: "lessons" });
  };
  const showRecent = () => {
    setTopic("all");
    setSubtopic("all");
    setRecentOnly(true);
    setParams({ tab: "lessons" });
  };

  // Subject switch: only when the collection really spans both sections.
  const navItems: { key: string; title: string; count: number; subject: Subject | null }[] =
    tab === "practice"
      ? bankDomains.map((d) => ({
          key: d.key,
          title: d.domain,
          count: d.count,
          subject: (d.section === "math" ? "math" : "reading-writing") as Subject,
        }))
      : activeModules.map((m) => ({
          key: m.id,
          title: m.title,
          count: lessons.filter((l) => l.topic === m.id).length,
          subject: subjectOf(m.title),
        }));
  const hasBoth = navItems.some((n) => n.subject === "math") && navItems.some((n) => n.subject === "reading-writing");
  const activeNavKey = tab === "practice" ? bankDomain : recentOnly ? null : activeTopic;
  const activeItem = navItems.find((n) => n.key === activeNavKey);
  const subject: Subject = subjectChoice ?? activeItem?.subject ?? "math";
  const shownNav = hasBoth ? navItems.filter((n) => n.subject == null || n.subject === subject) : navItems;
  const pickNav = (key: string) => (tab === "practice" ? setBankDomain(key) : chooseModule(key));
  const pickSubject = (next: Subject) => {
    setSubjectChoice(next);
    const first = navItems.find((n) => n.subject === next);
    // A module/domain of the other subject is open: move to this subject's first one.
    // In the "all" view, stay there; the list is filtered by subject.
    if (first && activeItem?.subject && activeItem.subject !== next) pickNav(first.key);
  };

  const moduleLessons = selected ? lessons.filter((l) => l.topic === selected.id) : [];
  const moduleDone = moduleLessons.filter((l) => isDone(l.id)).length;
  const nextLesson = moduleLessons.find((l) => !isDone(l.id));
  const sectionSubject = (section: string): Subject => (section === "math" ? "math" : "reading-writing");
  const shownLessons =
    hasBoth && activeTopic === "all" && !recentOnly
      ? visible.filter((l) => {
          const s = subjectOf(activeModules.find((m) => m.id === l.topic)?.title);
          return s == null || s === subject;
        })
      : visible;
  const shownTopics =
    hasBoth && !bankDomain ? practiceTopics.filter((t) => sectionSubject(t.section) === subject) : practiceTopics;
  const upNextId = shownLessons.find((l) => !isDone(l.id))?.id;
  const selectedSubject = subjectOf(selected?.title);
  const showModuleHeader = tab === "lessons" && canLoadLessons && !recentOnly && activeTopic !== "all" && !!selected;
  const showSimpleHeader = (tab === "lessons" && canLoadLessons && recentOnly) || (tab === "practice" && !!bankDomain);
  const searchable = tab === "lessons" || tab === "practice";
  const allActive = searchable && !recentOnly && (tab === "practice" ? !bankDomain : activeTopic === "all");

  const searchBox = (
    <form role="search" className="satx-search" onSubmit={(e) => e.preventDefault()}>
      <Search size={16} aria-hidden />
      <input
        type="search"
        aria-label="Search collection"
        placeholder={tab === "practice" ? "Search practice topics" : "Search lessons"}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {search && (
        <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
          <X size={14} aria-hidden />
        </button>
      )}
    </form>
  );

  return (
    <div className="satx-page satx-library">
      <div className="satx-grid satx-grid--library">
        <aside className="satx-libnav" aria-label="Library navigation">
          <Card className="satx-libnav__card" style={rise(0)}>
            <nav className="satx-libnav__group" aria-label="Library shortcuts">
              <button type="button" className={`satx-navlink${allActive ? " is-active" : ""}`} onClick={resetToAll}>
                <Library size={16} aria-hidden />
                <span>All resources</span>
                {allCount > 0 && <small>{allCount}</small>}
              </button>
              <button
                type="button"
                className={`satx-navlink${recentOnly && tab === "lessons" ? " is-active" : ""}`}
                onClick={showRecent}
              >
                <Clock size={16} aria-hidden />
                <span>Recently opened</span>
              </button>
              <button
                type="button"
                className={`satx-navlink${tab === "marked" ? " is-active" : ""}`}
                onClick={() => setParams({ tab: "marked" })}
              >
                <Flag size={16} aria-hidden />
                <span>Saved questions</span>
                {marked.length > 0 && <small>{marked.length}</small>}
              </button>
            </nav>
            {searchable && navItems.length > 0 && <hr className="satx-hr" />}
            {searchable && hasBoth && (
              <div className="satx-libnav__subject">
                <span className="satx-label">Subject</span>
                <ViewTabs
                  ariaLabel="Subject"
                  className="satx-seg satx-seg--fill"
                  value={subject}
                  onChange={(key) => pickSubject(key as Subject)}
                  items={[
                    { key: "math", label: "Math" },
                    { key: "reading-writing", label: "R&W" },
                  ]}
                />
              </div>
            )}
            {searchable && navItems.length > 0 && (
              <div className="satx-libnav__group">
                <span className="satx-label">{tab === "practice" ? "Domains" : "Modules"}</span>
                {shownNav.map((n) => {
                  const active = n.key === activeNavKey;
                  const module = tab === "practice" ? undefined : activeModules.find((m) => m.id === n.key);
                  const topics = active && module ? module.submodules.filter((s) => s.isActive) : [];
                  return (
                    <React.Fragment key={n.key}>
                      <button
                        type="button"
                        className={`satx-navlink${active ? " is-active" : ""}`}
                        aria-current={active ? "true" : undefined}
                        onClick={() => pickNav(n.key)}
                      >
                        {tab !== "practice" ? (
                          <Folder size={16} aria-hidden />
                        ) : n.subject === "math" ? (
                          <Calculator size={16} aria-hidden />
                        ) : (
                          <BookOpen size={16} aria-hidden />
                        )}
                        <span>{n.title}</span>
                        <small>{n.count}</small>
                      </button>
                      {topics.length > 0 && (
                        <div className="satx-libnav__topics">
                          {topics.map((t) => {
                            const topicLessons = lessons.filter((l) => l.submoduleId === t.id);
                            const allDone = topicLessons.length > 0 && topicLessons.every((l) => isDone(l.id));
                            return (
                              <button
                                key={t.id}
                                type="button"
                                className={`satx-navlink satx-navlink--sub${subtopic === t.id ? " is-active" : ""}`}
                                aria-pressed={subtopic === t.id}
                                onClick={() => {
                                  setSubtopic(t.id);
                                  setParams({ tab: "lessons" });
                                }}
                              >
                                <span>{t.title}</span>
                                {allDone && (
                                  <Check size={13} strokeWidth={2.6} className="satx-ok-icon" aria-label="Completed" />
                                )}
                                <small>{topicLessons.length}</small>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </Card>
        </aside>

        <div className="satx-col satx-libmain">
          <div className="satx-libbar">
            <ViewTabs
              ariaLabel="Library content"
              className="satx-seg"
              value={tab}
              onChange={(id) => setParams({ tab: id })}
              items={[
                { key: "lessons", label: "Lessons", count: lessons.length || undefined },
                { key: "practice", label: "Practice sets" },
                { key: "marked", label: "Saved", count: marked.length || undefined },
                { key: "vocabulary", label: "Vocabulary", count: vocab.length || undefined },
              ]}
            />
            {searchable && searchBox}
          </div>

          {/* Phones: the navigation card collapses into these controls. */}
          {searchable && (navItems.length > 0 || tab === "lessons") && (
            <div className="satx-libmobile">
              <div className="satx-libmobile__row">
                {hasBoth && (
                  <ViewTabs
                    ariaLabel="Subject"
                    className="satx-seg satx-seg--compact"
                    value={subject}
                    onChange={(key) => pickSubject(key as Subject)}
                    items={[
                      { key: "math", label: "Math" },
                      { key: "reading-writing", label: "R&W" },
                    ]}
                  />
                )}
                {shownNav.length > 0 && (
                  <label className="satx-select">
                    <Folder size={15} aria-hidden />
                    <span className="satx-sr">{tab === "practice" ? "Domain" : "Module"}</span>
                    <select
                      value={activeNavKey ?? ""}
                      onChange={(e) => (e.target.value ? pickNav(e.target.value) : resetToAll())}
                    >
                      <option value="">All {tab === "practice" ? "domains" : "modules"}</option>
                      {shownNav.map((n) => (
                        <option key={n.key} value={n.key}>
                          {n.title} ({n.count})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {tab === "lessons" && (
                  <button
                    type="button"
                    className={`satx-chip${recentOnly ? " is-on" : ""}`}
                    aria-pressed={recentOnly}
                    aria-label="Recently opened"
                    title="Recently opened"
                    onClick={() => (recentOnly ? resetToAll() : showRecent())}
                  >
                    <Clock size={15} aria-hidden />
                  </button>
                )}
              </div>
            </div>
          )}

          {showModuleHeader && selected && (
            <Card className="satx-module" style={rise(1)}>
              <IconTile size="lg">
                <Folder size={20} />
              </IconTile>
              <div className="satx-module__titles">
                <span className="satx-eyebrow">
                  Module{selectedSubject ? ` · ${SUBJECT_LABEL[selectedSubject]}` : ""}
                </span>
                <h2>{selected.title}</h2>
              </div>
              {moduleLessons.length > 0 && (
                <div className="satx-module__progress">
                  <span>
                    {moduleDone} of {moduleLessons.length} lessons done
                  </span>
                  <Meter
                    value={moduleDone / moduleLessons.length}
                    tone={moduleDone === moduleLessons.length ? "ok" : "brand"}
                    label={`${moduleDone} of ${moduleLessons.length} lessons done`}
                  />
                </div>
              )}
              {nextLesson && (
                <button type="button" className="satx-btn satx-btn--primary" onClick={() => openLesson(nextLesson)}>
                  {moduleDone ? "Continue" : "Start"} lesson {moduleLessons.indexOf(nextLesson) + 1}
                  <ArrowRight size={16} aria-hidden />
                </button>
              )}
            </Card>
          )}
          {showSimpleHeader && (
            <div className="satx-collection">
              <h2>{tab === "practice" ? practiceDomainTitle : "Recently opened"}</h2>
              <p>{tab === "practice" ? "Choose a topic to build a 10-question set." : "Pick up where you left off."}</p>
            </div>
          )}

          {tab === "lessons" && !isLoading && !isError && canLoadLessons && subtopics.length > 0 && !recentOnly && (
            <div className="satx-topics" role="group" aria-label="Topics">
              {[
                {
                  key: "all",
                  label: "All topics",
                  count: lessons.filter((l) => activeTopic === "all" || l.topic === activeTopic).length,
                },
                ...subtopics.map((t) => ({
                  key: t.id,
                  label: t.title,
                  count: lessons.filter((l) => l.submoduleId === t.id).length,
                })),
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`satx-chip${subtopic === t.key ? " is-on" : ""}`}
                  aria-pressed={subtopic === t.key}
                  onClick={() => {
                    setSubtopic(t.key);
                    setParams({ tab: "lessons" });
                  }}
                >
                  {t.label}
                  <small>{t.count}</small>
                </button>
              ))}
            </div>
          )}

          {tab === "lessons" ? (
            isLoading || enrollmentLoading ? (
              <div className="satx-state" role="status">
                <Spinner />
                Loading lessons…
              </div>
            ) : enrollmentError ? (
              <ErrorState
                title="We couldn’t check your lesson access"
                description="Check your connection and try again."
                onRetry={() => refetchEnrollment()}
              />
            ) : !canLoadLessons ? (
              <EmptyState
                panel
                icon={GraduationCap}
                title={enrollment?.isEnrolled ? "SAT lesson access is pending" : "SAT lessons require course enrollment"}
                description={
                  enrollment?.isEnrolled
                    ? "Your lessons will be available when your enrollment is approved."
                    : "You can still use practice sets and review your saved questions."
                }
                actions={
                  <button
                    type="button"
                    className="satx-btn satx-btn--outline"
                    onClick={() => setParams({ tab: "practice" })}
                  >
                    Browse practice sets <ArrowRight size={14} aria-hidden />
                  </button>
                }
              />
            ) : isError ? (
              <ErrorState
                title="We couldn’t load your course lessons"
                description="Check your connection and try again."
                onRetry={() => refetch()}
              />
            ) : shownLessons.length ? (
              <>
                <p className="satx-count" aria-live="polite">
                  {shownLessons.length} {shownLessons.length === 1 ? "lesson" : "lessons"}
                </p>
                <div className="satx-cards">
                  {shownLessons.map((l, i) => {
                    const done = isDone(l.id);
                    const upNext = l.id === upNextId;
                    const example = LESSON_EXAMPLES[l.title.trim().toLowerCase()];
                    const video = l.lessonType === "video" || l.lessonType === "live_session";
                    return (
                      <button
                        type="button"
                        className={`satx-lesson${upNext ? " is-next" : ""}`}
                        style={rise(2 + Math.min(i, 8))}
                        key={l.id}
                        onClick={() => openLesson(l)}
                      >
                        <span className="satx-lesson__head">
                          <IconTile tone={done ? "ok" : "brand"}>
                            {video ? <Video size={17} /> : <FileText size={17} />}
                          </IconTile>
                          <span className="satx-lesson__titles">
                            <strong>{l.title}</strong>
                            <span>
                              {/* Numbered within the module, like the "Start lesson N" button. */}
                              Lesson {(moduleLessons.findIndex((item) => item.id === l.id) + 1) || lessons.findIndex((item) => item.id === l.id) + 1} · {l.topicTitle}
                            </span>
                          </span>
                          {done ? (
                            <span className="satx-pill satx-pill--ok">
                              <Check size={12} strokeWidth={2.6} aria-hidden /> Done
                            </span>
                          ) : upNext ? (
                            <span className="satx-pill satx-pill--blush">Up next</span>
                          ) : null}
                        </span>
                        {example && <span className="satx-formula">{example}</span>}
                        <span className="satx-lesson__foot">
                          <span>
                            <Clock size={13} aria-hidden /> {lessonTime(l)}
                          </span>
                          <span className="satx-lesson__go">
                            {done
                              ? video
                                ? "Watch again"
                                : "Read again"
                              : l.lessonType === "text"
                                ? "Read lesson"
                                : "Open lesson"}
                            <ArrowRight size={14} aria-hidden />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <EmptyState
                panel
                icon={search ? Search : recentOnly ? Clock : BookOpen}
                title={
                  search
                    ? "No lessons match your search"
                    : recentOnly
                      ? "Nothing opened yet"
                      : "Your SAT lessons are on the way"
                }
                description={
                  search
                    ? "Try a different word or clear the search."
                    : recentOnly
                      ? "Lessons you open will be listed here so you can pick up where you left off."
                      : "Lessons appear here as soon as they're published. Meanwhile, practise by topic or take a timed mock."
                }
                actions={
                  search ? (
                    <button type="button" className="satx-btn satx-btn--outline" onClick={() => setSearch("")}>
                      Clear search
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="satx-btn satx-btn--primary"
                        onClick={() => setParams({ tab: "practice" })}
                      >
                        Browse practice sets <ArrowRight size={14} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="satx-btn satx-btn--outline"
                        onClick={() => navigate("/student-hub/sat-prep/mock-tests")}
                      >
                        Take a timed mock
                      </button>
                    </>
                  )
                }
              />
            )
          ) : tab === "marked" ? (
            <MarkedTab />
          ) : tab === "vocabulary" ? (
            <VocabularyTab />
          ) : skillsLoading ? (
            <div className="satx-state" role="status">
              <Spinner />
              Loading practice topics…
            </div>
          ) : skillsError ? (
            <ErrorState
              title="Couldn’t load practice topics"
              description="Check your connection and try again."
              onRetry={() => refetchSkills()}
            />
          ) : (
            <>
              {shownTopics.length ? (
                <>
                  <p className="satx-count" aria-live="polite">
                    {shownTopics.length} {shownTopics.length === 1 ? "topic" : "topics"}
                  </p>
                  <div className="satx-cards">
                    {shownTopics.map((t, i) => (
                      <button
                        type="button"
                        key={`${t.section}/${t.domain}/${t.skill}`}
                        className="satx-lesson"
                        style={rise(2 + Math.min(i, 8))}
                        onClick={() =>
                          navigate(
                            `/student-hub/sat-prep/practice?${new URLSearchParams({ section: t.section, domain: t.domain, skill: t.skill, count: "10" })}`,
                          )
                        }
                      >
                        <span className="satx-lesson__head">
                          <IconTile>{t.section === "math" ? <Calculator size={17} /> : <BookOpen size={17} />}</IconTile>
                          <span className="satx-lesson__titles">
                            <strong>{t.skill}</strong>
                            <span>
                              {t.section === "math" ? "Math" : "Reading & Writing"} · {t.domain}
                            </span>
                          </span>
                        </span>
                        <span className="satx-lesson__foot">
                          <span>Up to {Math.min(10, t.count)} questions</span>
                          <span className="satx-lesson__go">
                            Build set <ArrowRight size={14} aria-hidden />
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <EmptyState
                  panel
                  icon={Search}
                  title="No matching practice topics"
                  description="Try another collection or clear your search."
                />
              )}
              <div className="satx-more">
                <button
                  type="button"
                  className="satx-btn satx-btn--outline"
                  onClick={() => navigate("/student-hub/sat-prep/test-packs")}
                >
                  Browse test packs <ArrowRight size={14} aria-hidden />
                </button>
                <button
                  type="button"
                  className="satx-btn satx-btn--outline"
                  onClick={() => navigate("/student-hub/sat-prep/mock-tests")}
                >
                  Timed mock tests <ArrowRight size={14} aria-hidden />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <SatTextLessonReader lesson={textLesson} onClose={() => setTextLesson(null)} />
    </div>
  );
};

// ─── Vocabulary ───────────────────────────────────────────────────────
const VocabularyTab: React.FC = () => {
  const { data: words = [] } = useGetVocabularyQuery();
  const [removeWord] = useRemoveVocabularyMutation();
  const [clearAll] = useClearVocabularyMutation();
  const [search, setSearch] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return words;
    return words.filter((w) => w.word.toLowerCase().includes(q));
  }, [words, search]);

  const onRemove = async (id: string, word: string) => {
    try {
      await removeWord(id).unwrap();
      message.success(`Removed "${word}"`);
    } catch {
      message.error("Could not remove word.");
    }
  };

  const onClear = async () => {
    setConfirmClear(false);
    try {
      const r = await clearAll().unwrap();
      message.success(`Removed ${r.removed} word${r.removed === 1 ? "" : "s"}`);
    } catch {
      message.error("Could not clear vocabulary.");
    }
  };

  if (!words.length) {
    return (
      <EmptyState
        panel
        icon={BookmarkCheck}
        title="No vocabulary saved yet"
        description={
          <>
            During a Reading &amp; Writing test, click <strong>Add vocabulary</strong> at the bottom of the runner to
            save unfamiliar words. They'll show up here so you can review them later.
          </>
        }
      />
    );
  }

  return (
    <Card className="satx-listcard" style={rise(1)}>
      <div className="satx-card-head">
        <h2>{`${words.length} saved ${words.length === 1 ? "word" : "words"}`}</h2>
        <button type="button" className="satx-link satx-link--muted" onClick={() => setConfirmClear(true)}>
          <Trash2 size={14} aria-hidden /> Clear all
        </button>
      </div>
      <form role="search" className="satx-search satx-search--block" onSubmit={(e) => e.preventDefault()}>
        <Search size={16} aria-hidden />
        <input
          type="search"
          aria-label="Search words"
          placeholder="Search words…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
            <X size={14} aria-hidden />
          </button>
        )}
      </form>
      {filtered.length === 0 ? (
        <p className="sat-ws__muted">No words match "{search}".</p>
      ) : (
        <ul className="sat-ws__words">
          {filtered.map((w) => (
            <li key={w.id}>
              <span className="sat-ws__word">{w.word}</span>
              <span className="sat-ws__word-date">{fmtRelative(w.createdAt)}</span>
              <button
                type="button"
                className="sat-ws__icon-btn"
                onClick={() => onRemove(w.id, w.word)}
                aria-label={`Remove ${w.word}`}
                title="Remove"
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={confirmClear}
        onCancel={() => setConfirmClear(false)}
        onConfirm={onClear}
        title="Clear all vocabulary?"
        description={`This will remove all ${words.length} word${words.length === 1 ? "" : "s"} from your library. This cannot be undone.`}
        confirmLabel="Clear all"
        cancelLabel="Keep them"
        destructive
      />
    </Card>
  );
};

// ─── Marked questions ────────────────────────────────────────────────
const MarkedTab: React.FC = () => {
  const navigate = useNavigate();
  const { data: marks = [] } = useGetMarkedQuestionsQuery();
  const [unmark] = useUnmarkQuestionMutation();
  const [open, setOpen] = useState<MarkedQuestion | null>(null);

  const onUnmark = async (questionId: string) => {
    try {
      await unmark(questionId).unwrap();
      message.success("Unmarked.");
    } catch {
      message.error("Could not unmark.");
    }
  };

  if (!marks.length) {
    return (
      <EmptyState
        panel
        icon={Flag}
        title="No marked questions yet"
        description={
          <>
            Tap the <strong>Mark for Review</strong> bookmark on any question while taking a test, and it will appear
            here so you can revisit it later.
          </>
        }
        actions={
          <button
            type="button"
            className="satx-btn satx-btn--outline"
            onClick={() => navigate("/student-hub/sat-prep/practice")}
          >
            Browse practice <ArrowRight size={14} aria-hidden />
          </button>
        }
      />
    );
  }

  return (
    <Card className="satx-listcard" style={rise(1)}>
      <div className="satx-card-head">
        <h2>{`${marks.length} marked question${marks.length === 1 ? "" : "s"}`}</h2>
      </div>
      <ul className="sat-ws__marked">
        {marks.map((m) => {
          const q = m.question;
          const isMath = q?.section === "math";
          return (
            <li key={m.id}>
              <span className="sat-ws__icon-tile">
                {isMath ? <Calculator size={16} aria-hidden /> : <BookOpen size={16} aria-hidden />}
              </span>
              <div className="sat-ws__marked-body">
                <div className="sat-ws__marked-stem">
                  {q ? <SatHtml html={truncateHtml(q.stemHtml, 220)} /> : <span>Question is no longer in the bank.</span>}
                </div>
                <span className="sat-ws__marked-meta">
                  {q ? `${q.domain} · ${capitalize(q.difficulty)}` : "Question removed"} · Marked{" "}
                  {fmtRelative(m.createdAt)}
                </span>
              </div>
              <div className="sat-ws__marked-actions">
                {q && (
                  <button
                    type="button"
                    className="satx-btn satx-btn--outline satx-btn--sm"
                    onClick={() => {
                      markReviewedToday();
                      setOpen(m);
                    }}
                  >
                    Review
                  </button>
                )}
                <button
                  type="button"
                  className="sat-ws__icon-btn"
                  onClick={() => onUnmark(m.questionId)}
                  title="Unmark"
                  aria-label="Unmark"
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Review modal — full question + rationale */}
      <RunnerModal
        open={!!open}
        onClose={() => setOpen(null)}
        eyebrow={
          open?.question
            ? `${open.question.section === "math" ? "Math" : "Reading & Writing"} · ${capitalize(open.question.difficulty)}`
            : "Marked question"
        }
        title={open?.question?.skill ?? "Question review"}
        size="lg"
        footer={
          <>
            {open && (
              <button
                className="rm-btn rm-btn--ghost"
                onClick={() => {
                  onUnmark(open.questionId);
                  setOpen(null);
                }}
              >
                <X size={13} /> Unmark
              </button>
            )}
            <button className="rm-btn rm-btn--primary" onClick={() => setOpen(null)}>
              Done
            </button>
          </>
        }
      >
        {open?.question ? (
          <div className="sat-library__review">
            {open.question.passageHtml && (
              <SatHtml html={open.question.passageHtml} className="sat-library__review-passage" />
            )}
            <SatHtml html={open.question.stemHtml} className="sat-library__review-stem" />
            {open.question.choices && (
              <ul className="sat-library__review-choices">
                {open.question.choices.map((c) => {
                  const correct = open.question?.correctAnswer === c.label;
                  return (
                    <li
                      key={c.label}
                      className={`sat-library__review-choice ${correct ? "sat-library__review-choice--correct" : ""}`}
                    >
                      <span className="sat-library__review-letter">{c.label}</span>
                      <SatHtml html={c.text} />
                    </li>
                  );
                })}
              </ul>
            )}
            {open.question.rationaleHtml && (
              <details className="sat-library__review-rationale" open>
                <summary>Show rationale</summary>
                <SatHtml html={open.question.rationaleHtml} />
              </details>
            )}
          </div>
        ) : null}
      </RunnerModal>
    </Card>
  );
};

// ─── helpers ──────────────────────────────────────────────────────────
const capitalize = (s: string) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

const fmtRelative = (iso: string): string => {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const min = Math.floor((Date.now() - t) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  if (d === 1) return "yesterday";
  if (d < 7) return `${d} days ago`;
  if (d < 30) return `${Math.floor(d / 7)}w ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
};

const truncateHtml = (html: string, max: number): string => {
  if (!html) return "";
  // Strip tags for the truncation budget so we don't snip mid-tag; the
  // returned string is still rendered as HTML by SatHtml.
  const txt = html.replace(/<[^>]+>/g, "").trim();
  if (txt.length <= max) return html;
  // Cheap approximation — find a sentence end near the budget.
  const cutAt = txt.lastIndexOf(" ", max);
  return `${txt.slice(0, cutAt > max - 60 ? cutAt : max)}…`;
};

export default SatLibraryPage;
