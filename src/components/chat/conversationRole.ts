import type { Conversation } from 'src/app/services/chat/types';

// The API stores a counselor in the same participant slot as a mentor.
export function otherParticipantRole(conversation?: Conversation, viewerId?: string) {
  if (!conversation || !viewerId) return '';
  const studentSide = conversation.studentId === viewerId;
  switch (conversation.conversationType) {
    case 'COUNSELOR_STUDENT':
      return studentSide ? 'School counselor' : 'Student';
    case 'PEER':
      return 'Peer · Study Buddy';
    case 'ADMIN_MENTOR':
      return studentSide ? 'TopCoach Admin' : 'Mentor';
    default:
      return studentSide ? 'Mentor' : 'Student';
  }
}
