/**
 * Mock Tests — your mock progress and score trajectory on top, then every
 * test as one row with its Math and Reading & Writing sections side by side
 * (cards on phones). Attempt data comes from the student's recorded mock
 * sessions; a test in progress offers Resume.
 */

import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { message } from "antd";
import { RunnerModal } from "src/components/sat-prep/RunnerModal";
import { ArrowRight, BookOpen, Calculator, Check, Info, Play, RotateCcw } from "lucide-react";
import { useComposeMockTestMutation } from "src/app/services/sat-prep";
import { useGetSatProgressQuery, type SessionRecord } from "src/app/services/sat-prep/local-progress";
import { ViewTabs } from "src/components/student-hub/ui";
import { SatxHeaderActions } from "src/components/sat-prep/satx/SatxHeader";
import { Card, Meter, TrendChart, rise } from "src/components/sat-prep/satx/primitives";
import { MOCK_TESTS, isMathMock, shortRelease, type MockTest } from "./sat-mock-catalog";
import { mockTimeline, sectionTrend } from "./sat-overview-model";
import { answeredCount, findResumableRun } from "./satRunState";

interface MockAttempt {
  score: number | null;
  correctQ: number;
  totalQ: number;
  lastAt: string;
  attempts: number;
  bestScore: number | null;
}

type Filter = "all" | "math" | "reading-writing";
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

