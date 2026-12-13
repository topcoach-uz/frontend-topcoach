import { describe, it, expect } from "vitest";
import { scoreBreakdown, weakestSkills } from "./sat-overview-model";
import type { SessionRecord } from "src/app/services/sat-prep/local-progress";
const mock = (
  id: string,
  section: SessionRecord["section"],
  score: number,
  date: string,
): SessionRecord => ({
  id,
  section,
  estimatedScore: score,
  completedAt: date,
  mode: "mock",
  title: id,
  totalQ: 44,
  correctQ: 30,
  durationSec: 4200,
});
describe("SAT overview scores", () => {
  it("does not fabricate a combined score from one section", () => {
    expect(
      scoreBreakdown([mock("m", "math", 650, "2026-10-05")]).total,
    ).toBeNull();
  });
  it("uses latest estimates for both sections regardless of response order", () => {
    expect(
      scoreBreakdown([
        mock("old", "math", 600, "2026-10-01"),
        mock("rw", "reading-writing", 630, "2026-10-05"),
        mock("new", "math", 650, "2026-10-06"),
      ]).total,
    ).toBe(1280);
  });
  it("ignores practice scores and invalid section estimates", () => {
    expect(
      scoreBreakdown([
        { ...mock("p", "math", 650, "2026-10-05"), mode: "practice" },
        mock("bad", "math", 1280, "2026-10-06"),
      ]).math,
    ).toBeUndefined();
  });
  it("excludes unattempted skills and leaves cached data untouched", () => {
    const rows = [
      {
        section: "math" as const,
        domain: "Algebra",
        skill: "Linear",
        attempts: 10,
        correct: 8,
        pct: 80,
      },
      {
        section: "math" as const,
        domain: "Algebra",
        skill: "Systems",
        attempts: 10,
        correct: 6,
        pct: 60,
      },
      {
        section: "math" as const,
        domain: "Geometry",
        skill: "Circles",
        attempts: 0,
        correct: 0,
        pct: 0,
      },
    ];
    expect(weakestSkills(rows).map((s) => s.skill)).toEqual([
      "Systems",
      "Linear",
    ]);
    expect(rows[0].skill).toBe("Linear");
  });
});

