import type { AnyAction, ThunkDispatch } from '@reduxjs/toolkit';
import { ACCESS_TOKEN, LANGUAGE } from 'src/constants/storage';
import { RtkApi } from './api';
import { baseUrl } from './api/const';

export type Status =
  | 'draft'
  | 'in_review'
  | 'revision'
  | 'approved'
  | 'with_teacher'
  | 'submitted'
  | 'cancelled';

export interface Answers {
  whyTeacher?: string;
  proudWork?: string;
  challenge?: string;
  contribution?: string;
  activities?: string;
  awards?: string;
  goals?: string;
  traits?: string;
  context?: string;
  emphasis?: string;
}

export interface Feedback {
  field: keyof Answers | 'general';
  comment: string;
  suggestion: string;
}

export interface Counselor {
  orgId: string;
  orgName: string;
  counselorId: string;
  counselorName: string;
}

export interface LetterInput {
  orgId: string;
  counselorId: string;
  teacherName: string;
  teacherEmail: string;
  subject: string;
  grades: string;
  /** YYYY-MM-DD, or an empty string while drafting. */
  dueDate: string;
  answers: Answers;
  note: string;
}

export interface Letter extends LetterInput {
  id: string;
  studentId: string;
  studentName: string;
  counselorName: string;
  status: Status;
  version: number;
  feedback: Feedback[];
  updatedAt: string;
  submittedAt: string | null;
}

export type LetterUpdate = Omit<LetterInput, 'orgId' | 'counselorId'> &
  Pick<Letter, 'id' | 'version'>;

export interface StudentLetterAction {
  id: string;
  version: number;
  action: 'submit' | 'withdraw' | 'cancel';
}

export interface CounselorLettersArgs {
  orgId: string;
  studentId?: string;
}

export interface CounselorLetterAction {
  orgId: string;
  id: string;
  version: number;
  action: 'return' | 'approve' | 'send' | 'remind';
  feedback?: Feedback[];
}

export interface FinalLetterArgs {
  orgId: string;
  id: string;
}

export interface FinalLetter {
  text: string;
  submittedAt: string;
}

const TAG = 'RecommendationLetters' as const;

const studentLetterPath = (id: string) =>
  `/recommendations/${encodeURIComponent(id)}`;
const orgLettersPath = (orgId: string) =>
  `/org/${encodeURIComponent(orgId)}/recommendations`;

/**
 * Counts answered student writes. RTK Query skips a refetch while a read is in
 * flight, so a read that began before a write finished must be followed by another.
 */
let answeredWrites = 0;
const countWrite = <T>(response: T): T => {
  answeredWrites += 1;
  return response;
};

/** The server's list decides which letters exist; a row we hold wins only if it is newer. */
const keepNewerRows = (current: Letter[], incoming: Letter[]): Letter[] =>
  incoming.map((row) => {
    const held = current.find(({ id }) => id === row.id);
    return held && held.version > row.version ? held : row;
  });

interface StudentWrite {
  dispatch: ThunkDispatch<any, any, AnyAction>;
  queryFulfilled: PromiseLike<{ data: Letter }>;
}

/** Shows the letter the server returned without waiting for the next read. */
async function showSavedLetter(
  { dispatch, queryFulfilled }: StudentWrite,
  isNew = false,
): Promise<void> {
  const session = localStorage.getItem(ACCESS_TOKEN);
  let saved: Letter;
  try {
    saved = (await queryFulfilled).data;
  } catch {
    return; // The caller reports the failure.
  }
  // The cache may belong to someone else now; the refetch covers a renewed token.
  if (localStorage.getItem(ACCESS_TOKEN) !== session) return;
  dispatch(
    recommendationsApi.util.updateQueryData(
      'getStudentLetters',
      saved.studentId,
      (letters) => {
        const index = letters.findIndex(({ id }) => id === saved.id);
        if (index >= 0) {
          if (letters[index].version < saved.version) letters[index] = saved;
        } else if (isNew) {
          letters.unshift(saved);
        }
      },
    ),
  );
}

