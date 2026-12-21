import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_SETTINGS_PATH,
  EXPERIENCE_SETTINGS_PATH,
  MEMBERSHIP_BILLING_PATH,
  REFERRALS_SETTINGS_PATH,
  SCHOOL_SETTINGS_PATH,
  canSwitchExperience,
  settingsSection,
} from 'src/lib/accountNavigation';

describe('settings account navigation', () => {
  it.each([null, '', 'unknown', 'Profile', 'studentProfile'])(
    'opens Account when the tab is %j',
    (tab) => {
      expect(settingsSection(tab)).toBe('profile');
    },
  );

  it.each([
    'profile',
    'subscription',
    'school',
    'referrals',
    'experience',
    'notifications',
  ])('keeps the known %s tab', (tab) => {
    expect(settingsSection(tab)).toBe(tab);
  });

  it.each([
    [ACCOUNT_SETTINGS_PATH, 'profile'],
    [SCHOOL_SETTINGS_PATH, 'school'],
    [MEMBERSHIP_BILLING_PATH, 'subscription'],
    [REFERRALS_SETTINGS_PATH, 'referrals'],
    [EXPERIENCE_SETTINGS_PATH, 'experience'],
  ])('routes %s to its own section', (path, section) => {
    const [pathname, query] = path.split('?');
    const params = new URLSearchParams(query);
    expect(pathname).toBe('/student-hub');
    expect(params.get('section')).toBe('account');
    expect(params.get('target')).toBe('settings');
    // The raw tab too: settingsSection would hide a typo behind its default.
    expect(params.get('tab')).toBe(section);
    expect(settingsSection(params.get('tab'))).toBe(section);
  });

  it.each(['SuperAdmin', 'Owner'])('lets %s switch the hub experience', (role) => {
    expect(canSwitchExperience(role)).toBe(true);
  });

  it.each(['Admin', 'Manager', 'Assistant', 'User', 'superadmin', '', null, undefined])(
    'keeps the experience switch from %j',
    (role) => {
      expect(canSwitchExperience(role)).toBe(false);
    },
  );
});
