import type { StudentIeltsDetail, StudentProgramsResponse } from 'src/app/services/counselorConsoleApi';
import type { LearningActivity, StudentJourneyTask } from 'src/app/services/student-hub/studentJourneyReadonlyApi';

export const languages = { en: 'English', ru: 'Русский', uz: 'O‘zbekcha' };
export type Language = keyof typeof languages;

const uzbekMonths = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];

function reportDate(date: Date, language: Language) {
  // Some mobile browsers fall back to numeric month codes (M01, M02…) for uz.
  if (language === 'uz') return `${date.getDate()}-${uzbekMonths[date.getMonth()]} ${date.getFullYear()}-yil`;
  return date.toLocaleDateString(language, { dateStyle: 'long' });
}

export type ReportNotes = Partial<Record<'observations' | 'recommendations' | 'nextSteps', string>>;

export interface ReportInput {
  notes?: ReportNotes;
  student: string;
  school: string;
  generatedAt: Date;
  profile: number | null;
  colleges: number;
  submitted: number;
  essays: number;
  finalized: number;
  documents: number;
  scholarships?: number;
  schoolMeetings?: { confirmed: number; pending: number };
  programs: StudentProgramsResponse;
  activity: LearningActivity;
  tasks: Pick<StudentJourneyTask, 'task' | 'status'>[];
  ielts: StudentIeltsDetail['skills'];
}

export interface ReportTable {
  title: string;
  columns: string[];
  rows: string[][];
}

