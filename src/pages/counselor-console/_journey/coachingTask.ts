import dayjs, { type Dayjs } from 'dayjs';

export type CoachingTask =
  | { type: 'college'; school: string; major?: string; deadline?: string }
  | { type: 'mentor'; name: string }
  | { type: 'program'; name: string }
  | { type: 'test'; exam: 'SAT' | 'IELTS' }
  | { type: 'document' };

export const scoreTargets = {
  SAT: { min: 400, max: 1600, step: 10, label: 'Target SAT score', example: '1450' },
  IELTS: { min: 0, max: 9, step: 0.5, label: 'Target IELTS band', example: '7.5' },
};

export function validTarget(exam: keyof typeof scoreTargets, score: number) {
  const { min, max, step } = scoreTargets[exam];
  return Number.isFinite(score) && score >= min && score <= max && score % step === 0;
}

export function coachingTask(context: CoachingTask, now: Dayjs = dayjs()) {
  const today = now.startOf('day');
  const week = today.add(7, 'day');
  switch (context.type) {
    case 'college': {
      const { school, major, deadline } = context;
      const applicationDate = deadline ? dayjs(deadline.slice(0, 10)) : null;
      // A late or absent application date must never prefill an overdue task.
      const upcoming = applicationDate?.isValid() && !applicationDate.isBefore(today) ? applicationDate : null;
      return {
        label: 'Assign research',
        title: ('Research ' + school + (major ? ' · ' + major : '')).slice(0, 160),
        description: 'Review the official admissions page for ' + school + (major ? ' (' + major + ')' : '') +
          '. Share the link, entry requirements, costs, aid options and the next deadline.' +
          (upcoming ? ' The application deadline on your college list is ' + upcoming.format('D MMM YYYY') + '.' : ''),
        dueDate: upcoming && upcoming.isBefore(week) ? upcoming : week,
      };
    }
    case 'mentor':
      return {
        label: 'Assign follow-up',
        title: ('Follow up with ' + context.name).slice(0, 160),
        description: 'Prepare an update for ' + context.name + '. Summarize any agreed next steps, your progress and questions for your next meeting.',
        dueDate: today.add(3, 'day'),
      };
    case 'program':
      return {
        label: 'Assign program task',
        title: ('Review your progress in ' + context.name).slice(0, 160),
        description: 'Share what you completed in ' + context.name + ', what you plan to do next and anything you need help with.',
        dueDate: week,
      };
    case 'test':
      return {
        label: 'Set ' + context.exam + ' goal',
        title: 'Complete your ' + context.exam + ' practice test',
        description: 'Share your result, identify two areas for improvement and outline your next practice sessions.',
        dueDate: week,
      };
    case 'document':
      return {
        label: 'Request a document',
        title: 'Upload a missing document',
        description: 'Upload a legible copy in Documents and confirm when it is ready for review.',
        dueDate: week,
      };
  }
}

export function coachingInstructions(context: CoachingTask | undefined, values: {
  description?: string; target?: number; documentName?: string;
}) {
  const details = values.description?.trim();
  if (context?.type === 'test' && values.target != null) {
    const goal = context.exam === 'SAT' ? values.target + ' on the SAT' : 'IELTS band ' + values.target;
    return ['Aim for ' + goal + '.', details].filter(Boolean).join(' ');
  }
  if (context?.type === 'document') {
    return ['Requested document — ' + values.documentName?.trim(), details].filter(Boolean).join('\n');
  }
  return details || undefined;
}
