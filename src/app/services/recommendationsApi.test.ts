// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCESS_TOKEN } from 'src/constants/storage';

type Reply = { data: unknown } | { error: { status: number; data: unknown } };
type Request = { method: string; reply: (reply: Reply) => void };

/** Requests the fake server has received but not answered. */
const server = vi.hoisted(() => {
  // Node 25 exposes a partial localStorage that shadows jsdom's storage.
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    clear: () => values.clear(),
  });
  return { waiting: [] as Request[] };
});

vi.mock('./api', async () => {
  const { createApi } = await import('@reduxjs/toolkit/query/react');
  return {
    RtkApi: createApi({
      reducerPath: 'recommendationsCacheTest',
      baseQuery: (arg: string | { method?: string }) =>
        new Promise<any>((reply) => {
          const method = typeof arg === 'string' ? 'GET' : (arg.method ?? 'GET');
          server.waiting.push({ method, reply });
        }),
      endpoints: () => ({}),
    }),
  };
});

import { recommendationsApi, type Letter, type LetterInput } from './recommendationsApi';

const input: LetterInput = {
  orgId: 'org', counselorId: 'counselor', teacherName: 'Teacher', teacherEmail: 'teacher@example.com',
  subject: 'Physics', grades: '11', dueDate: '2027-01-15', answers: {}, note: '',
};
const letter = (version: number, patch: Partial<Letter> = {}): Letter => ({
  ...input, id: 'one', studentId: 'student', studentName: 'Student', counselorName: 'Counselor',
  status: 'revision', version, feedback: [], updatedAt: '2026-12-24T10:00:00.000Z', submittedAt: null,
  ...patch,
});

const { getStudentLetters, createLetter, updateLetter, studentLetterAction } = recommendationsApi.endpoints;
const createStore = () => configureStore({
  reducer: { [recommendationsApi.reducerPath]: recommendationsApi.reducer },
  middleware: (getDefault) => getDefault().concat(recommendationsApi.middleware),
});
let store: ReturnType<typeof createStore>;

const waitingFor = (method: string) => server.waiting.filter((request) => request.method === method).length;
const answer = async (method: string, reply: Reply) => {
  await vi.waitFor(() => expect(waitingFor(method)).toBeGreaterThan(0));
  const index = server.waiting.findIndex((request) => request.method === method);
  server.waiting.splice(index, 1)[0].reply(reply);
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const cached = () => getStudentLetters.select('student')(store.getState()).data;
const rows = () => cached()?.map(({ id, version, status }) => [id, version, status]);

const open = async (letters: Letter[]) => {
  const list = store.dispatch(getStudentLetters.initiate('student'));
  await answer('GET', { data: letters });
  await list;
  // The query handle is thenable, so returning it directly would unwrap it.
  return { refetch: () => list.refetch() };
};
const submit = (version: number) =>
  store.dispatch(studentLetterAction.initiate({ id: 'one', version, action: 'submit' })).unwrap();

afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  server.waiting = [];
  localStorage.setItem(ACCESS_TOKEN, 'session-a');
  store = createStore();
});
afterEach(() => {
  store.dispatch(recommendationsApi.util.resetApiState());
  localStorage.clear();
});

describe('student letters cache', () => {
  it('isolates the letters and pairing of two students in the same browser', async () => {
    await open([letter(1)]);
    const counselors = recommendationsApi.endpoints.getLetterCounselors;
    const first = store.dispatch(counselors.initiate('student'));
    await answer('GET', { data: [{ counselorId: 'staff' }] });
    await first;
    expect(counselors.select('peer')(store.getState()).data).toBeUndefined();
    expect(getStudentLetters.select('peer')(store.getState()).data).toBeUndefined();
    const second = store.dispatch(getStudentLetters.initiate('peer'));
    await answer('GET', { data: [letter(1), letter(2, { id: 'two', studentId: 'peer' })] });
    await expect(second.unwrap()).resolves.toMatchObject([{ id: 'two' }]);
    expect(rows()).toEqual([['one', 1, 'revision']]);
  });

  it('keeps the submitted version when the read between save and submit finishes late', async () => {
    await open([letter(3)]);

    const saving = store.dispatch(updateLetter.initiate({ ...input, id: 'one', version: 3 })).unwrap();
    await answer('PUT', { data: letter(4) });
    await saving;
    await vi.waitFor(() => expect(waitingFor('GET')).toBe(1));

    const sending = submit(4);
    await answer('POST', { data: letter(5, { status: 'in_review' }) });
    await sending;
    await vi.waitFor(() => expect(rows()).toEqual([['one', 5, 'in_review']]));
    expect(waitingFor('GET')).toBe(1);

    await answer('GET', { data: [letter(4)] });
    await vi.waitFor(() => expect(waitingFor('GET')).toBe(1));
    expect(rows()).toEqual([['one', 5, 'in_review']]);

    await answer('GET', { data: [letter(6, { status: 'approved' })] });
    await vi.waitFor(() => expect(rows()).toEqual([['one', 6, 'approved']]));
    await settle();
    expect(waitingFor('GET')).toBe(0);
  });

  it('shows a new letter at once and reads again after an older list', async () => {
    const list = await open([]);
    list.refetch();
    await vi.waitFor(() => expect(waitingFor('GET')).toBe(1));

    const creating = store.dispatch(createLetter.initiate(input)).unwrap();
    await answer('POST', { data: letter(1, { status: 'draft' }) });
    await creating;
    await vi.waitFor(() => expect(rows()).toEqual([['one', 1, 'draft']]));

    await answer('GET', { data: [] });
    await answer('GET', { data: [letter(1, { status: 'draft' })] });
    await vi.waitFor(() => expect(rows()).toEqual([['one', 1, 'draft']]));
  });

  it('does not bring back a letter the server no longer lists', async () => {
    const list = await open([letter(5)]);
    list.refetch();
    await answer('GET', { data: [] });
    await vi.waitFor(() => expect(rows()).toEqual([]));

    const sending = submit(5);
    await answer('POST', { data: letter(6) });
    await sending;
    await settle();
    expect(rows()).toEqual([]);
  });

  it('does not put a letter into the cache after the session changes', async () => {
    await open([]);
    const creating = store.dispatch(createLetter.initiate(input)).unwrap();
    await vi.waitFor(() => expect(waitingFor('POST')).toBe(1));
    localStorage.setItem(ACCESS_TOKEN, 'session-b');
    await answer('POST', { data: letter(1) });
    await creating;
    await settle();
    expect(rows()).toEqual([]);
  });

  it('changes nothing on a conflict and reads again after the older read', async () => {
    const list = await open([letter(3)]);
    list.refetch();
    await vi.waitFor(() => expect(waitingFor('GET')).toBe(1));

    const sending = submit(3);
    const failed = expect(sending).rejects.toMatchObject({ status: 409 });
    await answer('POST', { error: { status: 409, data: {} } });
    await failed;
    expect(rows()).toEqual([['one', 3, 'revision']]);

    const reloaded = list.refetch().unwrap();
    await answer('GET', { data: [letter(3)] });
    await answer('GET', { data: [letter(4, { status: 'cancelled' })] });
    await expect(reloaded).resolves.toMatchObject([{ version: 4, status: 'cancelled' }]);
    await vi.waitFor(() => expect(rows()).toEqual([['one', 4, 'cancelled']]));
  });
});
