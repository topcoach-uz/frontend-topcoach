import { useEffect, useState } from 'react';
import { CalendarDays, MessageCircle, School } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useTypedSelector } from 'src/app/store';
import { useGetConversationsQuery } from 'src/app/services/chat/chatApi';
import { useGetMyOrgMembershipQuery } from 'src/app/services/student-hub/orgMembershipApi';
import { useGetMyCounselorMeetingsQuery } from 'src/app/services/orgMeetingsApi';
import { useGetMenteeMentorsQuery } from 'src/app/services/fullSupportApi';
import { applicantLinks } from 'src/lib/applicantWorkspace';
import { confirmedSlot, slotLabel } from 'src/lib/orgMeetings';
import ChatModal from 'src/components/chat/ChatModal';
import { schoolContact, type SchoolContact } from './schoolContact';
import './schoolCounselor.scss';

export function useSchoolCounselor() {
  const id = useTypedSelector(s => s.auth.profile?.id) ?? '';
  const [clock, setClock] = useState(Date.now);
  const seats = useGetMyOrgMembershipQuery(undefined, { skip: !id, refetchOnMountOrArgChange: 30, refetchOnFocus: true, pollingInterval: 60000 });
  const memberships = seats.isError ? undefined : seats.currentData;
  const meetings = useGetMyCounselorMeetingsQuery(id, { skip: !id || !memberships?.length, refetchOnMountOrArgChange: 30, pollingInterval: 60000 });
  const rows = meetings.isError ? undefined : meetings.currentData;
  const chats = useGetConversationsQuery(undefined, { skip: !id || !rows?.length, refetchOnMountOrArgChange: 30, refetchOnFocus: true });
  useEffect(() => {
    const next = Math.min(...(memberships ?? []).map(s => Date.parse(s.pairingExpiresAt || '')).filter(t => t > Date.now()));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.min(2147483647, next - Date.now() + 10));
    return () => window.clearTimeout(timer);
  }, [memberships, clock]);
  const counselor = schoolContact(id, memberships ?? [], rows ?? [], chats.isError ? [] : chats.currentData?.conversations ?? [], Math.max(clock, Date.now()));
  return { counselor, loading: seats.isLoading || meetings.isLoading };
}

export function useCounselorOnly() {
  const { counselor } = useSchoolCounselor();
  const mentors = useGetMenteeMentorsQuery(undefined, { skip: !counselor, refetchOnMountOrArgChange: 30, refetchOnFocus: true, pollingInterval: 60000 });
  return !mentors.isError && mentors.currentData?.data.length === 0 ? counselor : null;
}

export function SchoolCounselorCard({ counselor }: { counselor: SchoolContact }) {
  const [chat, setChat] = useState<string | null>(null);
  const { pathname } = useLocation();
  const { school, name, meeting, conversationId } = counselor;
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
