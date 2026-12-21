import type { TFunction } from 'i18next';
import type { OverviewAction } from './overviewNextAction';
import { calendarDaysUntil } from './overviewNextAction';

export function overviewActionCopy(
  action: OverviewAction,
  translate: TFunction,
  now: number,
) {
  const text = (
    key: string,
    fallback: string,
    values: Record<string, string | number> = {},
  ) =>
    translate(`applicant.overviewNext.${key}`, {
      defaultValue: fallback,
      ...values,
    });
  const university = action.title || translate('applicant.application');
  const due = calendarDaysUntil(action.date, now);
  const nextStep = translate('applicant.nextStep');
  const copy = {
    session: {
      eyebrow: text('sessionEyebrow', 'Your mentor session'),
      title:
        Date.parse(action.date || '') <= now
          ? text('sessionLive', 'Your mentor session is in progress')
          : text('sessionSoon', 'Your mentor session starts shortly'),
      body: text(
        'sessionBody',
        'Open your session when you’re ready. Your other tasks will still be here afterward.',
      ),
      button: action.meetingLink
        ? translate('applicant.joinSession')
        : text('viewSession', 'View session'),
    },
    task: {
      eyebrow:
        due !== null && due < 0
          ? translate('applicant.overdue')
          : due === 0
            ? text('dueToday', 'Due today')
            : translate('applicant.task'),
      title: action.title || translate('applicant.task'),
      body: text('taskBody', 'Review the task details and continue your work.'),
      button: text('openTask', 'Open task'),
    },
    revision: {
      eyebrow: text('changesRequested', 'Changes requested'),
      title:
        action.title ||
        text('revisionTitle', 'Your mentor requested a revision'),
      body: text(
        'revisionBody',
        'Read your mentor’s feedback before continuing your next revision.',
      ),
      button: text('reviewFeedback', 'Review feedback'),
    },
    planning: {
      eyebrow: text('planningLabel', 'Your saved planning date'),
      title: action.title
        ? text('planningTitle', 'Review your plan for {{name}}', {
            name: university,
          })
        : text('reviewPlan', 'Review your plan'),
      body:
        due !== null && due < 0
          ? text(
              'planningPast',
              'Your saved planning date has passed. Review your remaining work and update your plan if needed.',
            )
          : text(
              'planningBody',
              'Your saved planning date is approaching. Review your remaining work and confirm dates with the university.',
            ),
      button: text('reviewPlan', 'Review your plan'),
    },
    feedback: {
      eyebrow: text('mentorFeedback', 'Mentor feedback'),
      title: text('feedbackTitle', 'Your mentor shared essay feedback'),
      body: text(
        'feedbackBody',
        'Read the comments before continuing your next draft.',
      ),
      button: text('readFeedback', 'Read feedback'),
    },
    document: {
      eyebrow: text('changesRequested', 'Changes requested'),
      title: text('documentTitle', 'Review the changes to your document'),
      body: text(
        'documentBody',
        'Your mentor requested a revision. Read the feedback before replacing the file.',
      ),
      button: text('reviewDocument', 'Review document'),
    },
    profile: {
      eyebrow: nextStep,
      title: text('profileTitle', 'Set up your study profile'),
      body: text(
        'profileBody',
        'Add your degree goal and background so your workspace can show relevant next steps.',
      ),
      button: text('setupProfile', 'Set up profile'),
    },
    goal: {
      eyebrow: nextStep,
      title: translate('applicant.chooseGoal'),
      body: text(
        'goalBody',
        'Tell us whether you’re planning for a Bachelor’s or Master’s degree.',
      ),
      button: text('chooseGoal', 'Choose study goal'),
    },
    'assessment-new': {
      eyebrow: translate('applicant.majorMatch'),
      title: text('assessmentTitle', 'Find a major that fits you'),
      body: text(
        'assessmentBody',
        'Answer questions about your interests and get majors to explore.',
      ),
      button: text('startAssessment', 'Start assessment'),
    },
    'assessment-draft': {
      eyebrow: translate('applicant.majorMatch'),
      title: translate('applicant.assessment.draft.title'),
      body: translate('applicant.assessment.draft.body'),
      button: translate('applicant.assessment.draft.action'),
    },
    'assessment-results': {
      eyebrow: translate('applicant.majorMatch'),
      title: translate('applicant.assessment.complete.title'),
      body: text(
        'resultsBody',
        'Review your recommendations, then explore programs in the fields that interest you.',
      ),
      button: translate('applicant.assessment.complete.reportAction'),
    },
    'assessment-unavailable': {
      eyebrow: translate('applicant.majorMatch'),
      title: translate('applicant.assessment.complete.noReportTitle'),
      body: translate('applicant.assessment.complete.noReportBody'),
      button: translate('applicant.assessment.complete.nextAction'),
    },
    application: {
      eyebrow: text('applicationInProgress', 'Application in progress'),
      title: action.title
        ? text('applicationTitle', 'Continue your application to {{name}}', {
            name: university,
          })
        : text('applicationEyebrow', 'Continue your application'),
      body: text(
        'applicationBody',
        'Review your application workspace and decide what to work on next.',
      ),
      button: text('openApplication', 'Open application'),
    },
    shortlist: {
      eyebrow: text('plansTitle', 'Your university plans'),
      title: text('shortlistTitle', 'Take the next step with your shortlist'),
      body: text(
        'shortlistBody',
        'Review the programs you’ve saved and choose one to start preparing for.',
      ),
      button: text('reviewShortlist', 'Review your shortlist'),
    },
    explore: {
      eyebrow: nextStep,
      title: text('exploreTitle', 'Find programs for your next degree'),
      body: text(
        'exploreBody',
        'Explore programs and save the options you’d like to consider.',
      ),
      button: text('explorePrograms', 'Explore programs'),
    },
    learning: {
      eyebrow: text('continueLearning', 'Continue learning'),
      title: text('learningTitle', 'Pick up where you left off'),
      body: text(
        'learningBody',
        'Continue your course using your saved learning progress.',
      ),
      button: text('resumeLearning', 'Resume learning'),
    },
    program: {
      eyebrow: text('yourProgram', 'Your upcoming program'),
      title: action.title || text('yourProgram', 'Your upcoming program'),
      body: text(
        'programBody',
        'Review the schedule and support available in your program.',
      ),
      button: text('viewProgram', 'View program'),
    },
    submitted: {
      eyebrow: text('plansTitle', 'Your university plans'),
      title: text('submittedTitle', 'Your applications are marked submitted'),
      body: text(
        'submittedBody',
        'Keep your recorded statuses up to date while you wait for decisions.',
      ),
      button: text('viewApplications', 'View applications'),
    },
    accepted: {
      eyebrow: text('recordedDecision', 'A recorded decision'),
      title: text('offerTitle', 'Review the offer you’ve recorded'),
      body: text(
        'offerBody',
        'Open your application to review the decision and the next steps you’ve saved.',
      ),
      button: text('openApplication', 'Open application'),
    },
    rejected: {
      eyebrow: text('plansTitle', 'Your university plans'),
      title: text('optionsTitle', 'Review your next study options'),
      body: text(
        'optionsBody',
        'You can revisit your plans and explore other programs when you’re ready.',
      ),
      button: text('explorePrograms', 'Explore programs'),
    },
    'caught-up': {
      eyebrow: text('caughtUp', 'You’re caught up'),
      title: text('caughtUpTitle', 'No assigned tasks need your attention'),
      body: text(
        'caughtUpBody',
        'Your saved plans are here whenever you want to continue.',
      ),
      button: text('reviewPlans', 'Review your plans'),
    },
    unavailable: {
      eyebrow: nextStep,
      title: text('unavailableTitle', 'Some details couldn’t be checked'),
      body: text(
        'unavailableBody',
        'Try again to check your latest tasks and study plans.',
      ),
      button: translate('applicant.retry'),
    },
    loading: {
      eyebrow: nextStep,
      title: text('loadingTitle', 'Checking your next step…'),
      body: '',
      button: '',
    },
  };
  return copy[action.kind];
}
