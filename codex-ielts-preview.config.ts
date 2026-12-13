import { defineConfig, mergeConfig } from "vite";
import original from "./vite.config";
import {
  localSatBank,
  localAggregateCounts,
  localSkillCounts,
  filterLocalBank,
  composeLocalMock,
} from "./codex-sat-bank";

// SAT fixtures (same shapes as codex-sat-comparison.config.ts) so the SAT
// tabs can be reviewed inside the real workspace.
const satSkills = [
  { section: "math", domain: "Algebra", skill: "Linear functions", attempts: 21, correct: 13, pct: 62 },
  { section: "math", domain: "Advanced Math", skill: "Nonlinear equations", attempts: 25, correct: 17, pct: 68 },
  { section: "reading-writing", domain: "Standard English Conventions", skill: "Boundaries", attempts: 28, correct: 20, pct: 71 },
];
const satSessions = [
  { id: "math-1", mode: "mock", section: "math", mockId: "mock-1-math", title: "Math Mock Test 1", totalQ: 44, correctQ: 33, durationSec: 4200, completedAt: "2026-10-06T12:00:00Z", estimatedScore: 650 },
  { id: "rw-1", mode: "mock", section: "reading-writing", mockId: "mock-1-rw", title: "Reading & Writing Mock Test 1", totalQ: 54, correctQ: 40, durationSec: 3840, completedAt: "2026-10-05T12:00:00Z", estimatedScore: 630 },
  { id: "p-1", mode: "practice", section: "math", mockId: null, title: "Linear functions practice", totalQ: 10, correctQ: 7, durationSec: 840, completedAt: "2026-10-07T12:00:00Z", estimatedScore: null },
];
const satProgress = {
  personalBest: { score: 650, title: "Math Mock Test 1", completedAt: satSessions[0].completedAt },
  lastSession: satSessions[2],
  streak: { count: 3, lastPracticeDate: "2026-10-07" },
  focusArea: satSkills[0],
  masteryRows: satSkills,
  recentSessions: satSessions,
  mockSessions: satSessions.slice(0, 2),
  packSessions: [],
};
const satSaved = localSatBank.filter((q) => q.section === "math").slice(0, 2)
  .concat(localSatBank.filter((q) => q.section === "reading-writing").slice(0, 1));

