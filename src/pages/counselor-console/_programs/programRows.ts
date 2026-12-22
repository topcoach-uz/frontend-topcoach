import type { StudentIeltsDetail, StudentProgramsResponse } from 'src/app/services/counselorConsoleApi';
import type { MentorAssignments } from 'src/app/services/student-hub/studentJourneyReadonlyApi';

const catalog = [
  ['admissions', 'Admissions'],
  ['research', 'Research Prep'],
  ['full-support', 'Full Support'],
  ['early-admissions', 'Early Admissions'],
  ['program-sat', 'SAT'],
  ['program-ielts', 'IELTS'],
  ['major-match', 'Major Match'],
  ['community', 'Community'],
] as const;

function normalize(name: string) {
  return name.trim().toLowerCase().replace(/[ _-]+/g, '-');
}

export function programTab(name: string): string {
  const key = normalize(name);
  return catalog.find(([tab, label]) => key === tab || key === normalize(label))?.[0] ?? 'programs';
}

export function isProgramView(view: string) {
  return view.startsWith('academic-') || catalog.some(([tab]) => tab === view);
}

interface Row {
  name: string;
  tab: string;
  status: 'Involved' | 'Available' | 'Not involved' | 'Unknown';
  meta?: string;
  progress?: number | null;
  academicCode?: string;
}

export function studentProgramRows(
  summary: StudentProgramsResponse | undefined,
  enrollments: MentorAssignments['programs'],
  assignmentsError: boolean,
  ielts?: StudentIeltsDetail,
): Row[] {
  const rows = new Map<string, Row>();
  const { admissions, research, fullSupport, sat, majorMatch, community } = summary ?? {};
  const practices = ielts?.skills.reduce((sum, skill) => sum + skill.attempts, 0) ?? 0;
  const activity: Record<string, Pick<Row, 'meta' | 'progress'> | null | undefined> = {
    admissions: admissions && {
      progress: admissions.progress,
      meta: admissions.lessons.completed + '/' + admissions.lessons.total + ' lessons',
    },
    research: research && {
      progress: research.progress,
      meta: research.weeksCompleted + '/' + research.totalWeeks + ' weeks submitted',
    },
    'full-support': fullSupport && {
      progress: fullSupport.milestones.total ? fullSupport.milestones.progress : null,
      meta: [
        fullSupport.milestones.total > 0 && fullSupport.milestones.done + '/' + fullSupport.milestones.total + ' milestones',
        fullSupport.sessions.total > 0 && fullSupport.sessions.completed + '/' + fullSupport.sessions.total + ' sessions held',
      ].filter(Boolean).join(' · '),
    },
    'program-sat': sat && {
      progress: sat.lessonsProgress || null,
      meta: sat.questionsAttempted + ' questions attempted' + (sat.bestScore ? ' · Best section ' + sat.bestScore + '/800' : ''),
    },
    'program-ielts': practices ? { meta: practices + (practices === 1 ? ' practice submission' : ' practice submissions') } : null,
    'major-match': majorMatch && {
      meta: majorMatch.assessments + (majorMatch.assessments === 1 ? ' assessment' : ' assessments') +
        (majorMatch.latestRiasecCode ? ' · ' + majorMatch.latestRiasecCode : ''),
    },
    community: community?.active ? { meta: 'Active member' } : null,
  };
  for (const [tab, name] of catalog) {
    const available = tab === 'admissions' || tab === 'research';
    if (activity[tab]) rows.set(tab, { tab, name, status: 'Involved', ...activity[tab] });
    else if (available || tab === 'full-support' || tab === 'early-admissions') {
      rows.set(tab, { tab, name, status: assignmentsError ? 'Unknown' : available ? 'Available' : 'Not involved' });
    }
  }
  for (const { code, name } of enrollments) {
    const known = programTab(code);
    const tab = known === 'programs' ? 'academic-' + code : known;
    const label = catalog.find(([key]) => key === tab)?.[1] ?? name ?? code.replace(/_/g, ' ');
    rows.set(tab, { name: label, tab, ...rows.get(tab), status: 'Involved', academicCode: code });
  }
  return Array.from(rows.values());
}
