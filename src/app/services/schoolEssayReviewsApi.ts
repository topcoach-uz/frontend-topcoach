import { RtkApi } from './api';

export interface SchoolEssayReview {
  id: string;
  orgId: string;
  studentUserId: string;
  counselorUserId: string;
  essayId: string;
  essayStatus: string;
  schoolName: string;
  counselorName: string;
  status: 'revision_requested' | 'feedback_sent' | 'ready' | 'returned';
  createdAt: string;
  updatedAt: string;
  dueDate: string | null;
  snapshotTitle: string;
  snapshotPrompt: string;
  snapshotContent: string;
  snapshotVersion: number;
  snapshotWordCount: number;
  feedback: string | null;
  paragraphIndex: number | null;
  returnedAt: string | null;
  returnedContent: string | null;
}

export type SchoolEssaySummary = Pick<SchoolEssayReview,
  'id' | 'studentUserId' | 'essayId' | 'essayStatus' | 'snapshotTitle' | 'counselorName' |
  'schoolName' | 'dueDate' | 'status' | 'createdAt' | 'updatedAt' | 'orgId' | 'counselorUserId'>;

export function essayParagraphs(content: string) {
  return content.split(/\r?\n+/).map(line => line.trim()).filter(Boolean);
}

type StudentScope = { orgId: string; userId: string };
export type SendSchoolEssayReviewArgs = StudentScope & {
  essayId: string;
  decision: Exclude<SchoolEssayReview['status'], 'returned'>;
  feedback?: string;
  paragraphIndex?: number;
  dueDate?: string;
  expectedContent: string;
  previousId?: string;
};

function studentPath({ orgId, userId }: StudentScope) {
  return '/org/' + encodeURIComponent(orgId) + '/students/' + encodeURIComponent(userId) + '/essay-reviews';
}

export const schoolEssayReviewsApi = RtkApi.injectEndpoints({
  endpoints: builder => ({
    getSchoolEssayReviews: builder.query<SchoolEssayReview[], StudentScope>({
      query: scope => ({ url: studentPath(scope) }),
      providesTags: (_data, _error, { orgId, userId }) => [
        { type: 'SchoolEssayReviews', id: orgId + '/' + userId },
      ],
      keepUnusedDataFor: 0,
    }),
    sendSchoolEssayReview: builder.mutation<SchoolEssayReview, SendSchoolEssayReviewArgs>({
      query: ({ orgId, userId, essayId, ...body }) => ({
        url: studentPath({ orgId, userId }) + '/' + encodeURIComponent(essayId),
        method: 'POST',
        body,
      }),
      invalidatesTags: (_data, _error, { orgId, userId }) => [
        { type: 'SchoolEssayReviews', id: orgId + '/' + userId },
        { type: 'SchoolReviewInbox', id: orgId },
      ],
    }),
    getMySchoolEssaySummaries: builder.query<SchoolEssaySummary[], void>({
      query: () => ({ url: '/school-essay-reviews/me', params: { summary: true } }),
      providesTags: [{ type: 'SchoolEssayReviews', id: 'ME' }],
      keepUnusedDataFor: 0,
    }),
    getMySchoolEssayReviews: builder.query<SchoolEssayReview[], string>({
      query: essayId => ({ url: '/school-essay-reviews/me', params: { essayId } }),
      providesTags: [{ type: 'SchoolEssayReviews', id: 'ME' }],
      keepUnusedDataFor: 0,
    }),
    returnSchoolEssayRevision: builder.mutation<SchoolEssayReview, { id: string; expectedContent: string }>({
      query: ({ id, expectedContent }) => ({
        url: '/school-essay-reviews/' + encodeURIComponent(id) + '/return',
        method: 'POST',
        body: { expectedContent },
      }),
      invalidatesTags: ['SchoolEssayReviews', 'SchoolReviewInbox'],
    }),
  }),
});

export const {
  useGetSchoolEssayReviewsQuery,
  useSendSchoolEssayReviewMutation,
  useGetMySchoolEssayReviewsQuery,
  useGetMySchoolEssaySummariesQuery,
  useReturnSchoolEssayRevisionMutation,
} = schoolEssayReviewsApi;
