import { useState } from "react";
import { useGetUniversityDetailQuery } from "src/app/services/universities";
import { getTranslation } from "src/lib/i18n/translationUtils";
import { Checkbox, Dropdown } from "antd";
import { Archive, ArrowRight, ChevronRight, MoreHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import type {
  ApplicationTask,
  CollegeApplication,
} from "src/app/services/student-hub/types";
import { LoadingMark } from "src/components/loader";
import { Meter } from "src/components/sat-prep/satx/primitives";
import { displayDate } from "./ApplicantPage";
import { requirementRows } from "./requirementChecklistModel";
import { parseApplicantDate } from "./applicantDate";
import { getUniversityLogoUrl } from "./universityLogo";
import {
  ApplicationStatusPill,
  Monogram,
  daysFrom,
} from "./applications/applicationsKit";
import "./applications/list.scss";

/** Countdown for a stored applicant date ("2027-01-05" or ISO). */
export function deadlineCountdown(value?: string | null) {
  if (!value) return null;
  const date = parseApplicantDate(value);
  if (!Number.isFinite(date.getTime())) return null;
  const left = daysFrom(date.toISOString());
  if (!left) return null;
  return {
    days: left.days,
    label:
      left.days < -1
        ? `Overdue by ${-left.days} days`
        : left.days === -1
          ? "Overdue by 1 day"
          : left.days === 0
            ? "Due today"
            : left.label,
  };
}

/** Official logo when the catalogue has one, otherwise the initials tile. */
export function UniversityMark({
  universityId,
  name,
  size = "md",
}: {
  universityId?: string;
  name?: string;
  size?: "sm" | "md";
}) {
  const university = useGetUniversityDetailQuery(universityId || "", {
    skip: !universityId,
  });
  const [broken, setBroken] = useState(false);
  const logo = university.data ? getUniversityLogoUrl(university.data) : undefined;
  return logo && !broken ? (
    <span className={`apl-logo apl-logo--${size}`} aria-hidden>
      <img src={logo} alt="" loading="lazy" onError={() => setBroken(true)} />
    </span>
  ) : (
    <Monogram
      name={name || getTranslation(university.data?.name)}
      size={size}
    />
  );
}

export default function ApplicationSummaryCard({
  application: app,
  hasCounselor = false,
  returnTo,
  task,
  tasksError,
  compared,
  comparisonDisabled,
  onCompare,
  onArchive,
  archiving,
  onStart,
  starting = false,
}: {
  application: CollegeApplication;
  hasCounselor?: boolean;
  returnTo: string;
  task?: ApplicationTask;
  tasksError: boolean;
  compared: boolean;
  comparisonDisabled: boolean;
  onCompare?: (checked: boolean) => void;
  onArchive: () => void;
  archiving: boolean;
  /** Saved choices only: turn the choice into an application in preparation. */
  onStart?: () => void;
  starting?: boolean;
}) {
  const university = useGetUniversityDetailQuery(app.universityId || "", {
    skip: !app.universityId,
  });
  const universityName =
    app.universityName || getTranslation(university.data?.name);
  const applicationLabel =
    [universityName, app.major].filter(Boolean).join(" · ") || "University";
  const workspace = `/student-hub/applications/${encodeURIComponent(app.id)}`;
  const preparing = app.status === "applying";
  const saved = app.status === "researching";
  const submitted = ["submitted", "under_review"].includes(app.status);
  const returnState = { applicationListReturnTo: returnTo };
  const rows = requirementRows(app.requirements);
  const completed = rows.filter((row) => row.completed).length;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdue =
    preparing &&
    !!task?.dueDate &&
    parseApplicantDate(task.dueDate).getTime() < today.getTime();
  const decisionNext: Record<string, string> = {
    accepted: "Review your offer and your response date",
    rejected: app.mentorId
      ? "Plan your next option with your mentor"
      : hasCounselor
        ? "Plan your next option with your school counselor"
        : "Plan your next option",
    waitlisted: "Check your waitlist instructions",
    deferred: "Review the next review round",
  };
  const title = universityName || app.major || "Choose your program";
  const meta = [universityName ? app.major : undefined, app.intake]
    .filter(Boolean)
    .join(" · ");
  const nextLine = saved
    ? app.whyThisSchool
    : preparing && task
      ? `${overdue ? "Overdue" : "Next"}: ${task.title}${task.dueDate ? ` · ${displayDate(task.dueDate)}` : ""}`
      : preparing && tasksError
        ? "Tasks temporarily unavailable"
        : decisionNext[app.status];
  const countdown = preparing ? deadlineCountdown(app.deadline) : null;
  const hot = !!countdown && countdown.days <= 30;
  const pill = !saved && <ApplicationStatusPill status={app.status} />;

  const progress = preparing ? (
    rows.length ? (
      <>
        <span className="apl-row__ready">
          <b className={completed === rows.length ? "is-done" : undefined}>
            {completed}/{rows.length}
          </b>{" "}
          ready
        </span>
        <Meter
          size="sm"
          value={completed / rows.length}
          tone={completed === rows.length ? "ok" : "brand"}
          label={`${completed} of ${rows.length} requirements complete`}
        />
      </>
    ) : (
      <span className="apl-row__ready apl-row__ready--none">No checklist yet</span>
    )
  ) : submitted && !app.submittedAt ? (
    <span className="apl-row__ready">Waiting for a decision</span>
  ) : null;

  const date = preparing && !app.deadline ? (
    <Link
      className="satx-link apl-row__set-date"
      to={`${workspace}/edit#deadline`}
      state={returnState}
      aria-label={`Set planning date for ${applicationLabel}`}
    >
      Set planning date
    </Link>
  ) : preparing ? (
    <>
      <b className={hot ? "is-hot" : undefined}>{displayDate(app.deadline)}</b>
      {countdown ? (
        <small className={hot ? "is-hot" : undefined}>{countdown.label}</small>
      ) : (
        <small>Planning date</small>
      )}
    </>
  ) : submitted && app.submittedAt ? (
    <>
      <b>{displayDate(app.submittedAt)}</b>
      <small>Submitted</small>
    </>
  ) : saved && app.deadline ? (
    <>
      <b>{displayDate(app.deadline)}</b>
      <small>Planning date</small>
    </>
  ) : null;

  return (
    <article
      className={`apl-row apl-row--${app.status}${compared ? " is-compared" : ""}`}
      aria-label={`${applicationLabel} application`}
    >
      {saved && onCompare ? (
        <Checkbox
          className="apl-row__check"
          checked={compared}
          disabled={comparisonDisabled}
          onChange={(event) => onCompare(event.target.checked)}
        >
          <span className="satx-sr">Compare {applicationLabel}</span>
        </Checkbox>
      ) : null}
      <UniversityMark universityId={app.universityId} name={universityName} />
      <div className="apl-row__main">
        <div className="apl-row__name">
          <Link
            className="apl-row__link"
            to={workspace}
            state={returnState}
            aria-label={`Open ${applicationLabel}`}
          >
            {title}
          </Link>
          <span className="apl-row__pill">{pill}</span>
        </div>
        {meta && <p className="apl-row__meta">{meta}</p>}
        {nextLine && (
          <p className={`apl-row__next${overdue ? " is-late" : ""}`}>
            {nextLine}
          </p>
        )}
      </div>
      <div className="apl-row__foot">
        {pill && <span className="apl-row__pill apl-row__pill--foot">{pill}</span>}
        {progress && <div className="apl-row__progress">{progress}</div>}
        {date && <div className="apl-row__date">{date}</div>}
      </div>
      <div className="apl-row__actions">
        {saved && onStart && (
          <button
            type="button"
            className="satx-btn satx-btn--outline satx-btn--sm apl-row__start"
            disabled={starting}
            aria-busy={starting}
            onClick={onStart}
          >
            {starting ? <LoadingMark size={14} /> : <ArrowRight size={15} aria-hidden />}
            Start application
          </button>
        )}
        <Dropdown
          trigger={["click"]}
          overlayClassName="application-card-menu"
          placement="bottomRight"
          menu={{
            items: [
              {
                key: "archive",
                label: saved ? "Archive" : "Archive application",
                icon: <Archive size={15} aria-hidden />,
              },
            ],
            onClick: onArchive,
          }}
        >
          <button
            type="button"
            className="apl-icon-btn"
            disabled={archiving}
            aria-busy={archiving}
            aria-label={`More actions for ${applicationLabel}`}
          >
            {archiving ? <LoadingMark size={16} /> : <MoreHorizontal size={18} aria-hidden />}
          </button>
        </Dropdown>
        <ChevronRight className="apl-row__chev" size={18} aria-hidden />
      </div>
    </article>
  );
}
