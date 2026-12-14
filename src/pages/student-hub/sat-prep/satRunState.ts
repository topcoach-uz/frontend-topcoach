/**
 * Persisted state for a SAT test in progress, so a reload (or an accidental
 * navigation) does not lose answers or reset the timer. Lives in
 * sessionStorage next to the composed test (`sat-mock-test`).
 */
export const RUN_PREFIX = 'sat-run:';
export const TEST_KEY = 'sat-mock-test';
export const TEST_META_KEY = 'sat-mock-test-meta';

export interface SavedRun {
  answers: Record<string, { letter: 'A' | 'B' | 'C' | 'D' | null; spr: string }>;
  marked: Record<string, boolean>;
  idx: number;
  phase: 'briefing' | 'taking';
  /** Absolute epoch ms when the timer hits zero (null = untimed). */
  endsAt: number | null;
  startedAt: number | null;
  savedAt: number;
}

export function runKey(questions: { id: string }[], meta: { mode?: string; mockId?: string; startId?: string }): string {
  const ids = questions.map((q) => q.id).join(',');
  let h = 0;
  for (let i = 0; i < ids.length; i++) h = (h * 31 + ids.charCodeAt(i)) | 0;
  // `startId` makes each Start a new run: mocks and packs compose the same
  // questions every time, so without it a fresh start resumed the old run
  // (or, if its clock had run out, auto-submitted it at once).
  return `${RUN_PREFIX}${meta.mode ?? 'practice'}:${meta.mockId ?? ''}:${meta.startId ?? ''}:${questions.length}:${(h >>> 0).toString(36)}`;
}

export interface TestMetaInput {
  title: string;
  section?: 'math' | 'reading-writing';
  mode: 'mock' | 'pack' | 'practice';
  durationMin?: number;
  mockId?: string;
}

/**
 * Start a test from scratch: store its questions and meta with a new start id
 * and drop the previous test's saved run. Resuming goes through the runner
 * without calling this, so it keeps the stored start id and finds its run.
 */
export function startTest<T extends { id: string }>(questions: T[], meta: TestMetaInput) {
  try {
    const prevRaw = sessionStorage.getItem(TEST_KEY);
    const prevMeta = sessionStorage.getItem(TEST_META_KEY);
    if (prevRaw) clearRun(runKey(JSON.parse(prevRaw), prevMeta ? JSON.parse(prevMeta) : {}));
  } catch {
    /* unreadable leftovers: nothing to clear */
  }
  const full = { ...meta, startId: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
  sessionStorage.setItem(TEST_KEY, JSON.stringify(questions));
  sessionStorage.setItem(TEST_META_KEY, JSON.stringify(full));
  return full;
}

export function loadRun(key: string): SavedRun | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as SavedRun) : null;
  } catch {
    return null;
  }
}

export function saveRun(key: string, run: SavedRun) {
  try {
    sessionStorage.setItem(key, JSON.stringify(run));
  } catch {
    /* quota or private mode: the test still works, it just won't resume */
  }
}

const notesKey = (key: string) => `${key}:notes`;
export function loadNotes(key: string): Record<string, string> {
  try {
    return JSON.parse(sessionStorage.getItem(notesKey(key)) || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}
export function saveNotes(key: string, notes: Record<string, string>) {
  try {
    sessionStorage.setItem(notesKey(key), JSON.stringify(notes));
  } catch {
    /* quota: notes just won't survive a reload */
  }
}

export function clearRun(key: string) {
  try {
    sessionStorage.removeItem(key);
    sessionStorage.removeItem(notesKey(key));
  } catch {
    /* ignore */
  }
}

export function answeredCount(run: Pick<SavedRun, 'answers'>): number {
  return Object.values(run.answers).filter((a) => a.letter || a.spr).length;
}

/** The resumable run for the test currently composed in sessionStorage, if any. */
export function findResumableRun(): {
  run: SavedRun;
  total: number;
  title: string;
  mode?: string;
  mockId?: string;
} | null {
  try {
    const raw = sessionStorage.getItem(TEST_KEY);
    if (!raw) return null;
    const questions = JSON.parse(raw) as { id: string }[];
    const rawMeta = sessionStorage.getItem(TEST_META_KEY);
    const meta = rawMeta ? (JSON.parse(rawMeta) as { mode?: string; mockId?: string; title?: string }) : {};
    const run = loadRun(runKey(questions, meta));
    if (!run || run.phase !== 'taking') return null;
    if (run.endsAt != null && run.endsAt <= Date.now()) return null;
    return { run, total: questions.length, title: meta.title ?? 'your test', mode: meta.mode, mockId: meta.mockId };
  } catch {
    return null;
  }
}