/** SAT API fixture; undefined when the URL isn't a SAT route. */
function satFixture(url: string): unknown {
  const path = url.split("?")[0];
  if (!path.startsWith("/api/sat-questions")) return undefined;
  if (path.endsWith("/filter")) return filterLocalBank(new URL(url, "http://localhost").searchParams);
  if (path.endsWith("/skill-counts")) return localSkillCounts;
  if (path.endsWith("/aggregate-counts")) return localAggregateCounts;
  if (path.endsWith("/progress/me")) return satProgress;
  if (path.endsWith("/study-goal/me")) return { targetScore: 1450 };
  if (path.endsWith("/library/vocabulary"))
    return [{ id: "word-1", word: "infer", normalizedWord: "infer", questionId: null, contextHtml: null, createdAt: "2026-10-06T12:00:00Z" }];
  if (path.endsWith("/library/marked/ids")) return satSaved.map((q) => q.questionId);
  if (path.endsWith("/library/marked"))
    return satSaved.map((question, i) => ({ id: `mark-${i + 1}`, questionId: question.questionId, note: null, createdAt: "2026-10-06T12:00:00Z", question }));
  return [];
}
const profile = {
  id: "ielts-preview-student",
  email: "preview@example.test",
  managementRole: "User",
  profile: {
    name: "Preview Student",
    role: "Student",
    media: [],
    studentProfile: { id: "ielts-preview-profile" },
  },
};
export default mergeConfig(
  original,
  defineConfig({
    cacheDir: "node_modules/.vite-ielts-preview",
    define: {
      "import.meta.env.VITE_API_HOST": JSON.stringify(""),
    },
    server: { host: "127.0.0.1", port: 5185, strictPort: true, proxy: {} },
    plugins: [
      {
        name: "local-ielts-preview",
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url?.startsWith("/api/sat-questions/mock-test") && req.method === "POST") {
              let body = "";
              req.on("data", (chunk) => (body += chunk));
              req.on("end", () => {
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify(composeLocalMock(JSON.parse(body || "{}"))));
              });
              return;
            }
            const sat = req.url ? satFixture(req.url) : undefined;
            if (sat !== undefined) {
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(sat));
              return;
            }
            if (req.url?.startsWith("/api")) {
              // All requests remain local; this preview never calls the production API.
              let data: unknown = [];
              if (req.url.split("?")[0] === "/api/users/me") data = profile;
              else if (req.url.includes("/user-preferences"))
                data = {
                  applicationSettings: { communityExperienceMode: true },
                };
              // Minimal course fixture so the course player can be reviewed.
              else if (req.url.split("?")[0] === "/api/courses/enrollment-status")
                data = { isEnrolled: true, canAccessLearning: true, enrollment: { courseName: "admissions" } };
              else if (req.url.split("?")[0] === "/api/courses/learning/structure")
                data = [1, 2].map((m) => ({
                  id: `m${m}`, title: `Module ${m}`, mentorId: "x", orderIndex: m, estimatedDuration: 30,
                  moduleType: "standard", isActive: true, mentor: { id: "x", email: "mentor@example.test" }, submodules: [],
                  lessons: [1, 2].map((l) => ({
                    id: `m${m}l${l}`, title: `Lesson ${m}.${l}`, orderIndex: l, lessonType: "text",
                    textContentHtml: "<p>Preview lesson content.</p>", duration: 5, isActive: true, isPremium: false,
                    resources: [], tasks: [], isLocked: m * 10 + l > 11,
                  })),
                }));
              else if (req.url.split("?")[0] === "/api/courses/learning/progress")
                data = { totalLessons: 4, completedLessons: 0, totalTimeWatched: 0, overallProgress: 0, lastWatchedAt: null, progress: [] };
              else if (req.url.split("?")[0] === "/api/academic-programs/workspace")
                data = { data: { programs: [] } };
              else if (req.url.includes("/subscription"))
                data = { status: "active" };
              else if (req.url.includes("/posts"))
                data = { items: [], total: 0, hasMore: false };
              else if (req.url.split("?")[0] === "/api/student-hub/overview")
                data = {
                  profile: {
                    id: "ielts-preview-profile",
                    name: "Preview Student",
                    targetDegree: "bachelor",
                    completionPercentage: 0,
                    currentSchool: null,
                    previousInstitution: null,
                    previousDegree: null,
                    previousField: null,
                    intendedField: null,
                    fieldUndecided: true,
                    destinations: [],
                    destinationUndecided: true,
                    intakeTerm: null,
                    intakeYear: null,
                  },
                  applications: {
                    state: "ready",
                    data: {
                      total: 0,
                      active: { total: 0, items: [] },
                      shortlist: { total: 0, items: [] },
                      nextDeadline: null,
                    },
                  },
                  tasks: {
                    state: "ready",
                    data: { total: 0, open: 0, items: [] },
                  },
                  documents: { state: "ready", data: { total: 0 } },
                  sessions: { state: "ready", data: { total: 0, next: null } },
                };
              else if (req.url.includes("/dashboard")) data = {};
              res.setHeader("Content-Type", "application/json");
              res.end(JSON.stringify(data));
              return;
            }
            if (
              req.url === "/" ||
              req.url?.startsWith("/student-hub") ||
              req.url?.startsWith("/privacy-policy") ||
              req.url?.startsWith("/terms-and-conditions")
            )
              req.url = "/codex-ielts-preview.html";
            next();
          });
        },
      },
    ],
  }),
);
