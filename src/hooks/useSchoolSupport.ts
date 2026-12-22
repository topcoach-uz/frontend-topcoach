import { useEffect, useState } from 'react';
import { useGetMyOrgMembershipQuery } from 'src/app/services/student-hub/orgMembershipApi';
import { useGetMenteeMentorsQuery } from 'src/app/services/fullSupportApi';

const refresh = { refetchOnMountOrArgChange: 30, refetchOnFocus: true, pollingInterval: 60000 };

export function useActiveStudentSchools(enabled: boolean) {
  const [clock, setClock] = useState(Date.now);
  const seats = useGetMyOrgMembershipQuery(undefined, { skip: !enabled, ...refresh });
  const memberships = enabled && !seats.isError ? seats.currentData : undefined;
  useEffect(() => {
    const next = Math.min(...(memberships ?? []).map(s => Date.parse(s.pairingExpiresAt || '')).filter(t => t > Date.now()));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setClock(Date.now()), Math.min(2147483647, next - Date.now() + 10));
    return () => window.clearTimeout(timer);
  }, [memberships, clock]);
  const now = Math.max(clock, Date.now());
  const active = memberships?.filter(s => s.role === 'student' && s.status === 'active' && s.organization?.status === 'active' &&
    (!s.pairingExpiresAt || Date.parse(s.pairingExpiresAt) > now));
  return { active, now, loading: seats.isLoading };
}

export function useNoAssignedMentors(enabled: boolean) {
  const mentors = useGetMenteeMentorsQuery(undefined, { skip: !enabled, ...refresh });
  return enabled && !mentors.isError && mentors.currentData?.data.length === 0;
}

// Never hide mentor features based solely on a school chat in the user's history.
export function useSchoolSupportOnly(enabled: boolean) {
  const { active } = useActiveStudentSchools(enabled);
  return useNoAssignedMentors(!!active?.length);
}
