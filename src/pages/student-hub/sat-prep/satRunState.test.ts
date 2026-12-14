import { beforeEach, describe, expect, it } from 'vitest';
import { findResumableRun, loadNotes, loadRun, runKey, saveNotes, saveRun, startTest, TEST_KEY, TEST_META_KEY } from './satRunState';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { sessionStorage?: Storage }).sessionStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
});

const questions = [{ id: 'a' }, { id: 'b' }];
const run = (endsAt: number | null) => ({
  answers: { a: { letter: 'A' as const, spr: '' } },
  marked: {},
  idx: 1,
  phase: 'taking' as const,
  endsAt,
  startedAt: 1,
  savedAt: 1,
});

describe('starting a SAT test', () => {
  it('starts fresh even when the same mock (same questions) was left mid-run', () => {
    const first = startTest(questions, { title: 'Mock 1', mode: 'mock', mockId: 'm1', durationMin: 35 });
    saveRun(runKey(questions, first), run(Date.now() - 1000)); // its clock ran out
    const second = startTest(questions, { title: 'Mock 1', mode: 'mock', mockId: 'm1', durationMin: 35 });
    expect(runKey(questions, second)).not.toBe(runKey(questions, first));
    expect(loadRun(runKey(questions, second))).toBeNull();
    // The abandoned run is cleaned up, not left behind.
    expect(loadRun(runKey(questions, first))).toBeNull();
  });

  it('resumes the stored run with the stored start id', () => {
    const meta = startTest(questions, { title: 'Pack', mode: 'pack' });
    saveRun(runKey(questions, meta), run(null));
    const stored = JSON.parse(store.get(TEST_META_KEY)!);
    expect(runKey(JSON.parse(store.get(TEST_KEY)!), stored)).toBe(runKey(questions, meta));
    expect(findResumableRun()?.run.idx).toBe(1);
  });

  it('keeps notes with the run and clears them on a new start', () => {
    const meta = startTest(questions, { title: 'Practice', mode: 'practice' });
    saveNotes(runKey(questions, meta), { a: 'check units' });
    expect(loadNotes(runKey(questions, meta))).toEqual({ a: 'check units' });
    startTest(questions, { title: 'Practice', mode: 'practice' });
    expect(loadNotes(runKey(questions, meta))).toEqual({});
  });
});