import {
  baselineTotal,
  continueAction,
  journeyScale,
  resultInsights,
  streakState,
} from "./sat-overview-model";
describe("SAT result + overview helpers", () => {
  it("computes delta and target gap", () => {
    const prev = mock("a", "math", 600, "2026-01-01T10:00:00Z");
    const saved = mock("b", "math", 640, "2026-01-05T10:00:00Z");
    const out = resultInsights({ saved, sessions: [prev, saved], combined: 1250, target: 1400 });
    expect(out.find((i) => i.key === "delta")?.value).toBe("+40 pts");
    expect(out.find((i) => i.key === "target")?.value).toBe("150 pts");
  });
  it("omits delta on first attempt", () => {
    const saved = mock("b", "math", 640, "2026-01-05T10:00:00Z");
    const out = resultInsights({ saved, sessions: [saved], combined: null, target: null });
    expect(out.find((i) => i.key === "delta")).toBeUndefined();
  });
  it("scales journey from baseline to target", () => {
    const s = journeyScale({ current: 1100, baseline: 1000, target: 1200 });
    expect(s.pct).toBe(50);
    expect(s.toGo).toBe(100);
    expect(journeyScale({ current: 1000, baseline: null, target: null }).max).toBe(1600);
  });
  it("finds baseline", () => {
    const rows = [
      mock("1", "math", 500, "2026-01-01T00:00:00Z"),
      mock("2", "reading-writing", 520, "2026-01-02T00:00:00Z"),
      mock("3", "math", 600, "2026-02-01T00:00:00Z"),
    ];
    expect(baselineTotal(rows)).toBe(1020);
  });
  it("picks the continue action", () => {
    expect(continueAction({ resume: { answered: 3, total: 10 }, hasScore: true, mockCount: 2, focusSkill: "x" }).kind).toBe("resume");
    expect(continueAction({ resume: null, hasScore: false, mockCount: 0, focusSkill: null }).kind).toBe("first-mock");
    expect(continueAction({ resume: null, hasScore: true, mockCount: 2, focusSkill: "Algebra" }).kind).toBe("practice");
    expect(continueAction({ resume: null, hasScore: true, mockCount: 2, focusSkill: null }).kind).toBe("next-mock");
  });
  it("flags streak at risk", () => {
    const now = new Date(2026, 5, 10, 12);
    expect(streakState({ count: 4, lastPracticeDate: "2026-06-09", sessions: [], now }).atRisk).toBe(true);
    expect(streakState({ count: 4, lastPracticeDate: "2026-06-10", sessions: [], now }).doneToday).toBe(true);
    expect(streakState({ count: 0, lastPracticeDate: null, sessions: [], now }).atRisk).toBe(false);
  });
});
describe("SAT redesign helpers", () => {
  it("dates the baseline at the later of the first two section mocks", async () => {
    const { baselineDate } = await import("./sat-overview-model");
    const rows = [
      mock("1", "math", 500, "2026-01-01T00:00:00Z"),
      mock("2", "reading-writing", 520, "2026-01-04T00:00:00Z"),
      mock("3", "math", 600, "2026-02-01T00:00:00Z"),
    ];
    expect(baselineDate(rows)).toBe("2026-01-04T00:00:00Z");
    expect(baselineDate([rows[0]])).toBeNull();
  });
  it("reports a section's change since its first mock", async () => {
    const { sectionTrend } = await import("./sat-overview-model");
    const rows = [
      mock("b", "math", 680, "2026-03-01T00:00:00Z"),
      mock("a", "math", 640, "2026-01-01T00:00:00Z"),
      mock("r", "reading-writing", 660, "2026-02-01T00:00:00Z"),
    ];
    expect(sectionTrend(rows, "math")).toMatchObject({ delta: 40, count: 2 });
    expect(sectionTrend(rows, "reading-writing").delta).toBeNull();
    expect(sectionTrend([], "math").latest).toBeNull();
  });
  it("orders the trajectory oldest first and keeps the last points", async () => {
    const { mockTimeline } = await import("./sat-overview-model");
    const rows = [
      mock("c", "math", 690, "2026-03-01T00:00:00Z"),
      mock("a", "math", 640, "2026-01-01T00:00:00Z"),
      mock("b", "reading-writing", 660, "2026-02-01T00:00:00Z"),
    ];
    expect(mockTimeline(rows).map((s) => s.id)).toEqual(["a", "b", "c"]);
    expect(mockTimeline(rows, 2).map((s) => s.id)).toEqual(["b", "c"]);
  });
  it("knows what was done today and signs score changes", async () => {
    const { didToday, signed } = await import("./sat-overview-model");
    const now = new Date(2026, 5, 10, 12);
    const today = { ...mock("p", "math", 600, new Date(2026, 5, 10, 9).toISOString()), mode: "practice" as const };
    expect(didToday([today], "practice", now)).toBe(true);
    expect(didToday([today], "mock", now)).toBe(false);
    expect(signed(60)).toBe("+60");
    expect(signed(-20)).toBe("−20");
    expect(signed(0)).toBe("±0");
  });
});

describe("currentWeek", () => {
  it("runs Monday to Sunday and marks today, future days and practice", async () => {
    const { currentWeek } = await import("./sat-overview-model");
    // Thursday 10 Dec 2026, local time.
    const now = new Date(2026, 11, 10, 15, 0);
    const week = currentWeek(["2026-12-08", new Date(2026, 11, 10, 9, 0).toISOString()], now);
    expect(week.map((d) => d.date)).toEqual([7, 8, 9, 10, 11, 12, 13]);
    expect(week.map((d) => d.short)).toEqual(["M", "T", "W", "T", "F", "S", "S"]);
    expect(week.map((d) => d.today)).toEqual([false, false, false, true, false, false, false]);
    expect(week.map((d) => d.future)).toEqual([false, false, false, false, true, true, true]);
    expect(week.filter((d) => d.practised).map((d) => d.date)).toEqual([8, 10]);
  });

  it("treats Sunday as the last day of its week", async () => {
    const { currentWeek } = await import("./sat-overview-model");
    const week = currentWeek([], new Date(2026, 11, 13, 12, 0));
    expect(week[0].date).toBe(7);
    expect(week[6]).toMatchObject({ date: 13, today: true, future: false });
  });
});