const SatMockTestsPage: React.FC = () => {
  const navigate = useNavigate();
  const [composeMockTest] = useComposeMockTestMutation();
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<Filter>("all");
  const [scoringOpen, setScoringOpen] = useState(false);
  const [resumable] = useState(() => findResumableRun());

  // Mock-mode session aggregates from the backend. Distinguish total
  // attempts (no cap — students can retake any mock) from unique mocks
  // attempted (capped at the catalog size). avg uses each mock's latest
  // attempt so a single bad replay doesn't drag the headline number.
  const { data: progress } = useGetSatProgressQuery();
  const sessions: SessionRecord[] = useMemo(() => progress?.mockSessions ?? [], [progress]);
  const mockProgress = useMemo(() => {
    const mocks = sessions.filter((s) => s.estimatedScore != null);
    if (!mocks.length) return { attempts: 0, uniqueMocks: 0, avgScore: null as number | null };
    // mockSessions is newest-first, so the first row per mockId is the latest.
    const latestById = new Map<string, number>();
    for (const s of mocks) {
      if (s.mockId && !latestById.has(s.mockId)) latestById.set(s.mockId, s.estimatedScore!);
    }
    const latestScores = Array.from(latestById.values());
    const avg = latestScores.length ? Math.round(latestScores.reduce((n, v) => n + v, 0) / latestScores.length) : null;
    return { attempts: mocks.length, uniqueMocks: latestById.size, avgScore: avg };
  }, [sessions]);

  // Per-mockId attempt summary. mockSessions arrives newest-first, so the
  // first row we see for a given mockId is the latest attempt.
  const attemptByMock = useMemo(() => {
    const map = new Map<string, MockAttempt>();
    for (const s of sessions) {
      if (!s.mockId) continue;
      const existing = map.get(s.mockId);
      if (existing) {
        existing.attempts += 1;
        if (s.estimatedScore != null) existing.bestScore = Math.max(existing.bestScore ?? 0, s.estimatedScore);
      } else {
        map.set(s.mockId, {
          score: s.estimatedScore ?? null,
          correctQ: s.correctQ,
          totalQ: s.totalQ,
          lastAt: s.completedAt,
          attempts: 1,
          bestScore: s.estimatedScore ?? null,
        });
      }
    }
    return map;
  }, [sessions]);

  const timeline = useMemo(
    () =>
      mockTimeline(sessions).map((s) => ({
        key: s.id,
        date: s.completedAt,
        section: s.section,
        score: s.estimatedScore!,
      })),
    [sessions],
  );
  const math = sectionTrend(sessions, "math");
  const rw = sectionTrend(sessions, "reading-writing");

  const startTest = async (mock: MockTest) => {
    setLoadingId(mock.id);
    try {
      const isMath = isMathMock(mock);
      const result = await composeMockTest({
        section: isMath ? "math" : "reading-writing",
        totalQuestions: mock.questionCount,
        distribution: mock.difficulty,
        seed: mock.number * 1000 + (isMath ? 1 : 2),
      }).unwrap();
      if (!result.length) {
        message.warning("Could not compose this test.");
        return;
      }
      sessionStorage.setItem("sat-mock-test", JSON.stringify(result));
      sessionStorage.setItem(
        "sat-mock-test-meta",
        JSON.stringify({
          title: mock.title,
          section: isMath ? "math" : "reading-writing",
          durationMin: mock.durationMin,
          mode: "mock",
          mockId: mock.id,
        }),
      );
      navigate("/student-hub/sat-prep/runner");
    } catch {
      message.error("Could not start test.");
    } finally {
      setLoadingId(null);
    }
  };

  const showMath = sectionFilter !== "reading-writing";
  const showRw = sectionFilter !== "math";
  const numbers = Array.from(new Set(MOCK_TESTS.map((m) => m.number)));
  // One clear next step: Resume a mock in progress, otherwise the first mock
  // (in order, among the sections shown) that hasn't been taken yet.
  const resumingMock = resumable?.mode === "mock" ? resumable.mockId : undefined;
  const upNextId = resumingMock
    ? undefined
    : numbers
        .flatMap((n) => MOCK_TESTS.filter((m) => m.number === n && (isMathMock(m) ? showMath : showRw)))
        .find((m) => !attemptByMock.has(m.id))?.id;
  const sample = { math: MOCK_TESTS.find((m) => isMathMock(m))!, rw: MOCK_TESTS.find((m) => !isMathMock(m))! };

  const seriesNote = (trend: ReturnType<typeof sectionTrend>) =>
    trend.delta != null && trend.delta !== 0 ? (
      <b className={trend.delta > 0 ? "is-up" : "is-down"}>
        {trend.delta > 0 ? "↑" : "↓"} {Math.abs(trend.delta)} since {fmtDay(trend.first!.completedAt)}
      </b>
    ) : (
      <small>{trend.count ? `${trend.count} mock${trend.count === 1 ? "" : "s"} so far` : "No mock yet"}</small>
    );

  return (
    <div className="satx-page satx-mocks">
      <SatxHeaderActions phone="hide">
        <button type="button" className="satx-btn satx-btn--outline" onClick={() => setScoringOpen(true)}>
          <Info size={16} aria-hidden /> How scoring works
        </button>
      </SatxHeaderActions>

      <div className="satx-grid satx-grid--mocks">
        <Card className="satx-progress" style={rise(0)} aria-labelledby="satx-progress-title">
          <div className="satx-card-head">
            <h2 id="satx-progress-title">Your mock progress</h2>
            <button type="button" className="satx-link satx-link--muted satx-only-phone" onClick={() => setScoringOpen(true)}>
              <Info size={14} aria-hidden /> Scoring
            </button>
          </div>
          <dl className="satx-metrics">
            <div>
              <dt>{mockProgress.attempts === 1 ? "Attempt" : "Attempts"}</dt>
              <dd>{mockProgress.attempts}</dd>
            </div>
            <div>
              <dt>Average section score</dt>
              <dd className={mockProgress.avgScore == null ? "is-brand is-empty" : "is-brand"}>
                {mockProgress.avgScore ?? "—"}
                <small>/ 800</small>
              </dd>
            </div>
            <div>
              <dt>Mocks taken</dt>
              <dd>
                <Meter
                  className="satx-metrics__meter"
                  value={mockProgress.uniqueMocks / MOCK_TESTS.length}
                  size="sm"
                  label={`${mockProgress.uniqueMocks} of ${MOCK_TESTS.length} mocks taken`}
                />
                {mockProgress.uniqueMocks}
                <small>/ {MOCK_TESTS.length}</small>
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="satx-trajectory" style={rise(1)} aria-labelledby="satx-trajectory-title">
          <div className="satx-trajectory__summary">
            <h2 id="satx-trajectory-title">Score trajectory</h2>
            <div className="satx-series satx-series--math">
              <span className="satx-series__label">
                <i aria-hidden /> Math
              </span>
              <span className="satx-series__value">
                <strong className={math.latest?.estimatedScore == null ? "is-empty" : undefined}>{math.latest?.estimatedScore ?? "—"}</strong>
                {seriesNote(math)}
              </span>
            </div>
            <hr className="satx-hr" />
            <div className="satx-series satx-series--rw">
              <span className="satx-series__label">
                <i aria-hidden /> Reading &amp; Writing
              </span>
              <span className="satx-series__value">
                <strong className={rw.latest?.estimatedScore == null ? "is-empty" : undefined}>{rw.latest?.estimatedScore ?? "—"}</strong>
                {seriesNote(rw)}
              </span>
            </div>
          </div>
          <div className="satx-trajectory__chart">
            {timeline.length ? (
              <TrendChart points={timeline} />
            ) : (
              <p className="satx-empty">Your trajectory appears after your first section mock.</p>
            )}
          </div>
        </Card>
      </div>

      <section className="satx-tests" aria-labelledby="satx-tests-title">
        <div className="satx-section-bar">
          <h2 id="satx-tests-title">Available tests</h2>
          <ViewTabs
            ariaLabel="Mock test sections"
            className="satx-seg"
            value={sectionFilter}
            onChange={(key) => setSectionFilter(key as Filter)}
            items={[
              { key: "all", label: "All sections" },
              { key: "math", label: "Math" },
              { key: "reading-writing", label: "Reading & Writing" },
            ]}
          />
        </div>

        <Card className={`satx-table${showMath && showRw ? "" : " is-single"}`} style={rise(2)}>
          <div className="satx-table__head" aria-hidden>
            <span>Test</span>
            {showMath && (
              <span>
                <Calculator size={14} /> Math <small>· {sample.math.durationMin} min · {sample.math.questionCount} questions</small>
              </span>
            )}
            {showRw && (
              <span>
                <BookOpen size={14} /> Reading &amp; Writing{" "}
                <small>
                  · {sample.rw.durationMin} min · {sample.rw.questionCount} questions
                </small>
              </span>
            )}
          </div>
          <ul className="satx-table__rows">
            {numbers.map((number) => {
              const tests = MOCK_TESTS.filter((m) => m.number === number);
              const mathTest = tests.find((m) => isMathMock(m));
              const rwTest = tests.find((m) => !isMathMock(m));
              const isNew = tests.some((m) => m.badge === "new");
              return (
                <li key={number} className="satx-table__row">
                  <div className="satx-table__test">
                    <strong>
                      Mock test {number}
                      {isNew && <span className="satx-pill satx-pill--blush">New</span>}
                    </strong>
                    <span>Released {shortRelease(tests[0].releaseDate)}</span>
                  </div>
                  {[showMath ? mathTest : undefined, showRw ? rwTest : undefined].map((mock) =>
                    mock ? (
                      <MockCell
                        key={mock.id}
                        mock={mock}
                        attempt={attemptByMock.get(mock.id)}
                        inProgress={
                          resumable?.mode === "mock" && resumable.mockId === mock.id
                            ? { answered: answeredCount(resumable.run), total: resumable.total }
                            : null
                        }
                        upNext={mock.id === upNextId}
                        loading={loadingId === mock.id}
                        busy={loadingId != null}
                        onStart={() => startTest(mock)}
                        onResume={() => navigate("/student-hub/sat-prep/runner")}
                      />
                    ) : null,
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </section>

      {/* How scoring works */}
      <RunnerModal
        open={scoringOpen}
        onClose={() => setScoringOpen(false)}
        eyebrow="Scoring rubric"
        title="How your mock score is calculated"
        size="lg"
        footer={
          <button className="rm-btn rm-btn--primary" onClick={() => setScoringOpen(false)}>
            Got it
          </button>
        }
      >
        <div className="rm-directions">
          <p className="rm-directions__lead">
            Each completed mock produces an estimated <strong>200–800 section score</strong> for tracking your practice
            progress.
          </p>

          <h3 className="rm-directions__subhead">How we calculate it</h3>
          <ul className="rm-directions__rules">
            <li className="rm-directions__rule">
              <span className="rm-directions__rule-num">1</span>
              <span className="rm-directions__rule-text">
                Your <strong>raw accuracy</strong> (correct answers ÷ total questions) is the input.
              </span>
            </li>
            <li className="rm-directions__rule">
              <span className="rm-directions__rule-num">2</span>
              <span className="rm-directions__rule-text">
                We convert that accuracy into an estimate on the 200–800 section scale.
              </span>
            </li>
            <li className="rm-directions__rule">
              <span className="rm-directions__rule-num">3</span>
              <span className="rm-directions__rule-text">
                Because the conversion is consistent, scores are <strong>directly comparable</strong> across attempts
                of the same test.
              </span>
            </li>
          </ul>

          <h3 className="rm-directions__subhead">Retake-stable questions</h3>
          <p>
            Every mock test is built from a fixed pool of questions in a fixed order. When you retake
            <em> Math Mock Test 1</em>, you'll see the same questions you saw the first time, so you can revisit the
            same material and compare your accuracy.
          </p>

          <div className="rm-directions__note">
            This is a <strong>study-tracking estimate</strong>, not an official SAT score. Use these estimates to track
            your practice rather than predict an exact exam score.
          </div>
        </div>
      </RunnerModal>
    </div>
  );
};

/** One section of a mock test: done (score + Retake), in progress (Resume) or not taken (Start). */
const MockCell: React.FC<{
  mock: MockTest;
  attempt?: MockAttempt;
  inProgress: { answered: number; total: number } | null;
  /** The single recommended next mock: the only primary Start on the page. */
  upNext: boolean;
  loading: boolean;
  busy: boolean;
  onStart: () => void;
  onResume: () => void;
}> = ({ mock, attempt, inProgress, upNext, loading, busy, onStart, onResume }) => {
  const isMath = isMathMock(mock);
  const label = isMath ? "Math" : "Reading & Writing";
  const pct = attempt && attempt.totalQ ? Math.round((attempt.correctQ / attempt.totalQ) * 100) : 0;
  const state = inProgress ? "progress" : attempt ? "done" : "none";
  return (
    <div className={`satx-cell is-${state}${upNext ? " is-next" : ""}`} aria-label={mock.title} role="group">
      <span className="satx-cell__section">
        {isMath ? <Calculator size={13} aria-hidden /> : <BookOpen size={13} aria-hidden />} {label}
      </span>
      <div className="satx-cell__body">
        {inProgress ? (
          <>
            <span className="satx-pill satx-pill--warn">In progress</span>
            <span className="satx-cell__note">
              {inProgress.answered} of {inProgress.total} answered
            </span>
            <Meter
              className="satx-cell__meter"
              value={inProgress.total ? inProgress.answered / inProgress.total : 0}
              tone="amber"
              size="sm"
            />
          </>
        ) : attempt ? (
          <>
            <span className="satx-cell__score">
              <strong>{attempt.score ?? "—"}</strong>
              <small>/ 800</small>
            </span>
            <span className="satx-cell__note">
              <Check size={13} strokeWidth={2.6} aria-hidden className="satx-ok-icon" /> {pct}% correct
              {attempt.attempts > 1 && attempt.bestScore != null ? ` · best ${attempt.bestScore}` : ""}
            </span>
          </>
        ) : upNext ? (
          <span className="satx-pill satx-pill--blush">Up next</span>
        ) : (
          <span className="satx-cell__note is-muted">Not started</span>
        )}
      </div>
      {inProgress ? (
        <button type="button" className="satx-btn satx-btn--primary satx-btn--sm" onClick={onResume}>
          Resume <ArrowRight size={14} aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          className={`satx-btn satx-btn--sm ${upNext ? "satx-btn--primary" : "satx-btn--outline"}`}
          disabled={busy}
          onClick={onStart}
          aria-label={`${attempt ? "Retake" : "Start"} ${mock.title}`}
        >
          {loading ? (
            "Composing…"
          ) : attempt ? (
            <>
              <RotateCcw size={14} aria-hidden /> Retake
            </>
          ) : (
            <>
              <Play size={12} fill="currentColor" aria-hidden /> Start
            </>
          )}
        </button>
      )}
    </div>
  );
};
export default SatMockTestsPage;
