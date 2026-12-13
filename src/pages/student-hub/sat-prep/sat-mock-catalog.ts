/**
 * The catalogue of timed section mocks. Shared by Mock Tests (the table) and
 * the Overview (the "N / 8 done" activity row).
 */

export interface MockTest {
  id: string;
  number: number;
  title: string;
  releaseDate: string;
  durationMin: number;
  questionCount: number;
  difficulty: { easy: number; medium: number; hard: number };
  badge?: "new";
}

export const isMathMock = (mock: Pick<MockTest, "id">) => mock.id.includes("math");

// Releases are spaced from early April through the first week of May 2026
// (current cycle). The pair released most recently keeps the "new" badge.
export const MOCK_TESTS: MockTest[] = [
  {
    id: "mock-1-math",
    number: 1,
    title: "Math Mock Test 1",
    releaseDate: "May 5, 2026",
    durationMin: 70,
    questionCount: 44,
    difficulty: { easy: 0.25, medium: 0.5, hard: 0.25 },
    badge: "new",
  },
  {
    id: "mock-1-rw",
    number: 1,
    title: "R&W Mock Test 1",
    releaseDate: "May 5, 2026",
    durationMin: 64,
    questionCount: 54,
    difficulty: { easy: 0.3, medium: 0.5, hard: 0.2 },
    badge: "new",
  },
  {
    id: "mock-2-math",
    number: 2,
    title: "Math Mock Test 2",
    releaseDate: "April 28, 2026",
    durationMin: 70,
    questionCount: 44,
    difficulty: { easy: 0.2, medium: 0.5, hard: 0.3 },
  },
  {
    id: "mock-2-rw",
    number: 2,
    title: "R&W Mock Test 2",
    releaseDate: "April 28, 2026",
    durationMin: 64,
    questionCount: 54,
    difficulty: { easy: 0.25, medium: 0.5, hard: 0.25 },
  },
  {
    id: "mock-3-math",
    number: 3,
    title: "Math Mock Test 3",
    releaseDate: "April 18, 2026",
    durationMin: 70,
    questionCount: 44,
    difficulty: { easy: 0.15, medium: 0.45, hard: 0.4 },
  },
  {
    id: "mock-3-rw",
    number: 3,
    title: "R&W Mock Test 3",
    releaseDate: "April 18, 2026",
    durationMin: 64,
    questionCount: 54,
    difficulty: { easy: 0.2, medium: 0.5, hard: 0.3 },
  },
  {
    id: "mock-4-math",
    number: 4,
    title: "Math Mock Test 4",
    releaseDate: "April 8, 2026",
    durationMin: 70,
    questionCount: 44,
    difficulty: { easy: 0.3, medium: 0.45, hard: 0.25 },
  },
  {
    id: "mock-4-rw",
    number: 4,
    title: "R&W Mock Test 4",
    releaseDate: "April 8, 2026",
    durationMin: 64,
    questionCount: 54,
    difficulty: { easy: 0.3, medium: 0.5, hard: 0.2 },
  },
];

/** "May 5, 2026" → "May 5". */
export const shortRelease = (date: string) => date.replace(/,\s*\d{4}$/, "").replace(/^(\w{3})\w*/, "$1");
