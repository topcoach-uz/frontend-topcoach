import React, { useState } from "react";
import { startTest } from "./satRunState";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BookOpen, Calculator, Flag, Target } from "lucide-react";
import { message } from "antd";
import { useLazyFilterSatQuestionsQuery } from "src/app/services/sat-prep";
import { useGetSatProgressQuery, type SkillMastery } from "src/app/services/sat-prep/local-progress";
import { useGetMarkedQuestionsQuery } from "src/app/services/sat-prep/library";
import { useGetSatStudyGoalQuery } from "src/app/services/sat-prep/study-goal";
import { ErrorState, Spinner, ViewTabs } from "src/components/student-hub/ui";
import { SatxHeaderActions } from "src/components/sat-prep/satx/SatxHeader";
import { Card, IconTile, Meter, accuracyTone, rise } from "src/components/sat-prep/satx/primitives";
import { baselineDate, baselineTotal, scoreBreakdown, sectionTrend, weakestSkills } from "./sat-overview-model";

const BASE = "/student-hub/sat-prep";
const sectionLabel = (section: string) => (section === "math" ? "Math" : "Reading & Writing");
const shortSection = (section: string) => (section === "math" ? "Math" : "R&W");
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const plain = (html: string, max = 120) => {
  const text = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, text.lastIndexOf(" ", max) > max - 40 ? text.lastIndexOf(" ", max) : max)}…` : text;
};
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export default function SatReviewPage() {
  const navigate = useNavigate();
  const { data, isLoading, isError, refetch } = useGetSatProgressQuery();
  const { data: marked = [] } = useGetMarkedQuestionsQuery();
  const { data: goal } = useGetSatStudyGoalQuery();
  const [getQuestions, { isFetching }] = useLazyFilterSatQuestionsQuery();
  const [startingSkill, setStartingSkill] = useState<string | null>(null);
  const [section, setSection] = useState<"all" | "math" | "reading-writing">("all");
  const [allSessions, setAllSessions] = useState(false);
  const mockSessions = data?.mockSessions ?? [];
  const scores = scoreBreakdown(mockSessions);
  const sessions = (data?.recentSessions ?? []).filter((s) => section === "all" || s.section === section);
  const skills = weakestSkills(data?.masteryRows ?? []).filter((s) => section === "all" || s.section === section);

  const practise = async (skill: SkillMastery) => {
    setStartingSkill(skill.skill);
    try {
      const result = await getQuestions({ section: skill.section, skill: skill.skill, limit: 10, order: "random" }).unwrap();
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

  const headerActions = (
    <SatxHeaderActions phone="hide">
      <Link className="satx-btn satx-btn--outline" to={`${BASE}/library?tab=marked`}>
        <Flag size={16} aria-hidden /> Review saved questions
      </Link>
    </SatxHeaderActions>
  );

  if (isLoading)
    return (
      <>
        {headerActions}
        <div className="satx-state" role="status">
          <Spinner />
          Loading your progress…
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
  const totalDelta = scores.total != null && baseline != null ? scores.total - baseline : null;
  const target = goal?.targetScore ?? null;

  return (
    <div className="satx-page satx-review">
      {headerActions}
      <div className="satx-grid satx-grid--main">
        <Card className="satx-breakdown" style={rise(0)} aria-labelledby="satx-breakdown-title">
          <div className="satx-card-head">
            <h2 id="satx-breakdown-title">Score breakdown</h2>
          </div>
          <div className="satx-breakdown__sections">
            {(["math", "reading-writing"] as const).map((key) => {
              const latest = key === "math" ? scores.math : scores.reading;
              const trend = sectionTrend(mockSessions, key);
              const acc = latest && latest.totalQ ? Math.round((latest.correctQ / latest.totalQ) * 100) : null;
              return (
                <div className="satx-section satx-section--lg" key={key}>
                  <div className="satx-section__head">
                    <IconTile size="sm">{key === "math" ? <Calculator size={15} /> : <BookOpen size={15} />}</IconTile>
                    <span className="satx-section__name">
                      <span className="satx-hide-phone">{sectionLabel(key)}</span>
                      <span className="satx-only-phone">{shortSection(key)}</span>
                    </span>
                    {trend.delta != null && trend.delta !== 0 && (
                      <span className={`satx-pill ${trend.delta > 0 ? "satx-pill--ok" : "satx-pill--danger"}`}>
                        {trend.delta > 0 ? "↑" : "↓"} {Math.abs(trend.delta)}
                        <span className="satx-hide-phone"> since first mock</span>
                      </span>
                    )}
                  </div>
                  <div className="satx-section__value">
                    <strong className={latest?.estimatedScore == null ? "is-empty" : undefined}>{latest?.estimatedScore ?? "—"}</strong>
                    <small>/ 800</small>
                  </div>
                  {latest ? (
                    <>
                      <div className="satx-section__acc">
                        <span>Accuracy</span>
                        <b>
                          {latest.correctQ}/{latest.totalQ} · {acc}%
                        </b>
                      </div>
                      <Meter value={(acc ?? 0) / 100} label={`${sectionLabel(key)} accuracy ${acc}%`} />
                    </>
                  ) : (
                    <span className="satx-muted">No completed mock yet</span>
                  )}
                </div>
              );
            })}
          </div>
          {scores.total != null ? (
            <div className="satx-combined">
              <div>
                <span className="satx-label">Combined estimate</span>
                <span className="satx-combined__value">
                  <strong>{scores.total}</strong>
                  <small>/ 1600</small>
                </span>
              </div>
              {totalDelta != null && totalDelta !== 0 && since && (
                <span className={`satx-pill ${totalDelta > 0 ? "satx-pill--ok" : "satx-pill--danger"} satx-pill--solid`}>
                  {totalDelta > 0 ? "↑" : "↓"} {Math.abs(totalDelta)} since {fmtDay(since)}
                </span>
              )}
              {target != null && (
                <span className="satx-combined__goal">
                  {scores.total < target ? `${target - scores.total} to target` : "Target reached"}
                </span>
              )}
            </div>
          ) : (
            <p className="satx-empty">Complete a Math and a Reading &amp; Writing mock to see your combined estimate.</p>
          )}
        </Card>

        <Card className="satx-saved" style={rise(1)} aria-labelledby="satx-saved-title">
          <div className="satx-saved__head">
            <IconTile>
              <Flag size={16} />
            </IconTile>
            <h2 id="satx-saved-title">Saved for review</h2>
            <span className="satx-saved__count">
              <strong>{marked.length}</strong> question{marked.length === 1 ? "" : "s"}
            </span>
          </div>
          {marked.length ? (
            <ul className="satx-saved__list">
              {marked.slice(0, 2).map((m) => (
                <li key={m.id}>
                  <span className="satx-pill">
                    {m.question ? `${shortSection(m.question.section)} · ${cap(m.question.difficulty)}` : "Removed"}
                  </span>
                  <p>{m.question ? plain(m.question.stemHtml) : "This question is no longer in the bank."}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="satx-empty">Flag a question during practice to revisit it here.</p>
          )}
          <Link className="satx-btn satx-btn--primary satx-btn--lg satx-btn--block" to={`${BASE}/library?tab=marked`}>
            Review saved questions <ArrowRight size={16} aria-hidden />
          </Link>
        </Card>
      </div>

      <section className="satx-history" aria-labelledby="satx-history-title">
        <div className="satx-section-bar">
          <h2 id="satx-history-title">Practice history</h2>
          <ViewTabs
            ariaLabel="Progress section"
            className="satx-seg"
            value={section}
            onChange={(key) => setSection(key as typeof section)}
            items={[
              { key: "all", label: "All sections" },
              { key: "math", label: "Math" },
              { key: "reading-writing", label: "Reading & Writing" },
            ]}
          />
        </div>

        <div className="satx-grid satx-grid--main">
          <Card className="satx-sessions" style={rise(2)} aria-labelledby="satx-sessions-title">
            <div className="satx-card-head">
              <h2 id="satx-sessions-title">Recent sessions</h2>
              <span className="satx-muted">
                {sessions.length} {sessions.length === 1 ? "session" : "sessions"}
              </span>
            </div>
            {sessions.length ? (
              <table className="satx-history-table">
                <thead>
                  <tr>
                    <th scope="col">Session</th>
                    <th scope="col">Date</th>
                    <th scope="col">Time</th>
                    <th scope="col">Correct</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.slice(0, allSessions ? undefined : 10).map((s) => {
                    const pct = s.totalQ ? Math.round((s.correctQ / s.totalQ) * 100) : 0;
                    const isMock = s.estimatedScore != null;
                    return (
                      <tr key={s.id}>
                        <th scope="row">
                          <span className="satx-history-table__title">
                            <IconTile size="sm" tone={isMock ? "brand" : "muted"}>
                              {s.mode === "practice" ? (
                                <Target size={15} />
                              ) : s.section === "math" ? (
                                <Calculator size={15} />
                              ) : (
                                <BookOpen size={15} />
                              )}
                            </IconTile>
                            <span>
                              {s.title}
                              <small className="satx-only-phone">
                                {fmtDay(s.completedAt)} · {Math.round(s.durationSec / 60)} min · {s.correctQ}/{s.totalQ}
                              </small>
                            </span>
                          </span>
                        </th>
                        <td>{fmtDay(s.completedAt)}</td>
                        <td>{Math.round(s.durationSec / 60)} min</td>
                        <td>
                          {s.correctQ}/{s.totalQ}
                        </td>
                        <td>
                          {isMock ? (
                            <span className="satx-pill satx-pill--blush">
                              {s.estimatedScore}
                              <small>/ 800</small>
                            </span>
                          ) : (
                            <span className={`satx-tone satx-tone--${accuracyTone(pct)}`}>{pct}%</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="satx-empty">
                {section === "all"
                  ? "No sessions yet. Your completed practice sets and mocks will appear here."
                  : `No recent ${section === "math" ? "Math" : "Reading & Writing"} sessions.`}
              </p>
            )}
            {sessions.length > 10 && (
              <button type="button" className="satx-link" style={{ marginTop: 14 }} aria-expanded={allSessions} onClick={() => setAllSessions((v) => !v)}>
                {allSessions ? "Show recent only" : `Show all ${sessions.length} sessions`}
              </button>
            )}
          </Card>

          <Card className="satx-skillacc" style={rise(3)} aria-labelledby="satx-skillacc-title">
            <div className="satx-card-head">
              <h2 id="satx-skillacc-title">Skill accuracy</h2>
              <span className="satx-muted">Weakest first</span>
            </div>
            {skills.length ? (
              <ul className="satx-skillacc__list">
                {skills.map((s) => (
                  <li key={`${s.section}-${s.skill}`}>
                    <div className="satx-skillacc__top">
                      <strong>{s.skill}</strong>
                      <b className={`satx-tone satx-tone--${accuracyTone(s.pct)}`}>{s.pct}%</b>
                    </div>
                    <Meter value={s.pct / 100} tone={accuracyTone(s.pct)} size="sm" label={`${s.skill} ${s.pct}% accuracy`} />
                    <div className="satx-skillacc__bottom">
                      <span>
                        {s.domain} · {s.correct} of {s.attempts} correct
                      </span>
                      <button type="button" className="satx-link" disabled={isFetching} onClick={() => void practise(s)}>
                        {startingSkill === s.skill ? "Preparing…" : "Practice"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="satx-empty">No skill data yet. Complete a practice set to see your accuracy by skill.</p>
            )}
          </Card>
        </div>
      </section>
    </div>
  );
}
