import { describe, expect, it } from 'vitest';
import { profileDegreeDraft, profileSetupLink } from './profileSetup';

describe('Overview profile setup navigation', () => {
  it('opens the academic editor with an explicit setup intent and requested degree', () => {
    const url = new URL(profileSetupLink('master'), 'http://localhost');
    expect(url.pathname).toBe('/student-hub');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      section: 'others',
      target: 'profile',
      tab: 'academic',
      start: '1',
      degree: 'master',
    });
    expect(
      new URL(profileSetupLink(), 'http://localhost').searchParams.has(
        'degree',
      ),
    ).toBe(false);
  });
  it('allows only supported degrees and never overrides a saved or read-only profile', () => {
    expect(profileDegreeDraft('master')).toBe('master');
    expect(profileDegreeDraft('bachelor')).toBe('bachelor');
    for (const value of [null, '', 'phd', 'MASTER'])
      expect(profileDegreeDraft(value)).toBeNull();
    expect(profileDegreeDraft('master', 'bachelor')).toBeNull();
    expect(profileDegreeDraft('bachelor', 'master')).toBeNull();
    expect(profileDegreeDraft('master', null, true)).toBeNull();
  });
});
