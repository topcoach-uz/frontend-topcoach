import { afterEach, describe, expect, it, vi } from 'vitest';
import { schoolLabel, usesSchoolAliases } from './schoolDisplay';

describe('school display names', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('defaults to off and only selects the configured student', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', undefined);
    expect(usesSchoolAliases()).toBe(false);
    expect(usesSchoolAliases('one')).toBe(false);
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'one');
    expect(usesSchoolAliases('one')).toBe(true);
    expect(usesSchoolAliases('two')).toBe(false);
  });
  it('preserves other schools, user text and names', () => {
    expect(schoolLabel('TopCoach Demo School')).toBe('TopCoach School');
    expect(schoolLabel('Demo Counselor')).toBe('Counselor');
    expect(schoolLabel('Demo')).toBe('Demo');
    expect(schoolLabel('An essay about Demo School')).toBe('An essay about Demo School');
  });
});
