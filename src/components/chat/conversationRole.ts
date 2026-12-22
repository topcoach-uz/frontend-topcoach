import type { Conversation } from 'src/app/services/chat/types';
import { schoolLabel, usesSchoolAliases } from 'src/lib/schoolDisplay';

export function conversationLabel(conversation: Conversation | undefined, text: string) {
  return conversation?.conversationType === 'COUNSELOR_STUDENT' && usesSchoolAliases(conversation.studentId)
    ? schoolLabel(text)
    : text;
}

// School owners can start support conversations without a public profile.
// The email is private. Keep these contacts distinct from the named counselor.
export function schoolStaffName(conversation?: Conversation, senderName?: string) {
  if (conversation?.conversationType !== 'COUNSELOR_STUDENT' || !usesSchoolAliases(conversation.studentId)) return;
  const profile = conversation.mentor?.profile;
  const name = profile?.name?.trim() || senderName?.trim();
  if (name) return schoolLabel(name);
  const handle = profile?.username?.trim().replace(/^@/, '');
  return handle ? '@' + handle : 'School staff';
}

export function otherParticipant(conversation?: Conversation, viewerId?: string) {
  if (!conversation || !viewerId) return null;
  if (conversation.mentorId === viewerId) return conversation.student;
  const staff = conversation.mentor;
  const name = schoolStaffName(conversation);
  if (!name || name === staff?.profile?.name) return staff;
  return { ...staff, id: conversation.mentorId, email: '', profile: { ...staff?.profile, name } };
}

// The API stores a counselor in the same participant slot as a mentor.
export function otherParticipantRole(conversation?: Conversation, viewerId?: string) {
  if (!conversation || !viewerId) return '';
  const studentSide = conversation.studentId === viewerId;
  switch (conversation.conversationType) {
    case 'COUNSELOR_STUDENT':
      if (!studentSide) return 'Student';
      return schoolStaffName(conversation) === 'School staff' ? 'School support' : 'School counselor';
    case 'PEER':
      return 'Peer · Study Buddy';
    case 'ADMIN_MENTOR':
      return studentSide ? 'TopCoach Admin' : 'Mentor';
    default:
      return studentSide ? 'Mentor' : 'Student';
  }
}