export const recommendationsApi = RtkApi.enhanceEndpoints({
  addTagTypes: [TAG],
}).injectEndpoints({
  endpoints: (builder) => ({
    // The ID separates browser caches. The API always uses the signed-in student.
    getLetterCounselors: builder.query<Counselor[], string>({
      query: () => '/recommendations/counselors',
      keepUnusedDataFor: 0,
    }),
    getStudentLetters: builder.query<Letter[], string>({
      // A conflict dialog can join a GET that started before the failed write.
      // Repeat inside the same query so every caller awaits the fresh response.
      async queryFn(studentId, { signal }, _options, baseQuery) {
        while (true) {
          const startedAt = answeredWrites;
          const result = await baseQuery('/recommendations');
          if (!signal.aborted && startedAt !== answeredWrites) continue;
          if (result.error !== undefined) return { error: result.error };
          return { data: (result.data as Letter[]).filter(row => row.studentId === studentId) };
        }
      },
      providesTags: [TAG],
      keepUnusedDataFor: 0,
      merge: keepNewerRows,
    }),
    // Mutations invalidate on failure too, so a 409 brings in the latest version.
    createLetter: builder.mutation<Letter, LetterInput>({
      query: (body) => ({ url: '/recommendations', method: 'POST', body }),
      transformResponse: (response: Letter) => countWrite(response),
      transformErrorResponse: (response) => countWrite(response),
      invalidatesTags: [TAG],
      onQueryStarted: (_, api) => showSavedLetter(api, true),
    }),
    updateLetter: builder.mutation<Letter, LetterUpdate>({
      query: ({
        id,
        version,
        teacherName,
        teacherEmail,
        subject,
        grades,
        dueDate,
        answers,
        note,
      }) => ({
        url: studentLetterPath(id),
        method: 'PUT',
        body: {
          version,
          teacherName,
          teacherEmail,
          subject,
          grades,
          dueDate,
          answers,
          note,
        },
      }),
      transformResponse: (response: Letter) => countWrite(response),
      transformErrorResponse: (response) => countWrite(response),
      invalidatesTags: [TAG],
      onQueryStarted: (_, api) => showSavedLetter(api),
    }),
    studentLetterAction: builder.mutation<Letter, StudentLetterAction>({
      query: ({ id, version, action }) => ({
        url: `${studentLetterPath(id)}/${action}`,
        method: 'POST',
        body: { version },
      }),
      transformResponse: (response: Letter) => countWrite(response),
      transformErrorResponse: (response) => countWrite(response),
      invalidatesTags: [TAG],
      onQueryStarted: (_, api) => showSavedLetter(api),
    }),
    counselorLetters: builder.query<Letter[], CounselorLettersArgs>({
      query: ({ orgId, studentId }) => ({
        url: orgLettersPath(orgId),
        params: studentId ? { studentId } : undefined,
      }),
      providesTags: [TAG],
      keepUnusedDataFor: 0,
    }),
    counselorLetterAction: builder.mutation<Letter, CounselorLetterAction>({
      query: ({ orgId, id, version, action, feedback }) => ({
        url: `${orgLettersPath(orgId)}/${encodeURIComponent(id)}/${action}`,
        method: 'POST',
        body: { version, feedback },
      }),
      invalidatesTags: [TAG],
    }),
  }),
});

const FINAL_LETTER_TIMEOUT_MS = 30_000;

/** Carries only a status, never any part of the response. */
export class FinalLetterError extends Error {
  readonly status?: number;

  constructor(status?: number) {
    super('Could not load the letter');
    this.name = 'FinalLetterError';
    this.status = status;
  }
}

async function requestFinalLetter(
  path: string,
  signal: AbortSignal,
): Promise<FinalLetter> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  if (signal.aborted) abort();
  // Covers reading the body as well as waiting for the headers.
  const deadline = setTimeout(abort, FINAL_LETTER_TIMEOUT_MS);

  try {
    const token = localStorage.getItem(ACCESS_TOKEN);
    const response = await fetch(`${baseUrl}${path}`, {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        language: localStorage.getItem(LANGUAGE) || 'en',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) throw new FinalLetterError(response.status);

    const data = (await response.json()) as Partial<FinalLetter> | null;
    if (typeof data?.text !== 'string' || typeof data.submittedAt !== 'string') {
      throw new FinalLetterError();
    }
    return { text: data.text, submittedAt: data.submittedAt };
  } catch (cause) {
    // JSON parse errors can quote the body, so never pass the original on.
    throw cause instanceof FinalLetterError ? cause : new FinalLetterError();
  } finally {
    clearTimeout(deadline);
    signal.removeEventListener('abort', abort);
  }
}

/**
 * Reads the confidential letter straight into the caller's memory. It stays out
 * of RTK Query so the text never reaches Redux actions, state or devtools.
 * The server decides access from the session, not from these ids.
 */
export async function fetchFinalLetter(
  { orgId, id }: FinalLetterArgs,
  signal: AbortSignal,
): Promise<FinalLetter> {
  const path = `${orgLettersPath(orgId)}/${encodeURIComponent(id)}/letter`;
  try {
    return await requestFinalLetter(path, signal);
  } catch (cause) {
    const expired = cause instanceof FinalLetterError && cause.status === 401;
    if (!expired || signal.aborted) throw cause;
    try {
      // Loaded on demand because axiosInstance imports the store. It shares one
      // refresh between callers and logs out if the session has really ended.
      const { refreshToken } = await import('src/app/api/axiosInstance');
      await refreshToken(path, cause);
    } catch {
      throw cause;
    }
    if (signal.aborted) throw cause;
    return requestFinalLetter(path, signal);
  }
}

export const {
  useGetLetterCounselorsQuery,
  useGetStudentLettersQuery,
  useCreateLetterMutation,
  useUpdateLetterMutation,
  useStudentLetterActionMutation,
  useCounselorLettersQuery,
  useCounselorLetterActionMutation,
} = recommendationsApi;
