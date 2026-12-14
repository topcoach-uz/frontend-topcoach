import SatTargetScore from "./SatTargetScore";
import SatPreviousScore from "./SatPreviousScore";
import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronRight, Flag, Flame, Play, Plus, Timer } from "lucide-react";
import { message } from "antd";
import { useLazyFilterSatQuestionsQuery } from "src/app/services/sat-prep";
import { useGetSatProgressQuery, type SkillMastery } from "src/app/services/sat-prep/local-progress";
import { useGetMarkedQuestionsQuery } from "src/app/services/sat-prep/library";
import { useGetSatStudyGoalQuery } from "src/app/services/sat-prep/study-goal";
import {
  baselineDate,
  baselineTotal,
  continueAction,
  didToday,
  reviewedToday,
  scoreBreakdown,
  sectionTrend,
  currentWeek,
  streakState,
  weakestSkills,
} from "./sat-overview-model";
import { answeredCount, findResumableRun, startTest } from "./satRunState";
import { MOCK_TESTS } from "./sat-mock-catalog";
import { useStudentProfile } from "src/hooks/useStudentHub";
import { useGetAdmissionsProfileQuery } from "src/app/services/admissionsProfileApi";
import { ErrorState, Spinner } from "src/components/student-hub/ui";
import { SatxHeaderActions } from "src/components/sat-prep/satx/SatxHeader";
import { Card, IconTile, Meter, Ring, ScoreGauge, accuracyTone, rise } from "src/components/sat-prep/satx/primitives";

