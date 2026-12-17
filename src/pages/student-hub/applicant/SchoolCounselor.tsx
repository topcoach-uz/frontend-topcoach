import { useState } from 'react';
import { CalendarDays, MessageCircle, School } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useTypedSelector } from 'src/app/store';
import { useGetConversationsQuery } from 'src/app/services/chat/chatApi';
import { useActiveStudentSchools, useNoAssignedMentors } from 'src/hooks/useSchoolSupport';
import { useGetMyCounselorMeetingsQuery } from 'src/app/services/orgMeetingsApi';
import { applicantLinks } from 'src/lib/applicantWorkspace';
import { confirmedSlot, slotLabel } from 'src/lib/orgMeetings';
import ChatModal from 'src/components/chat/ChatModal';
import { schoolContact, type SchoolContact } from './schoolContact';
import { schoolTaskLabels } from './schoolTaskLabels';
import './schoolCounselor.scss';

export function useSchoolCounselor() {
  const id = useTypedSelector(s => s.auth.profile?.id) ?? '';
  const { active: memberships, now, loading } = useActiveStudentSchools(!!id);
  const meetings = useGetMyCounselorMeetingsQuery(id, { skip: !id || !memberships?.length, refetchOnMountOrArgChange: 30, pollingInterval: 60000 });
  const rows = meetings.isError ? undefined : meetings.currentData;
  const chats = useGetConversationsQuery(undefined, { skip: !id || !rows?.length, refetchOnMountOrArgChange: 30, refetchOnFocus: true });
  const counselor = schoolContact(id, memberships ?? [], rows ?? [], chats.isError ? [] : chats.currentData?.conversations ?? [], now);
  return { counselor, loading: loading || meetings.isLoading };
}

export function useCounselorOnly() {
  const { counselor } = useSchoolCounselor();
  return useNoAssignedMentors(!!counselor) ? counselor : null;
}

export function SchoolCounselorCard({ counselor }: { counselor: SchoolContact }) {
  const [chat, setChat] = useState<string | null>(null);
  const { pathname } = useLocation();
  const { meeting, conversationId } = counselor;
  const { school, name } = schoolTaskLabels(counselor.school, counselor.name);
  const slot = meeting && confirmedSlot(meeting);
  const link = applicantLinks.sessions + (meeting ? '?meeting=' + encodeURIComponent(meeting.id) : '');
  return (
    <section className="school-contact" aria-label="Your school counselor">
      <div className="school-contact__identity">
        <span className="school-contact__icon" aria-hidden><School size={22} /></span>
        <div>
          <span className="school-contact__label">School counselor</span>
          <h3>{name || school}</h3>
          {name && <p>{school}</p>}
        </div>
      </div>
      {slot && <p className="school-contact__date"><CalendarDays size={16} aria-hidden />{slotLabel(slot)}</p>}
      <div className="school-contact__actions">
        {conversationId && <button type="button" onClick={() => setChat(conversationId)}><MessageCircle size={16} aria-hidden /> Message counselor</button>}
        {pathname !== applicantLinks.sessions && <Link to={link}>{meeting?.status === 'proposed' ? 'Choose a time' : 'View sessions'}</Link>}
      </div>
      {conversationId && chat !== null && <ChatModal conversationId={chat} open onClose={() => setChat(null)} onConversationChange={setChat} openToGeneralConversation />}
    </section>
  );
}
