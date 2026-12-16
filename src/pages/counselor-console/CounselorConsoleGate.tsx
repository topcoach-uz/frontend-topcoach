import { useState } from 'react';
import { createPath, Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom';
import { Alert } from 'antd';
import ChatModal from 'src/components/chat/ChatModal';
import { useGetConversationQuery, useGetThreadsQuery } from 'src/app/services/chat/chatApi';
import { resolveOrgStaffStatus } from 'src/lib/orgStaff';
import { counselorAlert, signInForCounselorAlert } from 'src/lib/router/counselorAlert';
import Loader from 'src/components/loader';
import { useTypedSelector } from 'src/app/store';
import { useGetMeQuery } from 'src/app/services/users';
import { useGetMyOrgsQuery } from 'src/app/services/counselorConsoleApi';
import { CounselorConsoleProvider } from './CounselorConsoleContext';

/**
 * Gate for `/counselor-console`. Entry is allowed when the signed-in user is a
 * SuperAdmin/Owner (platform staff previewing) OR is a member of at least one
 * organization. Everyone else is bounced to the student hub. The existing
 * `/school-counselor` surface is untouched — this runs in parallel until the
 * cutover.
 */
export default function CounselorConsoleGate() {
  const path = createPath(useLocation());
  const isAuthenticated = useTypedSelector((state) => state.auth.isAuthenticated);
  const userProfile = useTypedSelector((state) => state.auth.profile);

  const { data: userData, isLoading: profileLoading } = useGetMeQuery(undefined, {
    skip: !isAuthenticated,
  });
  const currentUser = userData || userProfile;
  const managementRole = (currentUser as { managementRole?: string } | undefined)
    ?.managementRole;
  const isSuperAdmin = managementRole === 'SuperAdmin' || managementRole === 'Owner';

  const {
    data: orgs,
    isLoading: orgsLoading,
    isFetching: orgsFetching,
  } = useGetMyOrgsQuery(undefined, { skip: !isAuthenticated });

  if (!isAuthenticated) {
    return <Navigate to={signInForCounselorAlert(path) ?? '/auth/signin'} replace />;
  }

  // Wait for both the profile (for SuperAdmin detection) and the org
  // membership before deciding — otherwise a legitimate counselor could be
  // bounced to /student-hub on the first frame before orgs resolve.
  if ((profileLoading && !currentUser) || orgsLoading || (orgsFetching && !orgs)) {
    return <Loader height="60vh" />;
  }

  const memberships = orgs ?? [];
  const canEnter = isSuperAdmin || memberships.length > 0;

  if (!canEnter) {
    return <Navigate to="/student-hub" replace />;
  }

  const alert = counselorAlert(path);
  const canOpenChat = alert?.conversationId && resolveOrgStaffStatus(
    managementRole,
    memberships.filter(m => m.organization.id === alert.orgId),
  ).isOrgStaff;

  return (
    <CounselorConsoleProvider orgs={memberships}>
      {canOpenChat && currentUser?.id && (
        <CounselorAlertChat
          key={`${alert.conversationId}:${alert.threadId}`}
          id={alert.conversationId}
          threadId={alert.threadId}
          userId={currentUser.id}
        />
      )}
      <Outlet />
    </CounselorConsoleProvider>
  );
}

// Resolve the existing conversation before mounting a messenger that marks
// messages read. Following a link should never start a new conversation.
function CounselorAlertChat({ id, threadId, userId }: {
  id: string;
  threadId: string | null;
  userId: string;
}) {
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState(id);
  const [thread, setThread] = useState(threadId);
  const { currentData: chat, isLoading, isError } = useGetConversationQuery(id);
  const threads = useGetThreadsQuery(id, { skip: !threadId });
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete('conversationId');
    next.delete('threadId');
    setParams(next, { replace: true, preventScrollReset: true });
  };

  if (isLoading || threads.isLoading) return null;
  const invalidThread = threadId && !threads.currentData?.threads.some(t => t.id === threadId);
  if (isError || invalidThread || chat?.conversationType !== 'COUNSELOR_STUDENT' || chat.mentorId !== userId) {
    return <Alert type="warning" message="This chat is unavailable." closable onClose={close} />;
  }
  return (
    <ChatModal
      open
      conversationId={selected}
      threadId={thread}
      onConversationChange={setSelected}
      onThreadChange={setThread}
      onClose={close}
    />
  );
}