const BASE = "/student-hub/sat-prep";
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const SatDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useGetSatProgressQuery();
  const { data: marked = [] } = useGetMarkedQuestionsQuery();
  const [getQuestions, { isFetching }] = useLazyFilterSatQuestionsQuery();
  const [startingSkill, setStartingSkill] = React.useState<string | null>(null);
  const { data: goal } = useGetSatStudyGoalQuery();
  const [resumable] = React.useState(() => findResumableRun());
  const [previousOpen, setPreviousOpen] = React.useState(false);
  const mockSessions = data?.mockSessions ?? [];
  const score = scoreBreakdown(mockSessions);
  // The SAT the student reported in their Academic profile (official score).
  const { profile } = useStudentProfile();
  // Onboarding stores the SAT on the admissions profile instead; students who
  // only filled that in used to see no score here at all.
  const { data: admissions } = useGetAdmissionsProfileQuery();
  const reported = profileSatScore(profile?.academicProfile?.testScores?.sat, admissions?.satScore);
  // Headline: latest mock estimate; until both mocks exist, the profile score.
  const headline = score.total ?? reported?.total ?? null;
  const fromProfile = score.total == null && reported?.total != null;
  const target = goal?.targetScore ?? null;
  const allSessions = [...(data?.recentSessions ?? []), ...mockSessions, ...(data?.packSessions ?? [])];
  const streak = streakState({
    count: data?.streak.count ?? 0,
    lastPracticeDate: data?.streak.lastPracticeDate ?? null,
    sessions: allSessions,
  });
  const skills = weakestSkills(data?.masteryRows ?? []);
  const focus = skills[0];
  const next = continueAction({
    resume: resumable ? { answered: answeredCount(resumable.run), total: resumable.total } : null,
    hasScore: score.total != null,
    mockCount: mockSessions.length,
    focusSkill: focus?.skill ?? null,
  });

  const startPractice = async (skill: SkillMastery | undefined = focus) => {
    if (!skill) {
      navigate(`${BASE}/practice`);
      return;
    }
    setStartingSkill(skill.skill);
    try {
      const result = await getQuestions({
        section: skill.section,
        skill: skill.skill,
        limit: 10,
        order: "random",
      }).unwrap();
      if (!result.items.length) {
        message.info("No questions available for this skill. Choose another topic.");
        navigate(`${BASE}/practice`);
        return;
      }
      startTest(result.items, { title: `${skill.skill} practice`, section: skill.section, mode: "practice" });
      navigate(`${BASE}/runner`);
    } catch {
      message.error("Could not start practice. Please try again.");
    } finally {
      setStartingSkill(null);
    }
  };
  const runContinue = () => {
    if (next.kind === "resume") navigate(`${BASE}/runner`);
    else if (next.kind === "practice") void startPractice();
    else navigate(`${BASE}/mock-tests`);
  };

  const headerActions = (
    <SatxHeaderActions>
      <Link className="satx-btn satx-btn--outline" to={`${BASE}/mock-tests`}>
        <Timer size={16} aria-hidden /> Take a mock
      </Link>
      <Link className="satx-btn satx-btn--primary" to={`${BASE}/practice`}>
        <Play size={14} fill="currentColor" aria-hidden /> Start practice
      </Link>
    </SatxHeaderActions>
  );

  if (isLoading)
    return (
      <>
        {headerActions}
        <div className="satx-state" role="status">
          <Spinner />
          Loading your SAT progress…
        </div>
      </>
    );
  if (isError)
    return (
      <>
        {headerActions}
        <ErrorState
          title="We couldn’t load your progress"
          description="Check your connection and try again."
          onRetry={() => refetch()}
        />
      </>
    );

  const baseline = baselineTotal(mockSessions);
  const since = baselineDate(mockSessions);
  const totalDelta = score.total != null && baseline != null && since ? score.total - baseline : null;
  const mathTrend = sectionTrend(mockSessions, "math");
  const rwTrend = sectionTrend(mockSessions, "reading-writing");
  const sections = [
    { key: "math", label: "Math", value: score.math?.estimatedScore ?? reported?.math ?? null, delta: score.math ? mathTrend.delta : null },
    {
      key: "rw",
      label: "Reading & Writing",
      value: score.reading?.estimatedScore ?? reported?.readingWriting ?? null,
      delta: score.reading ? rwTrend.delta : null,
    },
  ];
  const week = currentWeek(allSessions.map((s) => s.completedAt).concat(data?.streak.lastPracticeDate ?? []));
  const weekDays = week.filter((d) => d.practised).length;
  const uniqueMocks = new Set(mockSessions.map((s) => s.mockId).filter(Boolean)).size;

  const cta =
    next.kind === "practice" && focus
      ? { label: `Practise ${focus.skill}`, title: "Your weakest skill", detail: `${focus.pct}% accuracy · up to 10 questions` }
      : next.kind === "resume"
        ? { label: next.label, title: resumable?.title ?? "Your test", detail: next.detail }
        : { label: next.label, title: next.detail, detail: next.kind === "first-mock" ? "Timed Math or Reading & Writing" : "Timed like test day" };

  const steps = [
    {
      key: "practice",
      done: didToday(allSessions, "practice"),
      title: focus ? `Recover points from ${focus.skill}` : "Choose a practice topic",
      meta: focus ? `${focus.pct}% accuracy · 10 questions` : "Math or Reading & Writing",
      action: (primary: boolean) => (
        <button
          type="button"
          className={`satx-btn satx-btn--sm ${primary ? "satx-btn--primary" : "satx-btn--outline"}`}
          disabled={isFetching}
          onClick={() => void startPractice()}
        >
          {startingSkill && startingSkill === focus?.skill ? "Preparing…" : "Practice"}
        </button>
      ),
    },
    {
      key: "review",
      done: reviewedToday(),
      title: marked.length ? `Review ${marked.length} saved question${marked.length === 1 ? "" : "s"}` : "Revisit your saved questions",
      meta: marked.length ? "Check your reasoning and the explanations" : "Flag questions during practice",
      action: (primary: boolean) => (
        <Link className={`satx-btn satx-btn--sm ${primary ? "satx-btn--primary" : "satx-btn--outline"}`} to={`${BASE}/library?tab=marked`}>
          Review
        </Link>
      ),
    },
    {
      key: "timed",
      done: didToday(allSessions, "mock"),
      title: "Practise under SAT timing",
      meta: "Timed Math or Reading & Writing section",
      action: (primary: boolean) => (
        <Link className={`satx-btn satx-btn--sm ${primary ? "satx-btn--primary" : "satx-btn--outline"}`} to={`${BASE}/mock-tests`}>
          Choose mock
        </Link>
      ),
    },
    // Nothing saved means nothing to review: leave the step out rather than
    // show a plan that can never be finished.
  ].filter((s) => s.key !== "review" || marked.length > 0);
  const doneCount = steps.filter((s) => s.done).length;
  const currentStep = steps.find((s) => !s.done)?.key;

  return (
    <div className="satx-page satx-overview">
      {headerActions}

      {resumable && (
        <Card className="satx-resume" style={rise(0)}>
          <IconTile size="lg">
            <Timer size={20} aria-hidden />
          </IconTile>
          <div className="satx-resume__text">
            <strong>Resume {resumable.title}</strong>
            <span>
              {answeredCount(resumable.run)} of {resumable.total} answered
            </span>
          </div>
          <Meter
            className="satx-resume__meter"
            value={resumable.total ? answeredCount(resumable.run) / resumable.total : 0}
            tone="amber"
            label={`${answeredCount(resumable.run)} of ${resumable.total} answered`}
          />
          <button type="button" className="satx-btn satx-btn--primary" onClick={() => navigate(`${BASE}/runner`)}>
            Resume <span className="satx-hide-phone">test</span> <ArrowRight size={16} aria-hidden />
          </button>
        </Card>
      )}

      <div className="satx-grid satx-grid--main">
        <div className="satx-col">
          <Card className="satx-score" style={rise(1)} aria-label="Your SAT score">
            <div className="satx-score__gauge">
              <ScoreGauge value={headline} target={target} caption={fromProfile ? "Previous SAT" : "Estimated score"} />
              {headline == null ? (
                <div className="satx-score__empty">
                  <p>Add a SAT you’ve taken, or take a mock to estimate one.</p>
                  <button type="button" className="satx-btn satx-btn--outline satx-btn--sm" onClick={() => setPreviousOpen(true)}>
                    <Plus size={15} aria-hidden /> Add previous score
                  </button>
                </div>
              ) : (
                <div className="satx-score__meta">
                  {totalDelta != null && totalDelta !== 0 && (
                    <span className={`satx-pill ${totalDelta > 0 ? "satx-pill--ok" : "satx-pill--danger"}`}>
                      {totalDelta > 0 ? "↑" : "↓"} {Math.abs(totalDelta)} since {fmtDay(since!)}
                    </span>
                  )}
                  <button
                    type="button"
                    className="satx-chip satx-chip--sm"
                    aria-label={reported?.total != null ? `Edit previous SAT score (${reported.total})` : "Add previous SAT score"}
                    onClick={() => setPreviousOpen(true)}
                  >
                    {reported?.total != null ? (
                      <>
                        {fromProfile ? "Official score" : `Previous SAT ${reported.total}`} · <b>Edit</b>
                      </>
                    ) : (
                      <>
                        <Plus size={13} aria-hidden /> Add previous SAT
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
            <span className="satx-score__divider" aria-hidden />
            <div className="satx-score__details">
              <SatTargetScore score={headline} />
              <div className="satx-score__sections">
                {sections.map((s) => (
                  <div className="satx-section" key={s.key}>
                    <div className="satx-section__head">
                      <span>{s.label}</span>
                      {s.delta != null && s.delta !== 0 && (
                        <b className={s.delta > 0 ? "is-up" : "is-down"}>
                          {s.delta > 0 ? "↑" : "↓"} {Math.abs(s.delta)}
                        </b>
                      )}
                    </div>
                    <div className="satx-section__value">
                      <strong className={s.value == null ? "is-empty" : undefined}>{s.value ?? "—"}</strong>
                      <small>/ 800</small>
                    </div>
                    <Meter value={s.value != null ? s.value / 800 : 0} size="sm" label={`${s.label} ${s.value ?? "no score"} of 800`} />
                  </div>
                ))}
              </div>
              <div className="satx-score__cta">
                <button
                  type="button"
                  className="satx-btn satx-btn--primary satx-btn--lg"
                  disabled={isFetching}
                  onClick={runContinue}
                >
                  {next.kind === "practice" && startingSkill != null && startingSkill === focus?.skill ? "Preparing practice…" : cta.label}
                  <ArrowRight size={17} aria-hidden />
                </button>
                <p>
                  <span>{cta.title}</span>
                  <small>{cta.detail}</small>
                </p>
              </div>
            </div>
          </Card>
        </div>

        <Card className="satx-plan" style={rise(2)} aria-labelledby="satx-plan-title">
          <div className="satx-card-head">
            <h2 id="satx-plan-title">Today’s plan</h2>
            <span className="satx-muted">
              {doneCount} of {steps.length} done
            </span>
          </div>
          <Meter value={doneCount / steps.length} label={`${doneCount} of ${steps.length} steps done today`} />
          <ol className="satx-steps">
            {steps.map((step, i) => {
              const state = step.done ? "done" : step.key === currentStep ? "now" : "todo";
              return (
                <li key={step.key} className={`satx-step is-${state}`}>
                  <span className="satx-step__marker" aria-hidden>
                    {step.done ? <Check size={14} strokeWidth={2.6} /> : i + 1}
                  </span>
                  <div className="satx-step__text">
                    <strong>{step.title}</strong>
                    <span>{step.done ? "Done today" : step.meta}</span>
                  </div>
                  {!step.done && step.action(state === "now")}
                </li>
              );
            })}
          </ol>
        </Card>
      </div>

      <div className="satx-grid satx-grid--main">
        <Card className="satx-focus" style={rise(3)} aria-labelledby="satx-focus-title">
          <div className="satx-card-head">
            <h2 id="satx-focus-title">
              Where to focus next {skills.length > 0 && <small>Your {Math.min(3, skills.length)} weakest skills</small>}
            </h2>
            <Link className="satx-link" to={`${BASE}/review`}>
              All progress <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
          {skills.length ? (
            <div className="satx-focus__grid">
              {skills.slice(0, 3).map((skill) => (
                <div className="satx-focus__item" key={`${skill.section}-${skill.skill}`}>
                  <Ring pct={skill.pct} tone={accuracyTone(skill.pct)} label={`${skill.skill}: ${skill.pct}% accuracy`} />
                  <div className="satx-focus__text">
                    <strong>{skill.skill}</strong>
                    <span>{skill.domain}</span>
                    <button
                      type="button"
                      className="satx-link"
                      disabled={isFetching}
                      onClick={() => void startPractice(skill)}
                    >
                      {startingSkill === skill.skill ? "Preparing…" : "Practice"} <ArrowRight size={14} aria-hidden />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="satx-empty">Complete a practice set to see which skills to focus on.</p>
          )}
        </Card>

        <Card className="satx-activity" style={rise(4)} aria-label="Your activity">
          <div className="satx-activity__head">
            <Flame size={18} aria-hidden className="satx-brand-icon" />
            <strong>
              {streak.count}-day streak
            </strong>
            <span
              className={`satx-pill ${streak.doneToday ? "satx-pill--ok" : streak.atRisk || !streak.count ? "satx-pill--warn" : ""}`}
            >
              {streak.doneToday ? "You practised today" : streak.count ? "Practise today to keep it" : "Practise today to start one"}
            </span>
          </div>
          <div className="satx-week__head">
            <span>This week</span>
            <span>
              <b>{weekDays}</b> of 7 days
            </span>
          </div>
          <ol className="satx-week" aria-label="Practice this week, Monday to Sunday">
            {week.map((day) => {
              const state = day.practised ? "practised" : day.future ? "upcoming" : day.today ? "not yet today" : "no practice";
              return (
                <li
                  key={day.key}
                  className={`${day.practised ? "is-on" : ""}${day.today ? " is-today" : ""}${day.future ? " is-future" : ""}`}
                  title={`${day.long}: ${state}`}
                >
                  <span className="satx-week__day" aria-hidden>
                    {day.short}
                  </span>
                  <i aria-hidden>{day.practised ? <Check size={14} strokeWidth={2.8} /> : day.date}</i>
                  <span className="satx-sr">
                    {day.long}: {state}
                  </span>
                </li>
              );
            })}
          </ol>
          <Link className="satx-activity__row" to={`${BASE}/library?tab=marked`}>
            <IconTile size="sm">
              <Flag size={15} aria-hidden />
            </IconTile>
            <span>Saved questions</span>
            <strong>{marked.length}</strong>
            <ChevronRight size={16} aria-hidden />
          </Link>
          <Link className="satx-activity__row" to={`${BASE}/mock-tests`}>
            <IconTile size="sm">
              <Timer size={15} aria-hidden />
            </IconTile>
            <span>Section mocks</span>
            <strong>
              {uniqueMocks} <small>/ {MOCK_TESTS.length} done</small>
            </strong>
            <ChevronRight size={16} aria-hidden />
          </Link>
        </Card>
      </div>
      <SatPreviousScore
        open={previousOpen}
        onClose={() => setPreviousOpen(false)}
        reported={reported}
        removable={profileSatScore(profile?.academicProfile?.testScores?.sat)?.total != null}
      />
    </div>
  );
};
export default SatDashboardPage;

/** Valid SAT numbers from the profile (sections 200–800, total 400–1600). */
function profileSatScore(
  sat?: { math?: number | string; readingWriting?: number | string; total?: number | string },
  onboardingTotal?: number | string | null,
) {
  // Form inputs can persist numbers as strings ("1450"), so coerce first.
  const inRange = (value: unknown, min: number, max: number) => {
    const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
  };
  const math = inRange(sat?.math, 200, 800);
  const readingWriting = inRange(sat?.readingWriting, 200, 800);
  const total =
    inRange(sat?.total, 400, 1600) ??
    (math != null && readingWriting != null ? math + readingWriting : undefined) ??
    inRange(onboardingTotal, 400, 1600);
  return math == null && readingWriting == null && total == null ? null : { math, readingWriting, total };
}
