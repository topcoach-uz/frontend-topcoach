import { RtkApi } from './api';

export type MeetingScope = { orgId: string; userId: string };

export type MeetingProposal = {
  title: string;
  agenda?: string;
  mode: 'online' | 'offline';
  meetingUrl?: string;
  location?: string;
  durationMin: number;
  slots: string[];
};

export type MeetingSlot = { id: string; startsAt: string; endsAt: string };

export type OrgMeeting = {
  id: string;
  orgId: string;
  studentUserId: string;
  counselorUserId: string;
  counselorName: string;
  studentName: string;
  organizationName: string;
  title: string;
  agenda: string | null;
  mode: MeetingProposal['mode'];
  meetingUrl: string | null;
  location: string | null;
  durationMin: number;
  status: 'proposed' | 'scheduled' | 'declined' | 'cancelled' | 'expired';
  confirmedSlotId: string | null;
  slots: MeetingSlot[];
  createdAt: string;
};

const counselorUrl = ({ orgId, userId }: MeetingScope) =>
  `/org/${encodeURIComponent(orgId)}/students/${encodeURIComponent(userId)}/meetings`;
const counselorTag = ({ orgId, userId }: MeetingScope) => ({
  type: 'OrgMeetings',
  id: `${orgId}:${userId}`,
});
const studentTag = (userId: string) => ({ type: 'OrgMeetings', id: `me:${userId}` });

export const orgMeetingsApi = RtkApi.injectEndpoints({
  endpoints: (builder) => ({
    getCounselorMeetings: builder.query<OrgMeeting[], MeetingScope>({
      query: counselorUrl,
      // Each organizer sees only their own sessions, even on shared school devices.
      keepUnusedDataFor: 0,
      providesTags: (_, __, scope) => [counselorTag(scope)],
    }),
    proposeCounselorMeeting: builder.mutation<OrgMeeting, MeetingScope & { proposal: MeetingProposal }>({
      query: ({ proposal, ...scope }) => ({ url: counselorUrl(scope), method: 'POST', body: proposal }),
      invalidatesTags: (_, __, scope) => [counselorTag(scope)],
    }),
    cancelCounselorMeeting: builder.mutation<OrgMeeting, MeetingScope & { meetingId: string }>({
      query: ({ meetingId, ...scope }) => ({
        url: `${counselorUrl(scope)}/${encodeURIComponent(meetingId)}/cancel`,
        method: 'POST',
      }),
      invalidatesTags: (_, __, scope) => [counselorTag(scope)],
    }),
    // The account ID separates caches. The server uses the signed-in student only.
    getMyCounselorMeetings: builder.query<OrgMeeting[], string>({
      query: () => '/org-meetings/me',
      providesTags: (_, __, userId) => [studentTag(userId)],
    }),
    respondToCounselorMeeting: builder.mutation<
      OrgMeeting,
      { userId: string; meetingId: string } & ({ action: 'confirm'; slotId: string } | { action: 'decline' })
    >({
      query: (reply) => ({
        url: `/org-meetings/${encodeURIComponent(reply.meetingId)}/${reply.action}`,
        method: 'POST',
        body: reply.action === 'confirm' ? { slotId: reply.slotId } : undefined,
      }),
      invalidatesTags: (_, __, { userId }) => [studentTag(userId)],
    }),
  }),
});

export const {
  useGetCounselorMeetingsQuery,
  useProposeCounselorMeetingMutation,
  useCancelCounselorMeetingMutation,
  useGetMyCounselorMeetingsQuery,
  useRespondToCounselorMeetingMutation,
} = orgMeetingsApi;
