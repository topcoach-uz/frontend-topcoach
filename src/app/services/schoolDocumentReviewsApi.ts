import { RtkApi } from './api';

export type SchoolDocumentReview = {
  id: string;
  orgId: string;
  schoolName: string;
  studentUserId: string;
  counselorUserId: string;
  counselorName: string;
  documentId: string;
  versionId: string;
  version: number;
  fileName: string;
  documentUpdatedAt: string;
  isCurrent: boolean;
  status: 'approved' | 'revision_requested';
  feedback: string | null;
  createdAt: string;
};

type Scope = { orgId: string; userId: string };
type Decision = Scope & {
  documentId: string;
  expectedUpdatedAt: string;
  decision: SchoolDocumentReview['status'];
  feedback?: string;
};

function path({ orgId, userId }: Scope) {
  return '/org/' + encodeURIComponent(orgId) + '/students/' + encodeURIComponent(userId) + '/document-reviews';
}

const api = RtkApi.injectEndpoints({
  endpoints: builder => ({
    getSchoolDocumentReviews: builder.query<SchoolDocumentReview[], Scope>({
      query: scope => ({ url: path(scope) }),
      providesTags: (_data, _error, { orgId, userId }) => [
        { type: 'SchoolDocumentReviews', id: orgId + '/' + userId },
      ],
      keepUnusedDataFor: 0,
    }),
    reviewSchoolDocument: builder.mutation<SchoolDocumentReview, Decision>({
      query: ({ orgId, userId, documentId, ...body }) => ({
        url: path({ orgId, userId }) + '/' + encodeURIComponent(documentId),
        method: 'POST',
        body,
      }),
      invalidatesTags: (_data, _error, { orgId, userId }) => [
        { type: 'SchoolDocumentReviews', id: orgId + '/' + userId },
        { type: 'SchoolReviewInbox', id: orgId },
      ],
    }),
    getMySchoolDocumentReviews: builder.query<SchoolDocumentReview[], void>({
      query: () => ({ url: '/school-document-reviews/me' }),
      keepUnusedDataFor: 0,
    }),
  }),
});
export const { useGetSchoolDocumentReviewsQuery, useReviewSchoolDocumentMutation, useGetMySchoolDocumentReviewsQuery } = api;
