/**
 * Single-application workspace (/student-hub/applications/:applicationId).
 * Figma: Akb page → "Application workspace" (Checklist, Writing, Details,
 * Update status dialog, Mobile checklist). Built on the Applications kit
 * (AppsPage, AppsColumns, AppsCard) and the satx / fs glass system.
 */
import { useEffect, useState, type ReactNode } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { Alert, Button, DatePicker, Dropdown, Form, Input, Modal, message } from "antd";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  Hourglass,
  Info,
  ListChecks,
  MoreHorizontal,
  PenLine,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useGetUniversityDetailQuery } from "src/app/services/universities";
import { useGetUndergraduateDegreesQuery } from "src/app/services/undergraduateDegreesApi";
import { useGetGraduateProgramQuery } from "src/app/services/graduateProgramsApi";
import {
  useArchiveCollegeApplicationMutation,
  useGetApplicationTasksQuery,
  useGetCollegeApplicationQuery,
  useUpdateCollegeApplicationMutation,
} from "src/app/services/student-hub/applicationTrackingApi";
import { useGetStudentEssaysQuery } from "src/app/services/student-hub/essayManagementApi";
import type {
  CollegeApplication,
  StudentEssay,
} from "src/app/services/student-hub/types";
import { getTranslation } from "src/lib/i18n/translationUtils";
import { LoaderBlock } from "src/components/loader";
import { ViewTabs } from "src/components/student-hub/ui";
import { Meter } from "src/components/sat-prep/satx/primitives";
import { submissionDateFields } from "./applicationPlanning";
import { applicationListReturnTo } from "./applicationNavigation";
import { getMentorFeedbackText } from "./essayFeedbackModel";
import { essayWordLimit } from "./essayWriting";
import { parseApplicantDate } from "./applicantDate";
import { requirementRows } from "./requirementChecklistModel";
import { getUniversityLogoUrl } from "./universityLogo";
import { QueryState, displayDate, applicationStatusLabels } from "./ApplicantPage";
import ApplicationRequirements from "./ApplicationRequirements";
import ApplicationMentor from "./ApplicationMentor";
import { SchoolCounselorCard, useCounselorOnly } from "./SchoolCounselor";
import ApplicationTimeline from "../applications/components/ApplicationTimeline";
import { safeWebUrl } from "../my-programs/programModel";
import { Avatar, DateTile, FsRing, Pill, Tile, type PillTone } from "../my-programs/fsParts";
import {
  AppsCard,
  AppsColumns,
  AppsPage,
  ApplicationStatusPill,
  Monogram,
  daysFrom,
} from "./applications/applicationsKit";
import "./applications/workspace.scss";

type Status = CollegeApplication["status"];

/** Status dialog: what each real status means, in the student's words. */
const STATUS_STEPS: { value: Status; icon: LucideIcon; tone: "info" | "brand" | "ok" | "amber" | "muted"; hint: string }[] = [
  { value: "researching", icon: Bookmark, tone: "muted", hint: "Still deciding whether to apply" },
  { value: "applying", icon: PenLine, tone: "brand", hint: "Working on documents, tests and essays" },
  { value: "submitted", icon: Send, tone: "ok", hint: "Application sent to the university" },
  { value: "under_review", icon: Hourglass, tone: "info", hint: "The university is reviewing it" },
];
const DECISIONS: { value: Status; tone: PillTone }[] = [
  { value: "accepted", tone: "ok" },
  { value: "waitlisted", tone: "warn" },
  { value: "deferred", tone: "warn" },
  { value: "rejected", tone: "neutral" },
];

const PLATFORM: Record<string, string> = {
  "common-app": "Common App",
  coalition: "Coalition App",
  direct: "Direct to university",
  ucas: "UCAS",
  other: "Other platform",
};
const CATEGORY: Record<string, string> = { reach: "Reach", target: "Target", safety: "Safety" };

const ESSAY_STATUS: Record<StudentEssay["status"], [string, PillTone]> = {
  draft: ["In progress", "brand"],
  review: ["In review", "info"],
  revision: ["Revise", "warn"],
  final: ["Final", "ok"],
  submitted: ["Submitted", "ok"],
  archived: ["Archived", "neutral"],
};

