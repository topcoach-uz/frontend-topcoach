import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CounselorConsoleLayout from './CounselorConsoleLayout';

vi.mock('src/lib/adminPanel', () => ({ adminPanelUrl: '/' }));
vi.mock('src/app/store', () => ({ useAppDispatch: vi.fn(), useTypedSelector: vi.fn() }));
vi.mock('src/app/slices/authSlice', () => ({ logout: vi.fn() }));
vi.mock('src/app/api/Api', () => ({ MEDIA_TAGS: {} }));
vi.mock('src/app/services/users', () => ({
  useGetMeQuery: () => ({ data: { profile: { name: 'Demo Counselor' } } }),
}));
vi.mock('src/lib/orgStaff', () => ({ resolveOrgStaffStatus: () => ({ isOrgStaff: false }) }));
vi.mock('./components/CounselorTelegramAlerts', () => ({ default: () => null }));
vi.mock('./CounselorConsoleContext', () => ({
  useCounselorConsole: () => {
    const org = { id: 'school', name: 'TopCoach Demo School', status: 'active' };
    return { org, orgId: org.id, orgs: [{ organization: org }], role: 'counselor' };
  },
}));

const render = (path: string) => renderToStaticMarkup(
  <StaticRouter location={'/counselor-console' + path}><CounselorConsoleLayout /></StaticRouter>,
);

describe('School labels in counselor navigation', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('limits the school and signed-in counselor labels to the selected student route', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'selected');
    const html = render('/students/selected?tab=report');
    expect(html).toContain('TopCoach School');
    expect(html).toContain('title="Counselor"');
    expect(html).not.toMatch(/demo/i);
    for (const path of ['/students/other', '/students', '?userId=selected']) {
      const unchanged = render(path);
      expect(unchanged).toContain('TopCoach Demo School');
      expect(unchanged).toContain('Demo Counselor');
    }
  });
});
