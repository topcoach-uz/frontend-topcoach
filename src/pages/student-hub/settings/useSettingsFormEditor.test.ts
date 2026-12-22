import { describe, expect, it } from 'vitest';
import { cloneSettingsValues, settingsSnapshot } from './useSettingsFormEditor';

describe('settings edit comparisons', () => {
  it('does not create edits from optional blanks or untouched placeholder rows', () => {
    expect(settingsSnapshot({ city: null, languages: [] })).toBe(settingsSnapshot({
      city: '', state: undefined, languages: [{ language: undefined, proficiency: undefined }],
    }));
    expect(settingsSnapshot({ greScore: undefined })).toBe(settingsSnapshot({ greScore: null }));
  });
  it('still detects clearing a saved field, changing false or zero, and removing a real row', () => {
    expect(settingsSnapshot({ city: 'Tashkent' })).not.toBe(settingsSnapshot({ city: '' }));
    expect(settingsSnapshot({ aid: false, score: 0 })).not.toBe(settingsSnapshot({}));
    expect(settingsSnapshot({ languages: [{ language: 'Uzbek', proficiency: 'native' }] }))
      .not.toBe(settingsSnapshot({ languages: [] }));
  });
  it('keeps list order and partially completed rows significant', () => {
    expect(settingsSnapshot({ languages: [{ language: 'Uzbek' }] })).not.toBe(settingsSnapshot({ languages: [] }));
    expect(settingsSnapshot({ interests: ['Art', 'Music'] })).not.toBe(settingsSnapshot({ interests: ['Music', 'Art'] }));
  });
  it('copies a discard baseline independently without structuredClone or dropping undefined fields', () => {
    const original = { languages: [{ language: 'Uzbek', proficiency: undefined }], score: 0, aid: false };
    const copy = cloneSettingsValues(original);
    copy.languages[0].language = 'English';
    expect(original.languages[0].language).toBe('Uzbek');
    expect(copy.languages[0]).toHaveProperty('proficiency', undefined);
    expect(copy.score).toBe(0);
    expect(copy.aid).toBe(false);
  });
});