/** A date-only value ("2027-01-05") as a local-midnight ISO string. */
const localIso = (value?: string | null) => {
  if (!value) return undefined;
  const date = parseApplicantDate(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};
const daysUntil = (value?: string | null) => daysFrom(localIso(value));
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Program facts we know from the catalogue (university, verified degree or program). */
function useProgramFacts(app?: CollegeApplication) {
  const universityId = app?.universityId ?? "";
  const university = useGetUniversityDetailQuery(universityId, { skip: !universityId });
  const degrees = useGetUndergraduateDegreesQuery(universityId, {
    skip: !universityId || !app?.undergraduateDegreeId,
  });
  const program = useGetGraduateProgramQuery(app?.programId ?? "", { skip: !app?.programId });
  const u = university.data;
  const degree = degrees.data?.find((item) => item.id === app?.undergraduateDegreeId);
  const grad = program.data;
  const fee = u?.applicationFees?.find((item) => typeof item.fee === "number" && item.fee > 0);
  const symbol = fee?.currency?.symbol;
  return {
    universityName: u ? getTranslation(u.name) || undefined : undefined,
    logoUrl: u ? getUniversityLogoUrl(u) : undefined,
    location:
      [getTranslation(u?.location?.region), getTranslation(u?.location?.country)]
        .filter(Boolean)
        .join(" · ") || undefined,
    officialDeadline: degree?.deadlineAt || grad?.deadline || undefined,
    deadlineNote: degree?.deadlineNote || undefined,
    portalUrl: safeWebUrl(degree?.applicationUrl),
    programUrl: safeWebUrl(degree?.officialDegreeUrl) || safeWebUrl(grad?.officialSourceUrl),
    requirementsUrl: safeWebUrl(degree?.requirementsUrl),
    fee: fee
      ? symbol
        ? `${symbol}${fee.fee}`
        : `${fee.fee} ${fee.currency?.name ?? ""}`.trim()
      : undefined,
  };
}
type ProgramFacts = ReturnType<typeof useProgramFacts>;

export function ApplicantApplicationPage() {
  const counselor = useCounselorOnly();
  const location = useLocation();
  const returnTo = applicationListReturnTo(location.state);
  const returnState = { applicationListReturnTo: returnTo };
  const { applicationId = "" } = useParams();
  const query = useGetCollegeApplicationQuery(applicationId, {
    skip: !applicationId,
    pollingInterval: 10000,
    refetchOnMountOrArgChange: true,
  });
  const tasks = useGetApplicationTasksQuery({ page: 1, limit: 100 });
  const essays = useGetStudentEssaysQuery({ page: 1, limit: 100 });
  const [update, { isLoading: saving }] = useUpdateCollegeApplicationMutation();
  const [archive] = useArchiveCollegeApplicationMutation();
  const [params, setParams] = useSearchParams();
  const isSaved = query.data?.data?.status === "researching";
  const selectedWorkspaceTab = ["checklist", "writing", "details"].includes(
    params.get("tab") || "",
  )
    ? params.get("tab")!
    : isSaved
      ? "details"
      : "checklist";
  const changeWorkspaceTab = (key: string) => {
    const next = new URLSearchParams(params);
    next.set("tab", key);
    setParams(next, { replace: true, state: location.state });
  };
  const [status, setStatus] = useState<CollegeApplication["status"]>();
  const [notes, setNotes] = useState("");
  const [submissionDate, setSubmissionDate] = useState<Dayjs | null>(null);
  const [statusSnapshot, setStatusSnapshot] = useState<CollegeApplication>();
  const navigate = useNavigate();
  const app = query.data?.data;
  const facts = useProgramFacts(app);
  const applicationCounselor = app?.mentorId ? null : counselor;
  const startApplication = async () => {
    if (!app || app.status !== "researching" || saving) return;
    try {
      await update({
        id: app.id,
        data: { status: "applying", expectedUpdatedAt: app.updatedAt },
      }).unwrap();
      changeWorkspaceTab("checklist");
      message.success("Application started. Your saved details are ready.");
    } catch {
      message.error("Could not start this application. Please retry.");
    }
  };
  const openStatus = () => {
    const next = new URLSearchParams(params);
    next.set("action", "status");
    setParams(next, { state: location.state });
  };
  const action = params.get("action");
  useEffect(() => {
    if (action === "status" && app && !statusSnapshot) {
      setStatusSnapshot(app);
      setSubmissionDate(app.submittedAt ? dayjs(app.submittedAt) : null);
      setStatus(app.status);
      setNotes("");
    }
  }, [action, app?.id, app?.status, statusSnapshot]);
  const nextTask = tasks.data?.data
    .filter(
      (task) =>
        task.collegeApplicationId === applicationId &&
        !["completed", "cancelled"].includes(task.status),
    )
    .sort((a, b) =>
      (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
    )[0];
  const linkedEssays = (essays.data?.data ?? []).filter(
    (item) => item.collegeApplicationId === applicationId,
  );
  const closeStatus = (saved = false) => {
    if (
      !saved &&
      ((status && status !== app?.status) ||
        notes.trim() ||
        (submissionDate?.format("YYYY-MM-DD") ?? "") !==
          (statusSnapshot?.submittedAt ? dayjs(statusSnapshot.submittedAt).format("YYYY-MM-DD") : "")) &&
      !window.confirm("Discard your unsaved status changes?")
    )
      return;
    setStatusSnapshot(undefined);
    const next = new URLSearchParams(params);
    next.delete("action");
    setParams(next, { state: location.state });
  };
  const saveStatus = async () => {
    if (!app || !status) return;
    try {
      await update({
        id: app.id,
        data: {
          status,
          expectedUpdatedAt: statusSnapshot?.updatedAt,
          ...submissionDateFields(
            status,
            submissionDate?.format("YYYY-MM-DD"),
            statusSnapshot?.submittedAt,
          ),
          ...(notes.trim()
            ? {
                notes: [statusSnapshot?.notes, notes.trim()]
                  .filter(Boolean)
                  .join("\n"),
              }
            : {}),
        },
      }).unwrap();
      message.success("Application status updated.");
      closeStatus(true);
    } catch {
      message.error(
        "Could not update the status. Your changes are still here.",
      );
    }
  };
  const confirmArchive = () => {
    if (!app) return;
    Modal.confirm({
      title: "Archive this application?",
      content:
        "The application and its planning tasks leave active lists. Writing and documents stay saved. You can restore it from Archived applications.",
      okText: "Archive application",
      onOk: async () => {
        try {
          await archive(app.id).unwrap();
          message.success("Application archived.");
          navigate(returnTo);
        } catch {
          message.error("Could not archive this application.");
          throw new Error("Archive failed");
        }
      },
    });
  };

  const name = app
    ? app.universityName || facts.universityName || app.major || "Application"
    : "Application";
  const rows = requirementRows(app?.requirements);
  const done = rows.filter((row) => row.completed).length;
  const officialPage = facts.portalUrl || facts.programUrl;
  const editPath = app ? `/student-hub/applications/${app.id}/edit` : "";

  const header = app && {
    title: (
      <span className="apx-ws-title">
        {facts.logoUrl ? (
          <span className="apx-ws-logo" aria-hidden>
            <img src={facts.logoUrl} alt="" />
          </span>
        ) : (
          <span className="apx-ws-logo" aria-hidden>
            <Monogram name={name} size="lg" />
          </span>
        )}
        {name}
      </span>
    ),
    subtitle:
      [
        app.major || (isSaved ? "Program not chosen" : undefined),
        app.degreeLevel === "master"
          ? "Master’s"
          : app.degreeLevel === "bachelor"
            ? "Bachelor’s"
            : undefined,
        app.intake,
        app.submittedAt ? `Submitted ${displayDate(app.submittedAt)}` : undefined,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
    actions: (
      <>
        {officialPage && (
          <a
            className="satx-btn satx-btn--outline apx-ws-portal"
            href={officialPage}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ArrowUpRight size={16} aria-hidden /> {facts.portalUrl ? "Open portal" : "Official page"}
          </a>
        )}
        {isSaved ? (
          <button
            type="button"
            className="satx-btn satx-btn--primary"
            aria-busy={saving}
            disabled={saving}
            onClick={startApplication}
          >
            {saving ? "Starting…" : "Start application"}
          </button>
        ) : (
          <button type="button" className="satx-btn satx-btn--outline" onClick={openStatus}>
            <RefreshCw size={15} aria-hidden /> Update status
          </button>
        )}
        <Dropdown
          trigger={["click"]}
          menu={{
            items: [
              ...(!isSaved ? [{ key: "status", label: "Update status" }] : []),
              { key: "edit", label: isSaved ? "Edit details" : "Edit application" },
              { type: "divider" as const },
              { key: "archive", label: "Archive application", danger: true },
            ],
            onClick: ({ key }) => {
              if (key === "edit") navigate(editPath, { state: returnState });
              else if (key === "archive") confirmArchive();
              else openStatus();
            },
          }}
        >
          <button
            type="button"
            className="satx-btn satx-btn--outline apx-ws-more"
            aria-label="Application options"
          >
            <MoreHorizontal size={18} aria-hidden />
          </button>
        </Dropdown>
      </>
    ),
  };

  const notesCard = (compact: boolean) =>
    app && (
      <NotesCard
        app={app}
        compact={compact}
        counselor={!!applicationCounselor}
        editTo={`${editPath}#application-shared-notes`}
        returnState={returnState}
      />
    );
  const keyDates = app && (
    <KeyDates
      app={app}
      facts={facts}
      nextTask={nextTask}
      setDateTo={isSaved || app.status === "applying" ? `${editPath}#deadline` : undefined}
      returnState={returnState}
      universityName={name}
    />
  );
  const support = app &&
    (applicationCounselor ? (
      <div className="satx-card apx-card apx-ws-counselor">
        <SchoolCounselorCard key={app.id} counselor={applicationCounselor} />
      </div>
    ) : (
      <AppsCard title={app.mentorId ? "Your mentor" : "Mentor"} className="apx-ws-mentor" labelledBy="apx-ws-mentor-title">
        <ApplicationMentor key={app.id} application={app} />
      </AppsCard>
    ));

  return (
    <AppsPage
      back={{ label: "All applications", to: returnTo }}
      title={header ? header.title : "Application"}
      titleAside={app && <ApplicationStatusPill status={app.status} />}
      subtitle={header?.subtitle}
      actions={header?.actions}
    >
      <div className="apx-ws">
        <QueryState
          hasData={!!app}
          loading={query.isLoading}
          error={query.isError || (!query.isLoading && !app)}
          retry={query.refetch}
        >
          {app && (
            <>
              {!["researching", "applying"].includes(app.status) && (
                <section
                  className="satx-card apx-ws-outcome"
                  aria-label="Application outcome tracking"
                >
                  <Tile
                    icon={app.status === "accepted" ? CheckCircle2 : ["submitted", "under_review"].includes(app.status) ? Hourglass : Info}
                    tone={app.status === "accepted" ? "ok" : app.status === "rejected" ? "muted" : "info"}
                  />
                  <div className="apx-ws-outcome__text">
                    <h2>
                      {["submitted", "under_review"].includes(app.status)
                        ? "Track your outcome"
                        : `Decision: ${applicationStatusLabels[app.status] ?? app.status}`}
                    </h2>
                    <p>
                      {["submitted", "under_review"].includes(app.status)
                        ? "Record updates from the university as they arrive."
                        : "Keep your decision and next steps up to date."}
                    </p>
                  </div>
                </section>
              )}
              <ViewTabs
                className="satx-seg apx-ws-tabs"
                ariaLabel="Application sections"
                value={selectedWorkspaceTab}
                onChange={changeWorkspaceTab}
                items={[
                  {
                    key: "checklist",
                    label: (
                      <>
                        Checklist
                        {rows.length > 0 && (
                          <span className="tc-tab-count">
                            {done}/{rows.length}
                          </span>
                        )}
                      </>
                    ),
                  },
                  {
                    key: "writing",
                    label: "Writing",
                    count: essays.data ? linkedEssays.length : undefined,
                  },
                  { key: "details", label: "Details" },
                ]}
              />

              {selectedWorkspaceTab === "checklist" && (
                <AppsColumns
                  main={
                    <>
                      {rows.length > 0 && (
                        <ProgressCard app={app} facts={facts} rows={rows} />
                      )}
                      <section
                        className="satx-card apx-card apx-ws-checklist"
                        aria-label="Application checklist"
                      >
                        <ApplicationRequirements
                          compact
                          heading="Requirements"
                          description={`What ${name} asks for, grouped. Tick items off as you finish them.`}
                          setup={
                            app.status === "applying"
                              ? {
                                  programName:
                                    app.major ||
                                    (app.programId || app.undergraduateDegreeId
                                      ? "Linked program"
                                      : undefined),
                                  renderProgramLink: (children) => (
                                    <Link
                                      className="application-checklist-step"
                                      aria-label={
                                        app.major ||
                                        app.programId ||
                                        app.undergraduateDegreeId
                                          ? "Edit program"
                                          : "Choose a program"
                                      }
                                      to={`${editPath}#major`}
                                      state={returnState}
                                    >
                                      {children}
                                    </Link>
                                  ),
                                }
                              : undefined
                          }
                          actions={
                            <Link className="satx-link apx-ws-docs" to="/student-hub/documents">
                              <FileText size={15} aria-hidden /> Documents
                            </Link>
                          }
                          rowAction={(row, group) => {
                            if (group === "Essays & writing") {
                              const essay = linkedEssays.find(
                                (item) =>
                                  item.title?.trim().toLowerCase() ===
                                  row.title.trim().toLowerCase(),
                              );
                              return essay ? (
                                <Link
                                  className="satx-btn satx-btn--primary satx-btn--sm"
                                  to={`/student-hub/essays/${essay.id}`}
                                  aria-label={`Continue writing: ${row.title}`}
                                >
                                  <PenLine size={14} aria-hidden /> Continue writing
                                </Link>
                              ) : (
                                <Link
                                  className="satx-btn satx-btn--outline satx-btn--sm"
                                  to={`/student-hub/essays/new?application=${app.id}`}
                                  aria-label={`Start a draft: ${row.title}`}
                                >
                                  <Plus size={14} aria-hidden /> Start draft
                                </Link>
                              );
                            }
                            if (group === "Documents" || group === "Tests")
                              return (
                                <Link
                                  className="satx-btn satx-btn--outline satx-btn--sm"
                                  to="/student-hub/documents"
                                  aria-label={`Add a file: ${row.title}`}
                                >
                                  Add file
                                </Link>
                              );
                            return null;
                          }}
                          key={app.id}
                          requirements={app.requirements}
                          updatedAt={app.updatedAt}
                          onSave={(requirements, expectedUpdatedAt) =>
                            update({
                              id: app.id,
                              data: { requirements, expectedUpdatedAt },
                            }).unwrap()
                          }
                        />
                      </section>
                    </>
                  }
                  side={
                    <>
                      {keyDates}
                      {notesCard(true)}
                      {support}
                    </>
                  }
                />
              )}

              {selectedWorkspaceTab === "writing" && (
                <AppsColumns
                  main={
                    <AppsCard
                      className="apx-ws-writing"
                      labelledBy="apx-ws-writing-title"
                      title={`Essays for ${name}`}
                      meta="Drafts are saved in Essays and linked to this application."
                      action={
                        <Link
                          className="satx-btn satx-btn--outline satx-btn--sm"
                          to={`/student-hub/essays/new?application=${app.id}`}
                        >
                          <Plus size={15} aria-hidden="true" /> New draft
                        </Link>
                      }
                    >
                      {essays.isLoading ? (
                        <LoaderBlock minHeight={96} size={40} />
                      ) : essays.isError ? (
                        <Alert
                          type="warning"
                          message="Writing could not be loaded."
                          action={
                            <Button onClick={() => essays.refetch()}>
                              Retry
                            </Button>
                          }
                        />
                      ) : linkedEssays.length ? (
                        <ul className="apx-ws-essays">
                          {linkedEssays.map((essay) => (
                            <EssayCard key={essay.id} essay={essay} />
                          ))}
                        </ul>
                      ) : (
                        <div className="apx-ws-empty">
                          <Tile icon={PenLine} tone="muted" size="lg" />
                          <p>No drafts yet.</p>
                          <span className="satx-muted">
                            Start a draft for this application’s essays and short answers.
                          </span>
                        </div>
                      )}
                    </AppsCard>
                  }
                  side={
                    <>
                      <LatestFeedback essays={linkedEssays} counselor={!!applicationCounselor} />
                      <AppsCard title="Before you submit" labelledBy="apx-ws-tips-title" className="apx-ws-tips">
                        <ul className="apx-ws-checks">
                          {[
                            "Answer the exact prompt first",
                            "Stay within the word limit",
                            "Make it specific to this program",
                            applicationCounselor
                              ? "Ask your counselor for a final read"
                              : "Ask your mentor for a final read",
                          ].map((tip) => (
                            <li key={tip}>
                              <CheckCircle2 size={16} aria-hidden /> {tip}
                            </li>
                          ))}
                        </ul>
                      </AppsCard>
                    </>
                  }
                />
              )}

              {selectedWorkspaceTab === "details" && (
                <AppsColumns
                  main={
                    <>
                      <ProgramDetails
                        app={app}
                        facts={facts}
                        name={name}
                        isSaved={isSaved}
                        editPath={editPath}
                        returnState={returnState}
                      />
                      {notesCard(false)}
                      <AppsCard className="apx-ws-activity">
                        <details>
                          <summary>
                            <span>
                              <strong>Activity</strong>
                              <small>Status changes and checklist updates</small>
                            </span>
                          </summary>
                          <ApplicationTimeline
                            createdAt={app.createdAt}
                            activity={app.activity}
                          />
                        </details>
                      </AppsCard>
                    </>
                  }
                  side={
                    <>
                      <AppsCard title="Useful links" labelledBy="apx-ws-links-title" className="apx-ws-links">
                        <ul className="apx-ws-linklist">
                          {facts.portalUrl && (
                            <ExternalRow icon={ArrowUpRight} label="Application portal" url={facts.portalUrl} />
                          )}
                          {facts.programUrl && (
                            <ExternalRow icon={BookOpen} label="Program page" url={facts.programUrl} />
                          )}
                          {facts.requirementsUrl && (
                            <ExternalRow icon={ListChecks} label="Admission requirements" url={facts.requirementsUrl} />
                          )}
                          {app.universityId && (
                            <li>
                              <ApplicationSourceLink app={app} />
                            </li>
                          )}
                          {!isSaved && (
                            <li>
                              <Link
                                className="apx-ws-link"
                                to={`/student-hub/tasks?application=${encodeURIComponent(app.id)}`}
                              >
                                <Tile icon={Clock} tone="muted" size="sm" />
                                <span className="apx-ws-link__text">
                                  <strong>Tasks</strong>
                                  <small>{nextTask ? `Next: ${nextTask.title}` : "Planning tasks for this application"}</small>
                                </span>
                                <ArrowRight size={15} aria-hidden="true" />
                              </Link>
                            </li>
                          )}
                          <li>
                            <Link className="apx-ws-link" to="/student-hub/documents">
                              <Tile icon={FileText} tone="muted" size="sm" />
                              <span className="apx-ws-link__text">
                                <strong>Documents</strong>
                                <small>Transcripts, scores and letters</small>
                              </span>
                              <ArrowRight size={15} aria-hidden="true" />
                            </Link>
                          </li>
                        </ul>
                        {!isSaved && tasks.isError && (
                          <Alert
                            type="warning"
                            message="Tasks could not be loaded."
                            action={
                              <Button onClick={() => tasks.refetch()}>
                                Retry
                              </Button>
                            }
                          />
                        )}
                      </AppsCard>
                      {keyDates}
                      {support}
                      <button type="button" className="apx-ws-remove" onClick={confirmArchive}>
                        Archive this application
                      </button>
                    </>
                  }
                />
              )}

              {app.status === "applying" && (
                <p className="apx-ws-footnote">
                  <Info size={14} aria-hidden /> Submit through the university’s official platform.
                </p>
              )}

              <Modal
                rootClassName="applicant-modal apx-ws-modal"
                width={520}
                title={
                  <span className="apx-ws-modal__title">
                    Update application status
                    <small>{[name, app.major].filter(Boolean).join(" · ")}</small>
                  </span>
                }
                open={params.get("action") === "status"}
                onCancel={() => closeStatus()}
                onOk={saveStatus}
                confirmLoading={saving}
                okText="Save status"
                okButtonProps={{ disabled: !status || status === app.status }}
                footer={(_, { OkBtn, CancelBtn }) => (
                  <div className="apx-ws-modal__foot">
                    <p>
                      <Info size={14} aria-hidden /> This updates your tracker only. It does not submit an application.
                    </p>
                    <CancelBtn />
                    <OkBtn />
                  </div>
                )}
              >
                <fieldset className="apx-ws-status">
                  <legend className="satx-sr">Status</legend>
                  <div className="apx-ws-status__list">
                    {STATUS_STEPS.map((step, index) => (
                      <StatusOption
                        key={step.value}
                        id={index === 0 ? "application-status" : undefined}
                        value={step.value}
                        current={status ?? app.status}
                        saved={app.status}
                        onSelect={setStatus}
                      >
                        <Tile icon={step.icon} tone={step.tone} size="sm" />
                        <span className="apx-ws-status__text">
                          <strong>{applicationStatusLabels[step.value]}</strong>
                          <small>{step.hint}</small>
                        </span>
                      </StatusOption>
                    ))}
                  </div>
                  <p className="apx-ws-eyebrow" aria-hidden>
                    Got a decision?
                  </p>
                  <div className="apx-ws-status__decisions">
                    {DECISIONS.map((decision) => (
                      <StatusOption
                        key={decision.value}
                        chip
                        value={decision.value}
                        current={status ?? app.status}
                        saved={app.status}
                        onSelect={setStatus}
                      >
                        <span className={`apx-ws-dot apx-ws-dot--${decision.tone}`} aria-hidden />
                        {applicationStatusLabels[decision.value]}
                      </StatusOption>
                    ))}
                  </div>
                </fieldset>
                <Form layout="vertical" className="apx-ws-status__form">
                  {(status === "submitted" || status === "under_review") && (
                    <Form.Item
                      label="Submission date (optional)"
                      extra="Leave blank if the date is unknown."
                    >
                      <DatePicker
                        value={submissionDate}
                        onChange={setSubmissionDate}
                        disabledDate={(date) => date.isAfter(dayjs(), "day")}
                      />
                    </Form.Item>
                  )}
                  <Form.Item
                    label="Notes (optional)"
                    htmlFor="application-status-notes"
                  >
                    <Input.TextArea
                      id="application-status-notes"
                      aria-label="Notes (optional)"
                      rows={3}
                      placeholder="e.g. Interview invite arrived by email"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                    />
                  </Form.Item>
                </Form>
              </Modal>
            </>
          )}
        </QueryState>
      </div>
    </AppsPage>
  );
}

function StatusOption({
  id,
  value,
  current,
  saved,
  onSelect,
  chip,
  children,
}: {
  id?: string;
  value: Status;
  current: Status;
  saved: Status;
  onSelect: (value: Status) => void;
  chip?: boolean;
  children: ReactNode;
}) {
  const on = current === value;
  return (
    <label className={`apx-ws-option${chip ? " apx-ws-option--chip" : ""}${on ? " is-on" : ""}`}>
      <input
        id={id}
        className="satx-sr"
        type="radio"
        name="application-status"
        value={value}
        checked={on}
        onChange={() => onSelect(value)}
      />
      {children}
      {saved === value && <span className="apx-ws-option__now">Current</span>}
      {!chip && <span className="apx-ws-option__radio" aria-hidden />}
    </label>
  );
}

function ProgressCard({
  app,
  facts,
  rows,
}: {
  app: CollegeApplication;
  facts: ProgramFacts;
  rows: ReturnType<typeof requirementRows>;
}) {
  const left = rows.filter((row) => !row.completed);
  const done = rows.length - left.length;
  const deadline = app.deadline || facts.officialDeadline;
  const days = daysUntil(deadline);
  const titles = left.slice(0, 2).map((row) => row.title);
  const platform = app.applicationType ? PLATFORM[app.applicationType] : undefined;
  return (
    <section className="satx-card apx-ws-progress" aria-labelledby="apx-ws-progress-title">
      <FsRing
        size={124}
        value={rows.length ? done / rows.length : 0}
        label={`${done}/${rows.length}`}
        caption="ready"
        ariaLabel={`${done} of ${rows.length} requirements done`}
      />
      <div className="apx-ws-progress__body">
        <h2 id="apx-ws-progress-title">
          {left.length
            ? `${plural(left.length, "thing")} left${deadline && days && days.days >= 0 ? ` before ${displayDate(deadline)}` : ""}`
            : "Every requirement is ticked off"}
        </h2>
        <p>
          {left.length
            ? `Next: ${titles.join(" and ")}${left.length > 2 ? ` and ${left.length - 2} more` : ""}.`
            : app.status === "applying"
              ? "When you have submitted through the university, update the status here."
              : "Keep your status up to date as you hear back."}
        </p>
        <div className="apx-ws-chips">
          {days && (
            <span className={`apx-ws-chip${days.days < 0 ? " is-late" : ""}`}>
              <CalendarClock size={14} aria-hidden />
              {days.days > 1
                ? `${days.days} days left`
                : days.days >= 0
                  ? `Due ${days.label}`
                  : `Date passed ${days.label}`}
            </span>
          )}
          {facts.fee && (
            <span className="apx-ws-chip">
              <FileText size={14} aria-hidden /> Fee {facts.fee}
            </span>
          )}
          {platform && (
            <span className="apx-ws-chip">
              <ArrowUpRight size={14} aria-hidden /> {platform}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

type KeyDate = { id: string; iso: string; title: string; meta: string; done?: boolean; plan?: boolean };

function KeyDates({
  app,
  facts,
  nextTask,
  setDateTo,
  returnState,
  universityName,
}: {
  app: CollegeApplication;
  facts: ProgramFacts;
  nextTask?: { title: string; dueDate?: string | null };
  setDateTo?: string;
  returnState: unknown;
  universityName: string;
}) {
  const entries: KeyDate[] = [];
  const add = (id: string, value: string | null | undefined, title: string, meta?: string, extra?: Partial<KeyDate>) => {
    const iso = localIso(value);
    if (!iso) return;
    const rel = daysFrom(iso)?.label;
    entries.push({ id, iso, title, meta: [rel, meta].filter(Boolean).join(" · "), ...extra });
  };
  if (["researching", "applying"].includes(app.status))
    add("plan", app.deadline, "Your planning date", undefined, { plan: true });
  add("official", facts.officialDeadline, "Official deadline", facts.deadlineNote, { plan: true });
  add("submitted", app.submittedAt, "Submitted", undefined, { done: true });
  if (nextTask) add("task", nextTask.dueDate, nextTask.title, "Next task");
  entries.sort((a, b) => a.iso.localeCompare(b.iso));
  const hot = entries.find((entry) => entry.plan && (daysFrom(entry.iso)?.days ?? -1) >= 0);
  return (
    <AppsCard
      title="Key dates"
      meta={`Planning dates · confirm with ${universityName}`}
      labelledBy="apx-ws-dates-title"
      className="apx-ws-dates"
    >
      {entries.length ? (
        <ul className="fs-list fs-list--tight apx-ws-datelist">
          {entries.map((entry) => {
            const past = (daysFrom(entry.iso)?.days ?? 0) < 0;
            return (
              <li key={entry.id} className={`fs-row${past && !entry.done ? " is-past" : ""}`}>
                <DateTile iso={entry.iso} hot={entry === hot} />
                <span className="fs-row__main">
                  <span className="fs-row__title">{entry.title}</span>
                  <span className={`fs-row__meta${entry === hot ? " is-hot" : ""}`}>{entry.meta}</span>
                </span>
                {(entry.done || (past && entry.id !== "task")) && (
                  <CheckCircle2 className="apx-ws-datelist__done" size={17} aria-label="Passed" />
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="apx-ws-muted">
          No dates yet.{" "}
          {setDateTo && (
            <Link className="satx-link" to={setDateTo} state={returnState}>
              Set planning date
            </Link>
          )}
        </p>
      )}
    </AppsCard>
  );
}

function NotesCard({
  app,
  compact,
  counselor,
  editTo,
  returnState,
}: {
  app: CollegeApplication;
  compact: boolean;
  counselor: boolean;
  editTo: string;
  returnState: unknown;
}) {
  const sections = [
    ["Why this program?", app.whyThisSchool],
    [counselor ? "Shared notes" : "Shared with mentors", app.sharedNotes],
    ["Private notes", app.notes],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]?.trim()));
  const hasNotes = sections.length > 0;
  return (
    <section
      className={`satx-card apx-card apx-ws-notes${compact ? " is-compact" : ""}`}
      aria-label="Application notes"
    >
      <div className="satx-card-head apx-card__head">
        <div>
          <h2>{compact ? "Notes" : "Why this program & notes"}</h2>
          <p className="satx-muted">Keep your story consistent across essays.</p>
        </div>
        <Link className="satx-link apx-ws-edit" to={editTo} state={returnState}>
          {hasNotes ? "Edit" : "Add note"}
        </Link>
      </div>
      {hasNotes ? (
        sections.map(([label, text]) => (
          <div className="apx-ws-note" key={label}>
            <h3>{label}</h3>
            <p>{text}</p>
          </div>
        ))
      ) : (
        <p className="apx-ws-muted">Keep your reasons for applying and questions here.</p>
      )}
    </section>
  );
}

function ProgramDetails({
  app,
  facts,
  name,
  isSaved,
  editPath,
  returnState,
}: {
  app: CollegeApplication;
  facts: ProgramFacts;
  name: string;
  isSaved: boolean;
  editPath: string;
  returnState: unknown;
}) {
  const choose = (hash: string, label: string) => (
    <Link className="satx-link" to={`${editPath}#${hash}`} state={returnState}>
      {label}
    </Link>
  );
  const fields: [string, ReactNode][] = [
    ["University", name],
    ...(facts.location ? [["Location", facts.location] as [string, ReactNode]] : []),
    ["Program", app.major || (app.programId || app.undergraduateDegreeId ? "Linked program" : choose("major", "Choose a program"))],
    ["Degree", app.degreeLevel === "master" ? "Master’s" : "Bachelor’s"],
    ["Intake", app.intake || (isSaved ? choose("intake", "Choose intake") : "Not set")],
    ...(app.category ? [["List category", CATEGORY[app.category] ?? app.category] as [string, ReactNode]] : []),
    ["Your planning date", app.deadline ? displayDate(app.deadline) : isSaved ? choose("deadline", "Set planning date") : "Not set"],
    ...(facts.officialDeadline
      ? [["Official deadline", `${displayDate(facts.officialDeadline)} · confirm on the university website`] as [string, ReactNode]]
      : []),
    ...(app.applicationType ? [["Application platform", PLATFORM[app.applicationType] ?? app.applicationType] as [string, ReactNode]] : []),
    ...(facts.fee ? [["Application fee", facts.fee] as [string, ReactNode]] : []),
    ...(!["researching", "applying"].includes(app.status)
      ? [["Submitted", app.submittedAt ? displayDate(app.submittedAt) : "Not recorded"] as [string, ReactNode]]
      : []),
  ];
  const plan = localIso(app.deadline);
  const official = localIso(facts.officialDeadline);
  const gap = plan && official ? Math.round((Date.parse(official) - Date.parse(plan)) / 86_400_000) : null;
  return (
    <AppsCard
      title={isSaved ? "Your plan" : "Program"}
      meta="The basics of this application"
      labelledBy="apx-ws-program-title"
      className="apx-ws-program"
      action={
        <Link className="satx-btn satx-btn--outline satx-btn--sm" to={editPath} state={returnState}>
          <PenLine size={14} aria-hidden /> {isSaved ? "Edit details" : "Edit plan"}
        </Link>
      }
    >
      <dl className="apx-ws-facts">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {gap !== null && (
        <p className={`apx-ws-notice apx-ws-notice--${gap > 0 ? "ok" : "warn"}`} role="note">
          {gap > 0 ? <ShieldCheck size={16} aria-hidden /> : <TriangleAlert size={16} aria-hidden />}
          {gap > 0
            ? `Your planning date is ${plural(gap, "day")} before the official deadline. That’s a good buffer.`
            : gap === 0
              ? "Your planning date is the official deadline day. Plan to finish a few days earlier."
              : `Your planning date is ${plural(-gap, "day")} after the official deadline. Move it earlier so you don’t miss it.`}
        </p>
      )}
    </AppsCard>
  );
}

function EssayCard({ essay }: { essay: StudentEssay }) {
  const feedback = Boolean(getMentorFeedbackText(essay.mentorFeedback));
  const [label, tone] = ESSAY_STATUS[essay.status] ?? [essay.status.replaceAll("_", " "), "neutral"];
  const words = essay.wordCount ?? 0;
  const limit = essayWordLimit(essay.essayType);
  const writing = ["draft", "revision"].includes(essay.status);
  const to = `/student-hub/essays/${essay.id}`;
  const title = essay.title || "Untitled draft";
  return (
    <li className="apx-ws-essay">
      <div className="apx-ws-essay__top">
        <Tile icon={PenLine} tone={tone === "ok" ? "ok" : tone === "info" ? "info" : "brand"} size="sm" />
        <div className="apx-ws-essay__id">
          <Link className="apx-ws-essay__title" to={`${to}${feedback ? "?feedback=mentor" : ""}`} title={title}>
            {title}
          </Link>
          {essay.updatedAt && <span className="apx-ws-essay__meta">Edited {displayDate(essay.updatedAt)}</span>}
        </div>
        {feedback ? <Pill tone="brand">Feedback</Pill> : <Pill tone={tone}>{label}</Pill>}
      </div>
      {essay.prompt?.trim() && <p className="apx-ws-essay__prompt">“{essay.prompt.trim()}”</p>}
      <div className="apx-ws-essay__foot">
        <div className="apx-ws-essay__words">
          <span>{limit ? `${words} / ${limit} words` : `${words} words`}</span>
          {limit ? (
            <Meter
              value={words / limit}
              size="sm"
              tone={words > limit ? "danger" : words >= limit * 0.9 ? "ok" : "brand"}
              label={`${words} of ${limit} words`}
            />
          ) : null}
        </div>
        <div className="apx-ws-essay__actions">
          {feedback && (
            <Link className="satx-btn satx-btn--outline satx-btn--sm" to={`${to}?feedback=mentor`}>
              Read feedback
            </Link>
          )}
          <Link
            className={`satx-btn satx-btn--sm ${writing && !feedback ? "satx-btn--primary" : "satx-btn--outline"}`}
            to={to}
            aria-label={`${writing ? "Continue writing" : "Open essay"}: ${title}`}
          >
            {writing ? <PenLine size={14} aria-hidden /> : <ArrowRight size={14} aria-hidden />}
            {writing ? "Continue writing" : "Open essay"}
          </Link>
        </div>
      </div>
    </li>
  );
}

function LatestFeedback({ essays, counselor }: { essays: StudentEssay[]; counselor: boolean }) {
  const latest = essays
    .filter((essay) => getMentorFeedbackText(essay.mentorFeedback))
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))[0];
  if (!latest) return null;
  const fb = latest.mentorFeedback;
  const reviewer = typeof fb === "object" && fb?.mentorName ? fb.mentorName : counselor ? "Your counselor" : "Your mentor";
  const when = typeof fb === "object" && fb?.lastReviewed ? fb.lastReviewed : undefined;
  return (
    <AppsCard
      title="Latest feedback"
      meta={`On ${latest.title || "Untitled draft"}`}
      labelledBy="apx-ws-feedback-title"
      className="apx-ws-feedback"
    >
      <div className="apx-ws-feedback__who">
        <Avatar name={typeof fb === "object" ? fb?.mentorName : undefined} size="sm" />
        <span>
          <strong>{reviewer}</strong>
          {when && <small>{displayDate(when)}</small>}
        </span>
      </div>
      <blockquote className="apx-ws-feedback__quote">“{getMentorFeedbackText(fb)}”</blockquote>
      <Link className="satx-btn satx-btn--outline satx-btn--sm" to={`/student-hub/essays/${latest.id}?feedback=mentor`}>
        Open feedback
      </Link>
    </AppsCard>
  );
}

function ExternalRow({ icon, label, url }: { icon: LucideIcon; label: string; url: string }) {
  return (
    <li>
      <a className="apx-ws-link" href={url} target="_blank" rel="noopener noreferrer">
        <Tile icon={icon} tone="muted" size="sm" />
        <span className="apx-ws-link__text">
          <strong>{label}</strong>
          <small>{hostOf(url)}</small>
        </span>
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </li>
  );
}

function ApplicationSourceLink({ app }: { app: CollegeApplication }) {
  const degrees = useGetUndergraduateDegreesQuery(app.universityId ?? "", {
    skip: !app.universityId || !app.undergraduateDegreeId,
  });
  const university = useGetUniversityDetailQuery(app.universityId ?? "", {
    skip:
      !app.universityId ||
      app.degreeLevel !== "bachelor" ||
      !!app.undergraduateDegreeId ||
      !app.major,
  });
  const degree = degrees.data?.find(
    (item) => item.id === app.undergraduateDegreeId,
  );
  const major = university.data?.majors?.find(
    (item) =>
      item.type === "undergraduate" &&
      getTranslation(item.name).trim().toLowerCase() ===
        app.major?.trim().toLowerCase(),
  );
  const href = degree
    ? `/student-hub/universities/${app.universityId}/degrees/${degree.slug}`
    : major
      ? `/student-hub/universities/${app.universityId}/study-areas/${major.id}`
      : app.universityId
        ? `/student-hub/universities/${app.universityId}`
        : `/student-hub/applications/${app.id}/edit`;
  return (
    <Link className="apx-ws-link" to={href}>
      <Tile icon={BookOpen} tone="muted" size="sm" />
      <span className="apx-ws-link__text">
        <strong>{degree || major || app.programId ? "Program details" : "View university"}</strong>
        <small>In TopCoach</small>
      </span>
      <ArrowRight size={15} aria-hidden="true" />
    </Link>
  );
}
