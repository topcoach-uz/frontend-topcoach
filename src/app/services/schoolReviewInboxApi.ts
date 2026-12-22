import { RtkApi } from './api';

export type ReviewQueue = 'review' | 'available' | 'waiting' | 'done';
export type MaterialKind = 'essay' | 'document' | 'task';
export type InboxItem = {
  id: string;
  userId: string;
  studentName: string;
  kind: MaterialKind;
  title: string;
  status: string;
  dueDate: string | null;
  updatedAt: string;
  overdue: boolean;
};
type InboxArgs = {
  orgId: string;
  branchId: string;
  queue: ReviewQueue;
  kind: MaterialKind | 'all';
  page: number;
};
type Inbox = { counts: Record<ReviewQueue, number>; pageSize: number; items: InboxItem[] };

const api = RtkApi.injectEndpoints({
  endpoints: builder => ({
    getSchoolReviewInbox: builder.query<Inbox, InboxArgs>({
      query: ({ orgId, ...params }) => ({
        url: '/org/' + encodeURIComponent(orgId) + '/review-inbox',
        params,
      }),
      providesTags: (_data, _error, { orgId }) => [{ type: 'SchoolReviewInbox', id: orgId }],
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useGetSchoolReviewInboxQuery } = api;
