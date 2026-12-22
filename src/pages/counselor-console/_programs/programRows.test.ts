import { describe, expect, it } from 'vitest';
import type { StudentProgramsResponse } from 'src/app/services/counselorConsoleApi';
import { isProgramView, programTab, studentProgramRows } from './programRows';

const empty: StudentProgramsResponse = {
  admissions: null, research: null, sat: null, fullSupport: null, majorMatch: null, community: { active: false },
};

describe('counselor program links', () => {
  it('keeps school access distinct from actual involvement or missing data', () => {
    expect(studentProgramRows(empty, [], false).map(row => [row.tab, row.status])).toEqual([
      ['admissions', 'Available'], ['research', 'Available'],
      ['full-support', 'Not involved'], ['early-admissions', 'Not involved'],
    ]);
    expect(studentProgramRows(empty, [], true).every(row => row.status === 'Unknown')).toBe(true);
  });

  it('combines an enrollment with its lesson summary, and opens academic-only records by code', () => {
    const rows = studentProgramRows({
      ...empty, research: { enrolled: true, progress: 25, weeksCompleted: 2, totalWeeks: 8 },
    }, [
      { code: 'research_prep', name: 'Research Prep' },
      { code: 'full_support', name: null },
      { code: 'early_admissions', name: 'Early Admissions' },
      { code: 'coding', name: 'Coding' },
    ], false);
    expect(rows).toHaveLength(5);
    expect(rows.slice(1).every(row => row.academicCode && row.status === 'Involved' && isProgramView(row.tab))).toBe(true);
    expect(rows[1]).toMatchObject({ tab: 'research', progress: 25, academicCode: 'research_prep' });
    expect(rows[4]).toMatchObject({ tab: 'academic-coding', name: 'Coding' });
  });

  it('omits empty program session totals without losing milestones or booked lessons', () => {
    const support = {
      enrolled: true, sessions: { total: 0, completed: 0 }, milestones: { done: 2, total: 5, progress: 40 },
      tasks: { total: 3, pending: 2 }, applications: [],
    };
    const row = () => studentProgramRows({ ...empty, fullSupport: support }, [], false).find(x => x.tab === 'full-support');
    expect(row()).toMatchObject({ meta: '2/5 milestones', progress: 40 });
    support.sessions.total = 1;
    expect(row()?.meta).toBe('2/5 milestones · 0/1 sessions held');
  });

  it('opens SAT and IELTS results in Programs and preserves separate Test preps links', () => {
    const summary = { ...empty, community: { active: true }, sat: {
      enrolled: true, bestScore: 700, lessonsProgress: 0, questionsAttempted: 108, accuracy: 81,
    } };
    const rows = studentProgramRows(summary, [], false, {
      skills: [{ skill: 'listening', attempts: 1, latestBand: 7.5, bestBand: 7.5, lastActivity: null }], recent: [],
    });
    expect(rows.slice(4).map(row => row.tab)).toEqual(['program-sat', 'program-ielts', 'community']);
    expect(rows[4].progress).toBeNull();
    expect(rows[4].meta).toContain('700/800');
    expect(rows.every(row => programTab(row.name) === row.tab && isProgramView(row.tab))).toBe(true);
    expect(['sat', 'ielts', 'profile'].some(isProgramView)).toBe(false);
    expect(programTab('Other')).toBe('programs');
  });
});
