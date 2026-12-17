import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
const state = vi.hoisted(() => ({ tab: 'trend', analytics: {} as any, dashboard: {} as any, charts: [] as any[] }));
vi.mock('react', async (importOriginal) => {
  const real: any = await importOriginal();
  return { ...real, useState: (initial: any) => initial === 'trend' ? [state.tab, () => {}] : initial === '90d' ? ['30d', () => {}] : real.useState(initial) };
});
vi.mock('../CounselorConsoleContext', () => ({ useCounselorConsole: () => ({ org: { name: 'School' }, orgId: 'school', branchId: 'all' }) }));
vi.mock('src/app/services/counselorConsoleApi', () => ({ useGetOrgAnalyticsQuery: () => ({ data: state.analytics }), useGetOrgDashboardQuery: () => ({ data: state.dashboard }) }));
// The shared loader reads theme colours from the redux store (localStorage at import time); not under test here.
vi.mock('../charts/ccEcharts', async (importOriginal) => ({ ...await importOriginal<any>(), CcChart: ({ option }: any) => { state.charts.push(option); return null; } }));
import AnalyticsPage from './AnalyticsPage';

beforeEach(() => {
 state.tab = 'trend'; state.charts = [];
 state.analytics = { range: '30d', enrollmentTrends: [{ month: '2026-11', count: 9 }, { month: '2026-12', count: 0 }], historyScope: 'organization', history: [], programs: { byProgram: [], progressDistribution: [], communityMembers: 9, satPractice: { students: 2, sessions: 2, questionAttempts: 54 } }, engagement: { lastActiveCohorts: [], weeklyActive: [], messagesSent: 0 }, ai: { majorMatchAttempts: 0, majorMatchCompleted: 0, usageByType: [] }, coins: { totalEarned: 490, totalRedeemed: 0, topEarners: [] }, sessions: { booked: 0, attended: 0, attendanceMarked: 0, upcoming: 0, byMonth: [{ month: '2026-11', count: 0 }, { month: '2026-12', count: 0 }] } };
 state.dashboard = { totalStudents: 9, activeStudents: 9, avgProgress: 1, newThisMonth: 0, enrollmentTrends: [{ month: '2026-11', count: 9 }, { month: '2026-12', count: 0 }] };
});
describe('Production analytics display regressions', () => {
 it('uses rolling-window joins from analytics instead of only December', () => {
  const html = renderToStaticMarkup(<AnalyticsPage />);
  expect(html).toContain('last 30 days');
  expect(state.charts.some((chart) => JSON.stringify(chart.series?.[0]?.data) === '[9,0]')).toBe(true);
 });
 it('shows a branch-specific history explanation without promising org-wide trends', () => {
  state.analytics.historyScope = 'branch';
  expect(renderToStaticMarkup(<AnalyticsPage />)).toContain('Historical trends are not available for branch-filtered data.');
 });
 it('shows the true empty state when all session buckets are zero', () => {
  state.tab = 'sessions';
  const html = renderToStaticMarkup(<AnalyticsPage />);
  expect(html).toContain('No sessions yet'); expect(html).not.toContain('Attendance rate');
 });
 it('uses only marked sessions in the attendance rate and avoids calling unmarked sessions missed', () => {
  state.tab = 'sessions'; state.analytics.sessions = { booked: 3, attended: 1, attendanceMarked: 1, upcoming: 0, byMonth: [{ month: '2026-11', count: 3 }] };
  const html = renderToStaticMarkup(<AnalyticsPage />);
  expect(html).toContain('1 of 1 sessions with recorded attendance');
  expect(html).toContain('Not confirmed as attended'); expect(html).not.toContain('Cancelled or missed');
 });
 it('reports SAT practice separately from paid course enrollment', () => {
  state.tab = 'programs';
  const html = renderToStaticMarkup(<AnalyticsPage />);
  expect(html).toContain('SAT practice students'); expect(html).toContain('54 question attempts to date');
 });
});
