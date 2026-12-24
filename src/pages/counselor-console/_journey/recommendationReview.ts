import dayjs from 'dayjs';
import type { Answers, Feedback, Letter, Status } from 'src/app/services/recommendationsApi';
import type { ReviewQueue } from 'src/app/services/schoolReviewInboxApi';
import type { CcPillVariant } from '../components/CcPill';

/** Keeps a section out of Sentry, PostHog and Clarity recordings, and out of PostHog autocapture. */
export const privateSection = (className = '') => ({
  className: (className + ' sentry-block ph-no-capture ph-block').trim(),
  'data-sentry-block': '',
  'data-clarity-mask': 'true',
});

export type AnswerKey = keyof Answers;
export type Note = {
  comment: string;
  /** Undefined until the counselor opens the replacement editor. */
  suggestion?: string;
  /** The answer the replacement started from, so an untouched copy is never sent. */
  original?: string;
};
export type Notes = Partial<Record<Feedback['field'], Note>>;

export const questions: [AnswerKey, string][] = [
  ['whyTeacher', 'Why this teacher'],
  ['proudWork', 'Work the student is proud of'],
  ['challenge', 'A challenge they worked through'],
  ['contribution', 'Contribution to the class'],
  ['activities', 'Activities'],
  ['awards', 'Awards'],
  ['goals', 'Goals'],
  ['traits', 'Personal qualities'],
  ['context', 'Helpful context'],
  ['emphasis', 'What the letter should emphasize'],
];

export const letterStatus: Record<Status, { label: string; variant: CcPillVariant }> = {
  draft: { label: 'Draft', variant: 'neutral' },
  in_review: { label: 'Ready for review', variant: 'accent' },
  revision: { label: 'Revision requested', variant: 'warning' },
  approved: { label: 'Approved · Not sent', variant: 'info' },
  with_teacher: { label: 'With teacher', variant: 'neutral' },
  submitted: { label: 'Letter submitted', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'neutral' },
};

export const letterDate = (value: string) => dayjs(value).format('D MMM YYYY');

export function isOverdue(letter: Pick<Letter, 'dueDate' | 'status'>) {
  return !!letter.dueDate && letter.status !== 'submitted' && letter.status !== 'cancelled'
    && letter.dueDate < dayjs().format('YYYY-MM-DD');
}

/** Approved letters stay in the review queue: the counselor still has to send them. */
export function letterQueue(status: Status): ReviewQueue | null {
  if (status === 'in_review' || status === 'approved') return 'review';
  if (status === 'revision' || status === 'with_teacher') return 'waiting';
  return status === 'draft' ? null : 'done';
}

export function buildFeedback(notes: Notes, answers: Answers): Feedback[] {
  const fields: Feedback['field'][] = [...questions.map(([key]) => key), 'general'];
  return fields.flatMap(field => {
    const note = notes[field];
    if (!note) return [];
    const comment = note.comment.trim();
    const text = note.suggestion?.trim() ?? '';
    const unchanged = text === (note.original ?? '').trim()
      || (field !== 'general' && text === (answers[field] ?? '').trim());
    const suggestion = unchanged ? '' : text;
    return comment || suggestion ? [{ field, comment, suggestion }] : [];
  });
}

export function errorStatus(cause: unknown) {
  return cause && typeof cause === 'object' && 'status' in cause ? cause.status : undefined;
}

export const isDenied = (cause: unknown) => [403, 404].includes(errorStatus(cause) as number);
