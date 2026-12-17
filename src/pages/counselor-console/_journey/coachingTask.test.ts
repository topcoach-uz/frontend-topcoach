import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import { coachingInstructions, coachingTask, validTarget } from './coachingTask';

const today = dayjs('2026-12-17T14:00');
const college = { type: 'college' as const, school: 'Example College', major: 'Physics' };

describe('School coaching shortcuts', () => {
  it('uses the application and a nearer deadline when relevant', () => {
    const preset = coachingTask({ ...college, deadline: '2026-12-21' }, today);
    expect(preset.title).toContain('Example College · Physics');
    expect(preset.description).toContain('21 Dec 2026');
    expect(preset.dueDate.format('YYYY-MM-DD')).toBe('2026-12-21');
  });

  it.each(['2026-12-01', undefined, 'invalid', '2027-01-01'])('does not prefill overdue or far-off tasks for %s', deadline => {
    const preset = coachingTask({ ...college, deadline }, today);
    expect(preset.dueDate.format('YYYY-MM-DD')).toBe('2026-12-24');
  });

  it('keeps program and mentor tasks specific', () => {
    expect(coachingTask({ type: 'program', name: 'Research Prep' }, today).description).toContain('Research Prep');
    const followUp = coachingTask({ type: 'mentor', name: 'Nora' }, today);
    expect(followUp.title).toContain('Nora');
    expect(followUp.dueDate.format('YYYY-MM-DD')).toBe('2026-12-20');
  });

  it('keeps target scores in the task alongside counselor instructions', () => {
    expect(validTarget('SAT', 1395)).toBe(false);
    expect(validTarget('SAT', 1390)).toBe(true);
    expect(validTarget('SAT', 1610)).toBe(false);
    expect(validTarget('IELTS', 7.5)).toBe(true);
    expect(validTarget('IELTS', 7.25)).toBe(false);
    expect(validTarget('IELTS', 9.5)).toBe(false);
    expect(coachingInstructions({ type: 'test', exam: 'SAT' }, { target: 1400, description: ' Focus on math. ' }))
      .toBe('Aim for 1400 on the SAT. Focus on math.');
    expect(coachingInstructions({ type: 'test', exam: 'IELTS' }, { target: 7.5 }))
      .toBe('Aim for IELTS band 7.5.');
  });

  it('includes the requested document and preserves generic tasks', () => {
    expect(coachingInstructions({ type: 'document' }, { documentName: 'Transcript', description: 'Use a PDF.' }))
      .toBe('Requested document — Transcript\nUse a PDF.');
    expect(coachingInstructions(undefined, { description: '   ' })).toBeUndefined();
  });
});
