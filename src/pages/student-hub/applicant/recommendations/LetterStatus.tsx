import type { Letter, Status } from "src/app/services/recommendationsApi";
import { displayApplicantDate } from "../applicantDate";
import { isOverdue, timelineIndex } from "./model";
import type { Translate } from "./useCopy";

// Letter statuses in the colours of the essay cards' stage pill.
const STAGE_CLASS: Record<Status, string> = {
  draft: "is-draft",
  in_review: "is-review",
  revision: "is-revision",
  approved: "is-final",
  with_teacher: "is-review",
  submitted: "is-submitted",
  cancelled: "is-archived",
};

export function LetterStage({ status, c }: { status: Status; c: Translate }) {
  return (
    <span className={`applicant-writing-card__stage ${STAGE_CLASS[status]}`}>{c(`status_${status}`)}</span>
  );
}

export function LetterDue({ letter, c }: { letter: Letter; c: Translate }) {
  const overdue = isOverdue(letter);
  return (
    <small className={`applicant-writing-card__meta${overdue ? " is-over" : ""}`}>
      {overdue && `${c("overdue")} · `}
      {letter.dueDate ? c("due", { date: displayApplicantDate(letter.dueDate) }) : c("noDue")}
    </small>
  );
}

const POINTS = [0, 1, 2, 3] as const;

export function LetterTimeline({ status, c }: { status: Status; c: Translate }) {
  const current = timelineIndex(status);
  return (
    <ol className="rec-timeline" aria-label={c("timeline")}>
      {POINTS.map((point) => {
        const state = point < current || status === "submitted"
          ? "done" : point === current ? "current" : "upcoming";
        return (
          <li key={point} className={`is-${state}`} aria-current={state === "current" ? "step" : undefined}>
            {c(`timeline_${point}`)}
            <span className="rec-timeline__state">{c(`state_${state}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}
