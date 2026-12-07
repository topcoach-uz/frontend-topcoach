import { describe, expect, it } from 'vitest';
import { mentorDisplay } from './mentorDisplay';

describe('public mentor display', () => {
  it.each(['bachelor', 'master', 'both'] as const)('supports %s independently of price visibility', mentorshipType => {
    expect(mentorDisplay({ mentorshipType, showPrice: false }).type).toBe(mentorshipType);
    expect(mentorDisplay({ mentorshipType, showPrice: false }).showPrice).toBe(false);
    expect(mentorDisplay({ mentorshipType, showPrice: true }).showPrice).toBe(false);
  });
  it('saved audience settings override the former hardcoded Master roster', () => {
    expect(mentorDisplay({ mentorshipType: 'both', showPrice: true }, 'ahmadullayevarabboy@gmail.com')).toMatchObject({ type: 'both', showPrice: false });
  });
  it('preserves legacy defaults during migration', () => {
    expect(mentorDisplay({}, 'ahmadullayevarabboy@gmail.com')).toMatchObject({ type: 'master', showPrice: false });
    expect(mentorDisplay({})).toMatchObject({ type: 'bachelor', showPrice: false });
  });
});

describe('mentor own academic degree label', () => {
  it.each([['bachelor', 'Bachelor’s mentor'], ['master', 'Master’s mentor'], ['doctorate', 'Doctoral mentor'], ['other', 'Mentor'], [null, 'Mentor']] as const)('labels %s from own education', (academicDegree, label) => {
    expect(mentorDisplay({ academicDegree, mentorshipType: 'bachelor' }).label).toBe(label);
  });
  it('does not mistake admissions expertise or an old default for a degree', () => {
    expect(mentorDisplay({ mentorshipType: 'master' }).label).toBe('Mentor');
    expect(mentorDisplay({}).label).toBe('Mentor');
  });
});
