import type { Conversation } from 'src/app/services/chat/types';
import type { OrgMeeting } from 'src/app/services/orgMeetingsApi';
import type { StudentOrgMembership } from 'src/app/services/student-hub/orgMembershipApi';
import { confirmedSlot, splitMeetings } from 'src/lib/orgMeetings';
import { schoolLabelFor } from './schoolTaskLabels';

export type SchoolContact = {
  name: string;
  school: string;
  conversationId?: string;
  meeting?: OrgMeeting;
};

// A thread can outlive a school pairing. Use a currently scoped meeting to
// establish the counselor's identity before linking to a private conversation.
export function schoolContact(
  userId: string,
  seats: StudentOrgMembership[],
  meetings: OrgMeeting[],
  conversations: Conversation[],
  now: number,
): SchoolContact | null {
  if (!userId) return null;
  const active = seats.filter(s => s.role === 'student' && s.status === 'active' && s.organization?.status === 'active' &&
    (!s.pairingExpiresAt || Date.parse(s.pairingExpiresAt) > now));
  if (!active.length) return null;
  const label = schoolLabelFor(userId);
  const scoped = meetings.filter(m => m.studentUserId === userId && m.counselorUserId && active.some(s => s.organization.id === m.orgId));
  const { upcoming, pending, history } = splitMeetings(scoped, now);
  const next = upcoming.find(m => confirmedSlot(m)) ?? pending[0];
  const contact = next ?? history.find(m => m.status === 'scheduled');
  if (!contact) return { name: '', school: active.map(s => label(s.organization.name)).join(' · ') };
  const thread = conversations.find(c => c.conversationType === 'COUNSELOR_STUDENT' &&
    c.studentId === userId && c.mentorId === contact.counselorUserId);
  return {
    school: label(active.find(s => s.organization.id === contact.orgId)!.organization.name),
    name: label(contact.counselorName),
    conversationId: thread?.id,
    meeting: next,
  };
}
