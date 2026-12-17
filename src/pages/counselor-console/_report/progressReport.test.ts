import { describe, expect, it } from 'vitest';
import { progressReport, type ReportInput } from './progressReport';

const data: ReportInput = {
  student: 'Test Student', school: 'Example School',
  generatedAt: new Date(2026, 11, 15),
  profile: 0, colleges: 4, submitted: 2, essays: 3, finalized: 1, documents: 6,
  activity: { lessons: 8, liveClasses: 3, researchVideos: 4, mentoring: 2, support: 1 },
  tasks: [{ task: 'Prepare CV', status: 'approved' }, { task: 'Draft', status: 'submitted' }],
  ielts: [
    { skill: 'reading', attempts: 1, latestBand: 0, bestBand: 0, lastActivity: null },
    { skill: 'speaking', attempts: 2, latestBand: null, bestBand: null, lastActivity: null },
  ],
  programs: {
    admissions: null, research: null, fullSupport: null, community: { active: false }, majorMatch: null,
    sat: { enrolled: true, lessonsProgress: 50, accuracy: 64, bestScore: 710, questionsAttempted: 60 },
  },
};

describe('Counselor progress report', () => {
  it.each([
    ['en', 'Confirmed upcoming counselor sessions', 'Counselor invitations awaiting reply', 'Scholarship applications', 'Mentor appointments attended'],
    ['ru', 'Подтверждённые предстоящие встречи с консультантом', 'Приглашения консультанта, ожидающие ответа', 'Заявки на стипендии', 'Посещено встреч с наставником'],
    ['uz', 'Maslahatchi bilan tasdiqlangan kelgusi uchrashuvlar', 'Javob kutilayotgan maslahatchi takliflari', 'Stipendiya uchun arizalar', 'Mentor bilan o‘tilgan uchrashuvlar'],
  ] as const)('keeps counselor plans separate from real mentor attendance in %s', (lang, confirmed, pending, scholarships, mentor) => {
    const input = { ...data, schoolMeetings: { confirmed: 1, pending: 3 }, scholarships: 0 };
    const rows = progressReport(input, lang).tables[0].rows;
    expect(rows).toContainEqual([confirmed, '1']);
    expect(rows).toContainEqual([pending, '3']);
    expect(rows).toContainEqual([scholarships, '0']);
    expect(rows).toContainEqual([mentor, '2']);
    const noMentor = { ...data.activity, mentoring: 0 };
    expect(progressReport({ ...input, activity: noMentor }, lang).tables[0].rows).not.toContainEqual([mentor, '0']);
    expect(progressReport({ ...data, activity: noMentor }, lang).tables[0].rows).toContainEqual([mentor, '0']);
  });

  it.each([
    ['en', 'Student progress report', 'Approved'],
    ['ru', 'Отчёт об успеваемости', 'Принято'],
    ['uz', 'O‘quvchining natijalari', 'Tasdiqlangan'],
  ] as const)('renders labels and task statuses in %s', (lang, title, status) => {
    const report = progressReport(data, lang);
    expect(report.title).toBe(title);
    expect(report.tables[3].rows[0]).toEqual(['Prepare CV', status]);
    expect(report.tables[0].rows.map(row => row[1])).toEqual([
      '0%', '8', '4', '3', '2', '1', '1 / 2', '2 / 4', '1 / 3', '6',
    ]);
    if (lang === 'uz') expect(report.date).toBe('15-dekabr 2026-yil');
  });

  it('uses section scores and distinguishes a zero practice result from an unscored skill', () => {
    const report = progressReport(data, 'en');
    expect(report.tables[1].rows[2][1]).toBe('710 / 800');
    expect(report.tables[2].rows).toEqual([['Reading', '1', '0.0'], ['Speaking', '2', '—']]);
  });

  it.each([
    ['en', 'Observations', 'Recommendations', 'Next steps'],
    ['ru', 'Наблюдения', 'Рекомендации', 'Следующие шаги'],
    ['uz', 'Kuzatuvlar', 'Tavsiyalar', 'Keyingi qadamlar'],
  ] as const)('includes only explicit notes and translates their labels in %s', (language, ...labels) => {
    const report = progressReport({
      ...data,
      notes: { observations: '  Strong progress!  ', recommendations: '   ', nextSteps: 'Bring a CV.\nReview it together.' },
    }, language);
    expect(report.notes.fields.map(entry => entry.label)).toEqual(labels);
    expect(report.notes.fields.map(entry => entry.text)).toEqual(['Strong progress!', '', 'Bring a CV.\nReview it together.']);
    expect(progressReport(data, language).notes.fields.every(field => !field.text)).toBe(true);
  });

  it('omits private fields, feedback and empty tables', () => {
    const tasks = [{ task: 'Read', status: 'approved' as const, feedback: 'private feedback', submissionText: 'private essay' }];
    const report = progressReport({ ...data, profile: null, tasks, ielts: [], programs: { ...data.programs, sat: null } }, 'en');
    expect(report.tables).toHaveLength(2);
    expect(report.tables[0].rows[0][1]).toBe('—');
    expect(JSON.stringify(report)).not.toContain('private');
  });
});
