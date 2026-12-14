/**
 * Practice — build a session. Left: quick picks and the skill picker (one
 * subject at a time, domains expand into skills). Right: the practice set
 * (selected skills, difficulty, length, what you'll get) and Start. On
 * phones the set follows the picker and a sticky bar keeps Start in reach.
 *
 * Skill rows show difficulty-availability dots only (no inventory totals,
 * no fake mastery numbers).
 */

import React, { useMemo, useState } from "react";
import { startTest } from "./satRunState";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { message } from "antd";
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  Infinity as InfinityIcon,
  Layers,
  Minus,
  Play,
  Timer,
  X,
  Zap,
} from "lucide-react";
import { useLazyFilterSatQuestionsQuery, useSatSkillCountsQuery } from "src/app/services/sat-prep";
import type { SatDifficulty } from "src/app/services/sat-prep/types";
import { useGetSatProgressQuery } from "src/app/services/sat-prep/local-progress";
import { weakestSkills } from "./sat-overview-model";
import { EmptyState, ErrorState, Spinner, ViewTabs } from "src/components/student-hub/ui";
import { SatxHeaderActions } from "src/components/sat-prep/satx/SatxHeader";
import { Card, rise } from "src/components/sat-prep/satx/primitives";

type DiffSet = Set<SatDifficulty>;
type Section = "math" | "reading-writing";

interface DomainNode {
  domain: string;
  skills: {
    skill: string;
    total: number;
    byDiff: Record<SatDifficulty, number>;
  }[];
}

const COUNT_OPTIONS: (number | "unlimited")[] = [10, 20, 30, 50, "unlimited"];
const LEVELS: SatDifficulty[] = ["easy", "medium", "hard"];
const SECTION_LABEL: Record<Section, string> = { math: "Math", "reading-writing": "Reading & Writing" };

const SatPracticeFlowPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const presetSection = params.get("section");
  const presetDomain = params.get("domain");
  const presetSkill = params.get("skill");
  const presetKey =
    (presetSection === "math" || presetSection === "reading-writing") && presetDomain && presetSkill
      ? `${presetSection}/${presetDomain}/${presetSkill}`
      : null;
  const { data: counts, isLoading, isError, refetch } = useSatSkillCountsQuery();
  const [fetchQuestions] = useLazyFilterSatQuestionsQuery();

  const [selectedSkills, setSelectedSkills] = useState<Set<string>>(() => new Set(presetKey ? [presetKey] : []));
  const [showAllChips, setShowAllChips] = useState(false);
  const [difficulties, setDifficulties] = useState<DiffSet>(new Set(["easy", "medium", "hard"]));
  const [count, setCount] = useState<number | "unlimited">(params.get("count") === "10" ? 10 : 20);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(presetKey ? [`${presetSection}/${presetDomain}`] : []),
  );
  const [subject, setSubject] = useState<Section>(presetSection === "reading-writing" ? "reading-writing" : "math");
  const [composing, setComposing] = useState(false);
  const { data: progress } = useGetSatProgressQuery();

  const tree = useMemo(() => {
    const result: Record<Section, DomainNode[]> = { math: [], "reading-writing": [] };
    if (!counts) return result;
    const bySection: Record<string, Map<string, Map<string, Record<SatDifficulty, number>>>> = {};
    for (const r of counts) {
      bySection[r.section] ??= new Map();
      const dMap = bySection[r.section];
      if (!dMap.has(r.domain)) dMap.set(r.domain, new Map());
      const sMap = dMap.get(r.domain)!;
      if (!sMap.has(r.skill)) sMap.set(r.skill, { easy: 0, medium: 0, hard: 0 });
      sMap.get(r.skill)![r.difficulty] += r.count;
    }
    for (const section of ["math", "reading-writing"] as const) {
      const dMap = bySection[section];
      if (!dMap) continue;
      for (const [domain, sMap] of dMap) {
        result[section].push({
          domain,
          skills: Array.from(sMap.entries()).map(([skill, byDiff]) => ({
            skill,
            byDiff,
            total: byDiff.easy + byDiff.medium + byDiff.hard,
          })),
        });
      }
    }
    return result;
  }, [counts]);

  const eligibleTotal = useMemo(() => {
    if (!counts || selectedSkills.size === 0) return 0;
    let n = 0;
    for (const r of counts) {
      const key = `${r.section}/${r.domain}/${r.skill}`;
      if (!selectedSkills.has(key)) continue;
      if (!difficulties.has(r.difficulty)) continue;
      n += r.count;
    }
    return n;
  }, [counts, selectedSkills, difficulties]);

  // Questions per difficulty in the selected skills (shown on the toggles).
  const levelCounts = useMemo(() => {
    const out: Record<SatDifficulty, number> = { easy: 0, medium: 0, hard: 0 };
    if (!counts) return out;
    for (const r of counts) {
      if (selectedSkills.has(`${r.section}/${r.domain}/${r.skill}`)) out[r.difficulty] += r.count;
    }
    return out;
  }, [counts, selectedSkills]);

  const toggleSkill = (key: string) => {
    setSelectedSkills((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleDifficulty = (d: SatDifficulty) => {
    setDifficulties((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      if (next.size === 0) next.add(d);
      return next;
    });
  };

  const selectAllDomain = (section: Section, domain: DomainNode) => {
    const keys = domain.skills.map((s) => `${section}/${domain.domain}/${s.skill}`);
    const allSelected = keys.every((k) => selectedSkills.has(k));
    setSelectedSkills((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => (allSelected ? next.delete(k) : next.add(k)));
      return next;
    });
  };

  const selectAllSection = (section: Section) => {
    const allKeys: string[] = [];
    tree[section].forEach((d) => d.skills.forEach((s) => allKeys.push(`${section}/${d.domain}/${s.skill}`)));
    const allSelected = allKeys.every((k) => selectedSkills.has(k));
    setSelectedSkills((prev) => {
      const next = new Set(prev);
      allKeys.forEach((k) => (allSelected ? next.delete(k) : next.add(k)));
      return next;
    });
  };

  const startPractice = async () => {
    if (selectedSkills.size === 0) {
      message.warning("Pick at least one subtopic");
      return;
    }
    if (mixed) return;
    setComposing(true);
    try {
      const skillNames = Array.from(new Set(Array.from(selectedSkills).map((k) => k.split("/").slice(2).join("/"))));
      const requested = count === "unlimited" ? 200 : count;
      // The API splits `skill` on commas, so names that contain one
      // ("Form, Structure, and Sense") are asked for on their own.
      const plain = skillNames.filter((s) => !s.includes(","));
      const groups = [...(plain.length ? [plain.join(",")] : []), ...skillNames.filter((s) => s.includes(","))];
      const difficulty = Array.from(difficulties).join(",");
      const pages = await Promise.all(
        groups.map((skill) => fetchQuestions({ skill, difficulty, limit: requested, order: "random" }).unwrap()),
      );
      const seen = new Set<string>();
      const pool = pages.flatMap((p) => p.items).filter((q) => (seen.has(q.id) ? false : (seen.add(q.id), true)));
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j]!, pool[i]!];
      }
      const result = { items: pool.slice(0, requested) };
      if (!result.items.length) {
        message.warning("No questions matched. Try widening filters.");
        return;
      }
      startTest(result.items, {
        title: `Practice · ${selectedSkills.size} topic${selectedSkills.size > 1 ? "s" : ""}`,
        section: ([...selectedSections][0] as Section | undefined) ?? result.items[0]!.section,
        mode: "practice",
      });
      navigate("/student-hub/sat-prep/runner");
    } catch {
      message.error("Could not load questions.");
    } finally {
      setComposing(false);
    }
  };

  const headerActions = (
    <SatxHeaderActions phone="hide">
      <Link className="satx-btn satx-btn--outline" to="/student-hub/sat-prep/mock-tests">
        <Timer size={16} aria-hidden /> Timed mock instead
      </Link>
    </SatxHeaderActions>
  );

  if (isLoading) {
    return (
      <>
        {headerActions}
        <div className="satx-state" role="status">
          <Spinner />
          Loading practice topics…
        </div>
      </>
    );
  }

  // Quick picks: one tap selects a useful set and opens its domains.
  const knownKeys = new Set(
    (["math", "reading-writing"] as const).flatMap((section) =>
      tree[section].flatMap((d) => d.skills.map((sk) => `${section}/${d.domain}/${sk.skill}`)),
    ),
  );
  const weakKeys = weakestSkills(progress?.masteryRows ?? [])
    .map((sk) => `${sk.section}/${sk.domain}/${sk.skill}`)
    .filter((key) => knownKeys.has(key))
    .slice(0, 3);
  const sectionKeys = (section: Section) => Array.from(knownKeys).filter((key) => key.startsWith(`${section}/`));
  const pick = (keys: string[]) => {
    setSelectedSkills(new Set(keys));
    setExpanded(new Set(keys.map((key) => key.split("/").slice(0, 2).join("/"))));
    const first = keys[0]?.split("/")[0];
    if (first === "math" || first === "reading-writing") setSubject(first);
  };
  const sameSelection = (keys: string[]) =>
    keys.length > 0 && keys.length === selectedSkills.size && keys.every((key) => selectedSkills.has(key));
  const quickPicks = [
    ...(weakKeys.length ? [{ key: "weak", label: "My weakest skills", keys: weakKeys, Icon: Zap }] : []),
    { key: "math", label: "All Math", keys: sectionKeys("math"), Icon: Calculator },
    { key: "rw", label: "All Reading & Writing", keys: sectionKeys("reading-writing"), Icon: BookOpen },
  ];

  const toggleExpand = (d: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  };

  const selectedIn = (section: Section) =>
    Array.from(selectedSkills).filter((k) => k.startsWith(`${section}/`)).length;
  const domains = tree[subject];
  const subjectKeys = sectionKeys(subject);
  const subjectAll = subjectKeys.length > 0 && subjectKeys.every((k) => selectedSkills.has(k));
  const requested = count === "unlimited" ? 200 : count;
  const questions = selectedSkills.size ? Math.min(eligibleTotal, requested) : 0;
  const short = selectedSkills.size > 0 && eligibleTotal > 0 && eligibleTotal < requested;
  const minutes = Math.max(1, Math.round((selectedSkills.size ? questions : requested) * 1.4));
  const questionsLabel =
    count === "unlimited"
      ? selectedSkills.size
        ? `${questions} of up to 200`
        : "Up to 200"
      : short
        ? `${eligibleTotal} of ${count}`
        : String(count);
  // A session is saved under one section, so a set can't mix Math and R&W.
  const selectedSections = new Set(Array.from(selectedSkills).map((k) => k.split("/")[0]));
  const mixed = selectedSections.size > 1;
  const canStart = !composing && selectedSkills.size > 0 && eligibleTotal > 0 && !mixed;
  const skillWord = (n: number) => `${n} ${n === 1 ? "skill" : "skills"}`;

  return (
    <div className="satx-page satx-practice">
      {headerActions}
      {isError && (
        <ErrorState
          title="We couldn’t load the practice topics"
          description="Check your connection and try again."
          onRetry={() => refetch()}
        />
      )}
      {!isError && counts?.length === 0 && (
        <EmptyState
          panel
          icon={Layers}
          title="No practice topics yet"
          description="Practice topics will appear here once questions are added."
        />
      )}

      <div className="satx-grid satx-grid--practice">
        <div className="satx-col">
          <div className="satx-picks" role="group" aria-label="Quick picks">
            <span className="satx-picks__label">Quick picks</span>
            <div className="satx-picks__row">
              {quickPicks.map(({ key, label, keys, Icon }) => (
                <button
                  key={key}
                  type="button"
                  className={`satx-pick${sameSelection(keys) ? " is-on" : ""}`}
                  aria-pressed={sameSelection(keys)}
                  onClick={() => (sameSelection(keys) ? setSelectedSkills(new Set()) : pick(keys))}
                >
                  <Icon size={15} aria-hidden />
                  {label}
                  <small>{keys.length}</small>
                </button>
              ))}
            </div>
          </div>

          <Card className="satx-picker" style={rise(1)} aria-labelledby="satx-picker-title">
            <div className="satx-card-head">
              <h2 id="satx-picker-title">Choose skills</h2>
              <ViewTabs
                ariaLabel="Subject"
                className="satx-seg"
                value={subject}
                onChange={(key) => setSubject(key as Section)}
                items={(["reading-writing", "math"] as const).map((key) => ({
                  key,
                  label: SECTION_LABEL[key],
                  count: selectedIn(key) || undefined,
                }))}
              />
            </div>
            <div className="satx-picker__meta">
              <span>
                {skillWord(subjectKeys.length)}
              </span>
              <span className="satx-legend" aria-label="Dots show which difficulty levels a topic has">
                <span aria-hidden>Difficulty</span>
                {LEVELS.map((d) => (
                  <span key={d} className="satx-legend__key" aria-hidden>
                    <i className={`satx-dot satx-dot--${d}`} />
                    {cap(d)}
                  </span>
                ))}
              </span>
              {subjectKeys.length > 0 && (
                <button type="button" className="satx-link" onClick={() => selectAllSection(subject)}>
                  {subjectAll ? "Clear all" : "Select all"} {SECTION_LABEL[subject]}
                </button>
              )}
            </div>
            <ul className="satx-domains">
              {domains.map((dom) => {
                const skillKeys = dom.skills.map((s) => `${subject}/${dom.domain}/${s.skill}`);
                const selectedInDomain = skillKeys.filter((k) => selectedSkills.has(k)).length;
                const domainAll = selectedInDomain === skillKeys.length && skillKeys.length > 0;
                const isExpanded = expanded.has(`${subject}/${dom.domain}`);
                const listId = `sat-skills-${subject}-${dom.domain.replace(/\W+/g, "-")}`;
                return (
                  <li
                    key={dom.domain}
                    className={`satx-domain${isExpanded ? " is-open" : ""}${selectedInDomain ? " has-selection" : ""}`}
                  >
                    <div className="satx-domain__head">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={domainAll ? true : selectedInDomain > 0 ? "mixed" : false}
                        aria-label={`Select all ${dom.domain} skills`}
                        className={`satx-check${domainAll ? " is-on" : selectedInDomain ? " is-mixed" : ""}`}
                        onClick={() => selectAllDomain(subject, dom)}
                      >
                        {domainAll ? (
                          <Check size={13} strokeWidth={3} aria-hidden />
                        ) : selectedInDomain ? (
                          <Minus size={13} strokeWidth={3} aria-hidden />
                        ) : null}
                      </button>
                      <button
                        type="button"
                        className="satx-domain__toggle"
                        aria-expanded={isExpanded}
                        aria-controls={listId}
                        onClick={() => toggleExpand(`${subject}/${dom.domain}`)}
                      >
                        <span className="satx-domain__text">
                          <strong>{dom.domain}</strong>
                          <span>
                            {selectedInDomain > 0
                              ? `${selectedInDomain} of ${dom.skills.length} selected`
                              : skillWord(dom.skills.length)}
                          </span>
                        </span>
                        <Dots domain={dom} />
                        <ChevronDown size={18} aria-hidden className="satx-domain__chevron" />
                      </button>
                    </div>
                    <div className="satx-domain__body" id={listId}>
                      <div className="satx-domain__inner">
                        <ul className="satx-skills">
                          {dom.skills.map((s) => {
                            const key = `${subject}/${dom.domain}/${s.skill}`;
                            const checked = selectedSkills.has(key);
                            return (
                              <li key={s.skill}>
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={checked}
                                  tabIndex={isExpanded ? 0 : -1}
                                  className={`satx-skill${checked ? " is-on" : ""}`}
                                  onClick={() => toggleSkill(key)}
                                >
                                  <span className={`satx-check${checked ? " is-on" : ""}`} aria-hidden>
                                    {checked && <Check size={13} strokeWidth={3} />}
                                  </span>
                                  <span className="satx-skill__name">{s.skill}</span>
                                  <span className="satx-dots" aria-hidden>
                                    {LEVELS.map((d) => (
                                      <i
                                        key={d}
                                        className={`satx-dot satx-dot--${d}${s.byDiff[d] > 0 ? "" : " is-off"}`}
                                        title={`${cap(d)} ${s.byDiff[d] > 0 ? "available" : "unavailable"}`}
                                      />
                                    ))}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <aside className="satx-col satx-practice__side" aria-label="Your practice set">
          <Card className="satx-set" style={rise(2)} aria-labelledby="satx-set-title">
            <div className="satx-card-head">
              <h2 id="satx-set-title">Your practice set</h2>
              {selectedSkills.size > 0 && (
                <button type="button" className="satx-link satx-link--muted" onClick={() => setSelectedSkills(new Set())}>
                  Clear
                </button>
              )}
            </div>
            <div className="satx-set__block">
              <span className="satx-label">Selected skills</span>
              {selectedSkills.size ? (
                <ul className="satx-chips">
                  {Array.from(selectedSkills)
                    .slice(0, showAllChips ? undefined : CHIP_LIMIT)
                    .map((key) => {
                    const name = key.split("/").slice(2).join("/");
                    return (
                      <li key={key} title={name}>
                        <span>{name}</span>
                        <button type="button" aria-label={`Remove ${name}`} onClick={() => toggleSkill(key)}>
                          <X size={12} aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                  {selectedSkills.size > CHIP_LIMIT && (
                    <li className="satx-chips__more">
                      <button type="button" aria-expanded={showAllChips} onClick={() => setShowAllChips((v) => !v)}>
                        {showAllChips ? "Show less" : `+${selectedSkills.size - CHIP_LIMIT} more`}
                      </button>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="satx-muted">Choose at least one skill to build your set.</p>
              )}
              {mixed && (
                <p className="satx-muted satx-tone--warn" role="status">
                  Practice one section at a time: your set has Math and Reading &amp; Writing skills. Remove one section’s skills to start.
                </p>
              )}
            </div>
            <hr className="satx-hr" />
            <div className="satx-set__block">
              <span className="satx-label" id="satx-diff-label">
                Difficulty
              </span>
              <div className="satx-diffs" role="group" aria-labelledby="satx-diff-label">
                {LEVELS.map((d) => {
                  const on = difficulties.has(d);
                  // The last one left can't be turned off (a set needs a difficulty).
                  const locked = on && difficulties.size === 1;
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`satx-diff satx-diff--${d}${on ? " is-on" : ""}`}
                      aria-pressed={on}
                      aria-disabled={locked || undefined}
                      title={locked ? "Keep at least one difficulty" : undefined}
                      onClick={() => toggleDifficulty(d)}
                    >
                      <span className="satx-diff__check" aria-hidden>
                        <Check size={12} strokeWidth={3} />
                      </span>
                      <span className="satx-diff__label">{cap(d)}</span>
                      {selectedSkills.size > 0 && (
                        <small>
                          {levelCounts[d]}
                          <span className="satx-sr"> questions</span>
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="satx-set__block">
              <span className="satx-label">Length</span>
              <ViewTabs
                ariaLabel="Number of questions"
                className="satx-seg satx-seg--fill"
                value={String(count)}
                onChange={(key) => setCount(key === "unlimited" ? "unlimited" : Number(key))}
                items={COUNT_OPTIONS.map((c) => ({
                  key: String(c),
                  label:
                    c === "unlimited" ? (
                      <span className="satx-inline-icon" aria-label="Unlimited, up to 200 questions">
                        <InfinityIcon size={15} aria-hidden />
                      </span>
                    ) : (
                      c
                    ),
                }))}
              />
            </div>
            <hr className="satx-hr" />
            <dl className="satx-rows">
              <div>
                <dt>Questions</dt>
                <dd>{questionsLabel}</dd>
              </div>
              <div>
                <dt>Estimated time</dt>
                <dd>~{minutes} min</dd>
              </div>
            </dl>
            {short && (
              <p className="satx-warning" role="status">
                <AlertTriangle size={15} aria-hidden />
                Only {eligibleTotal} questions match these filters
              </p>
            )}
            {selectedSkills.size > 0 && eligibleTotal === 0 && (
              <p className="satx-warning" role="status">
                <AlertTriangle size={15} aria-hidden />
                No questions match. Try another difficulty.
              </p>
            )}
            <button
              type="button"
              className="satx-btn satx-btn--primary satx-btn--lg satx-btn--block"
              disabled={!canStart}
              onClick={startPractice}
            >
              <Play size={14} fill="currentColor" aria-hidden />
              {composing ? "Preparing…" : "Start practice session"}
            </button>
          </Card>
        </aside>
      </div>

      {/* Phones: Start stays in reach while the skill list scrolls. */}
      <div className={`satx-dock${selectedSkills.size ? " is-visible" : ""}`} aria-hidden={!selectedSkills.size}>
        <div className="satx-dock__text">
          <strong>
            {skillWord(selectedSkills.size)} · {questions} questions
          </strong>
          <span>About {minutes} min</span>
        </div>
        <button
          type="button"
          className="satx-btn satx-btn--primary"
          disabled={!canStart}
          tabIndex={selectedSkills.size ? 0 : -1}
          onClick={startPractice}
        >
          <Play size={13} fill="currentColor" aria-hidden />
          {composing ? "Preparing…" : "Start"}
        </button>
      </div>
    </div>
  );
};

const Dots: React.FC<{ domain: DomainNode }> = ({ domain }) => {
  const levels = LEVELS.map((level) => ({
    level,
    available: domain.skills.some((skill) => skill.byDiff[level] > 0),
  }));
  return (
    <span
      className="satx-dots"
      role="img"
      aria-label={`Available difficulties: ${levels
        .filter((l) => l.available)
        .map((l) => cap(l.level))
        .join(", ")}`}
    >
      {levels.map(({ level, available }) => (
        <i key={level} className={`satx-dot satx-dot--${level}${available ? "" : " is-off"}`} />
      ))}
    </span>
  );
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Selected-skill chips shown before "+N more" (keeps Start in view). */
const CHIP_LIMIT = 6;

export default SatPracticeFlowPage;
