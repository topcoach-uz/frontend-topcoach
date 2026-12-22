// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import useNavigation from './useNavigation';

const mocks = vi.hoisted(() => ({ schools: vi.fn(), mentors: vi.fn(), path: '/student-hub/overview' }));
vi.mock('src/app/services/student-hub/orgMembershipApi', () => ({ useGetMyOrgMembershipQuery: mocks.schools }));
vi.mock('src/app/services/fullSupportApi', () => ({ useGetMenteeMentorsQuery: mocks.mentors }));
vi.mock('src/app/services/users', () => ({ useGetMeQuery: () => ({ data: { profile: { role: 'Student' } } }) }));
vi.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: mocks.path }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, fallback: string) => fallback ?? key }) }));
vi.mock('src/hooks/useOrgStaff', () => ({ default: () => ({ isOrgStaff: false }) }));
vi.mock('src/app/store', () => ({ useTypedSelector: (selector: (s: unknown) => unknown) => selector({ auth: { isAuthenticated: true } }) }));

const seat = { role: 'student', status: 'active', organization: { status: 'active' } };
beforeEach(() => {
  mocks.path = '/student-hub/overview';
  mocks.schools.mockReturnValue({ currentData: [seat] });
  mocks.mentors.mockReturnValue({ currentData: { data: [] } });
});
afterEach(cleanup);

it('routes a counselor-only student to the school sessions page', () => {
  const links = renderHook(useNavigation).result.current.navLinks;
  expect(links).toContainEqual({ path: '/student-hub/sessions', text: 'Counselor' });
  expect(links.map(l => l.path)).not.toContain('/mentors');
});

it('retains the normal header when there is a mentor, the school expires, or membership cannot be checked', () => {
  const links = () => renderHook(useNavigation).result.current.navLinks.map(l => l.path);
  mocks.mentors.mockReturnValue({ currentData: { data: [{ id: 'mentor' }] } });
  expect(links()).toContain('/mentors');
  mocks.mentors.mockReturnValue({ currentData: { data: [] } });
  mocks.schools.mockReturnValue({ currentData: [{ ...seat, pairingExpiresAt: '2000-01-01' }] });
  expect(links()).toContain('/mentors');
  mocks.schools.mockReturnValue({ currentData: [seat], isError: true });
  expect(links()).toContain('/mentors');
  mocks.schools.mockReturnValue({ currentData: [seat] });
  mocks.path = '/events';
  expect(links()).toContain('/mentors');
});