// Only explicitly entered report notes belong in a family-facing PDF.
// Never pull private feedback, activity notes or submissions from student data.
export function progressReport(data: ReportInput, language: Language) {
  const t = (en: string, ru: string, uz: string) => ({ en, ru, uz })[language];
  const number = (value: number) => value.toLocaleString(language);
  const ratio = (done: number, total: number) => `${number(done)} / ${number(total)}`;
  const percent = (value: number | null) => value == null ? '—' : number(Math.round(value)) + '%';
  const { programs: p, activity: a, tasks } = data;
  const summary: ReportTable = {
    title: t('Progress overview', 'Общие результаты', 'Umumiy natijalar'),
    columns: [t('Activity', 'Показатель', 'Faoliyat'), t('Result', 'Результат', 'Natija')],
    rows: [
      [t('Profile completion', 'Заполнение профиля', 'Profilning to‘ldirilishi'), percent(data.profile)],
      [t('Course lessons completed', 'Завершено уроков курса', 'Tugallangan kurs darslari'), number(a.lessons)],
      [t('Research video lessons completed', 'Пройдено видеоуроков по исследованиям', 'Tugallangan tadqiqot videodarslari'), number(a.researchVideos)],
      [t('Live classes attended', 'Посещено занятий в прямом эфире', 'Qatnashilgan jonli darslar'), number(a.liveClasses)],
      ...(data.schoolMeetings ? [
        [t('Confirmed upcoming counselor sessions', 'Подтверждённые предстоящие встречи с консультантом', 'Maslahatchi bilan tasdiqlangan kelgusi uchrashuvlar'), number(data.schoolMeetings.confirmed)],
        [t('Counselor invitations awaiting reply', 'Приглашения консультанта, ожидающие ответа', 'Javob kutilayotgan maslahatchi takliflari'), number(data.schoolMeetings.pending)],
      ] : []),
      ...(!data.schoolMeetings || a.mentoring > 0 ? [
        [t('Mentor appointments attended', 'Посещено встреч с наставником', 'Mentor bilan o‘tilgan uchrashuvlar'), number(a.mentoring)],
      ] : []),
      [t('Individual program lessons held', 'Проведено индивидуальных занятий', 'O‘tkazilgan individual darslar'), number(a.support)],
      [t('Tasks approved / assigned', 'Принято заданий / всего', 'Tasdiqlangan vazifalar / jami'), ratio(tasks.filter(row => row.status === 'approved').length, tasks.length)],
      [t('Applications sent / saved', 'Отправлено заявок / сохранено', 'Yuborilgan arizalar / saqlangan'), ratio(data.submitted, data.colleges)],
      ...(data.scholarships != null ? [
        [t('Scholarship applications', 'Заявки на стипендии', 'Stipendiya uchun arizalar'), number(data.scholarships)],
      ] : []),
      [t('Essays finalized or submitted / total', 'Готовые и отправленные эссе / всего', 'Tayyor yoki topshirilgan insholar / jami'), ratio(data.finalized, data.essays)],
      [t('Documents uploaded', 'Загружено документов', 'Yuklangan hujjatlar'), number(data.documents)],
    ],
  };
  const tables = [summary];
  const programs: ReportTable = {
    title: t('Program progress', 'Результаты по программам', 'Dasturlar bo‘yicha natijalar'),
    columns: [t('Program', 'Программа', 'Dastur'), t('Progress', 'Прогресс', 'Natija')],
    rows: [],
  };
  if (p.admissions) programs.rows.push([
    t('Admissions · lessons completed', 'Поступление · пройдено уроков', 'Qabul · tugallangan darslar'),
    ratio(p.admissions.lessons.completed, p.admissions.lessons.total) + '  ·  ' + percent(p.admissions.progress),
  ]);
  if (p.research) programs.rows.push([
    t('Research · weekly submissions', 'Исследования · сдано недельных работ', 'Tadqiqot · topshirilgan haftalik ishlar'),
    ratio(p.research.weeksCompleted, p.research.totalWeeks) + '  ·  ' + percent(p.research.progress),
  ]);
  if (p.fullSupport) programs.rows.push([
    t('Full Support · milestones reached', 'Полное сопровождение · пройдено этапов', 'To‘liq ko‘mak · yakunlangan bosqichlar'),
    ratio(p.fullSupport.milestones.done, p.fullSupport.milestones.total),
  ]);
  if (p.majorMatch) programs.rows.push([
    t('Major Match · assessments completed', 'Major Match · пройдено тестов', 'Major Match · yakunlangan testlar'),
    number(p.majorMatch.assessments),
  ]);
  if (p.sat) {
    programs.rows.push(
      [t('SAT · lesson progress', 'SAT · прогресс по урокам', 'SAT · darslar bo‘yicha natija'), percent(p.sat.lessonsProgress)],
      [t('SAT · questions attempted', 'SAT · решено вопросов', 'SAT · javob berilgan savollar'), number(p.sat.questionsAttempted)],
      [t('SAT · best mock section score', 'SAT · лучший балл за раздел пробного теста', 'SAT · sinov testi bo‘limi bo‘yicha eng yaxshi ball'),
        p.sat.bestScore ? ratio(p.sat.bestScore, 800) : '—'],
    );
  }
  if (programs.rows.length) tables.push(programs);

  const skills = {
    reading: t('Reading', 'Чтение', 'O‘qish'),
    listening: t('Listening', 'Аудирование', 'Tinglab tushunish'),
    writing: t('Writing', 'Письмо', 'Yozish'),
    speaking: t('Speaking', 'Устная речь', 'Gapirish'),
  };
  if (data.ielts.some(row => row.attempts > 0)) tables.push({
    title: t('IELTS practice', 'Подготовка к IELTS', 'IELTS mashqlari'),
    columns: [t('Skill', 'Навык', 'Ko‘nikma'), t('Attempts', 'Попытки', 'Urinishlar'),
      t('Latest estimate', 'Последняя оценка', 'So‘nggi taxminiy ball')],
    rows: data.ielts.map(row => [skills[row.skill], number(row.attempts),
      row.latestBand == null ? '—' : row.latestBand.toLocaleString(language, { minimumFractionDigits: 1 })]),
  });

  const statuses = {
    assigned: t('Assigned', 'Назначено', 'Berilgan'),
    submitted: t('Submitted', 'Сдано', 'Topshirilgan'),
    approved: t('Approved', 'Принято', 'Tasdiqlangan'),
    revision_requested: t('Revision requested', 'На доработке', 'Qayta ishlash kerak'),
  };
  if (tasks.length) tables.push({
    title: t('Assignments', 'Задания', 'Vazifalar'),
    columns: [t('Task', 'Задание', 'Vazifa'), t('Status', 'Статус', 'Holat')],
    rows: tasks.map(row => [row.task, statuses[row.status] ?? '—']),
  });
  return {
    language, tables, student: data.student, school: data.school,
    notes: {
      title: t('Counselor comments', 'Комментарии консультанта', 'Maslahatchi izohlari'),
      optional: t('Optional', 'Необязательно', 'Ixtiyoriy'),
      hint: t(
        'These comments appear in this PDF only. They’re cleared after download or when you leave the report. Your text stays in the language you write it in.',
        'Комментарии попадут только в этот PDF и будут удалены после скачивания или выхода из отчёта. Текст не переводится автоматически.',
        'Izohlar faqat shu PDF faylga kiritiladi. Faylni yuklab olganingizda yoki hisobotdan chiqqaningizda ular o‘chiriladi. Matn avtomatik tarjima qilinmaydi.',
      ),
      fields: ([
        { key: 'observations', label: t('Observations', 'Наблюдения', 'Kuzatuvlar') },
        { key: 'recommendations', label: t('Recommendations', 'Рекомендации', 'Tavsiyalar') },
        { key: 'nextSteps', label: t('Next steps', 'Следующие шаги', 'Keyingi qadamlar') },
      ] as const).map(({ key, label }) => ({
        key, label, text: data.notes?.[key]?.trim() ?? '',
      })),
    },
    title: t('Student progress report', 'Отчёт об успеваемости', 'O‘quvchining natijalari'),
    date: reportDate(data.generatedAt, language),
    download: t('Download PDF', 'Скачать PDF', 'PDF yuklab olish'),
    languageLabel: t('Report language', 'Язык отчёта', 'Hisobot tili'),
  };
}

export type ProgressReport = ReturnType<typeof progressReport>;
