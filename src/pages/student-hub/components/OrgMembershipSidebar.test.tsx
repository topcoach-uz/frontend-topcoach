// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OrgMembershipSidebar from './OrgMembershipSidebar';
import OrgMembershipCard from './OrgMembershipCard';

vi.mock('src/app/store', () => ({ useTypedSelector: () => 'student' }));
vi.mock('src/components/loader', () => ({ LoaderBlock: () => null }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }) }));
vi.mock('src/app/services/student-hub/orgMembershipApi', () => ({
  useGetMyOrgMembershipQuery: () => ({ data: [
    { organization: { id: 'a', name: 'TopCoach Demo School' } },
    { organization: { id: 'b', name: 'Another School' } },
  ] }),
}));

afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

it.each([
  ['student', 'TopCoach School'],
  ['other', 'TopCoach Demo School'],
])('scopes navigation, settings, and card names to the configured account %s', (selected, expected) => {
  vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', selected);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <OrgMembershipSidebar />
    <OrgMembershipSidebar details />
    <OrgMembershipCard />
  </MemoryRouter>);
  expect(screen.getByRole('link', { name: expected }).title).toBe(expected);
  expect(screen.getAllByText(expected)).toHaveLength(3);
  expect(screen.getAllByText('Another School')).toHaveLength(3);
});
