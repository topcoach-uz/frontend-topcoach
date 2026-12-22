import { describe, expect, it } from 'vitest';
import type { OrgMeeting } from 'src/app/services/orgMeetingsApi';
import type { Conversation } from 'src/app/services/chat/types';
import type { StudentOrgMembership } from 'src/app/services/student-hub/orgMembershipApi';
import { schoolContact } from './schoolContact';

const seat = { role: 'student', status: 'active', organization: { id: 'a', name: 'School A', status: 'active' } } as StudentOrgMembership;
const meeting = { id: 'm', counselorUserId: 'c', counselorName: 'Sam', studentUserId: 's', orgId: 'a', status: 'proposed', slots: [{ startsAt: '2030-01-01' }] } as OrgMeeting;
const chat = { id: 'chat', studentId: 's', mentorId: 'c', conversationType: 'COUNSELOR_STUDENT' } as Conversation;
const now = Date.parse('2026-12-17');
describe('School counselor context', () => {
  it('only links the existing counselor conversation, even if a mentor thread exists too', () => {
    expect(schoolContact('s', [seat], [meeting], [{...chat, id: 'other', conversationType:'MENTOR_STUDENT'}, chat], now))
      .toMatchObject({name:'Sam', school:'School A', conversationId:'chat'});
  });
  it('does not infer counselor identity from chat history alone or another school', () => {
    for (const meetings of [[], [{...meeting, orgId:'b'}], [{...meeting, studentUserId:'other'}]]) {
      expect(schoolContact('s', [seat], meetings, [chat], now)).toEqual({name:'',school:'School A'});
    }
  });
  it('drops inactive or expired seats, even with cached meetings', () => {
    for (const row of [{...seat, pairingExpiresAt:'2026-12-16'}, {...seat, status:'archived'}, {...seat,role:'owner'}]) {
      expect(schoolContact('s', [row], [meeting], [chat], now)).toBeNull();
    }
  });
  it('never opens another student’s conversation', () => {
    expect(schoolContact('s', [seat], [meeting], [{...chat,studentId:'other'}], now)?.conversationId).toBeUndefined();
  });
});
