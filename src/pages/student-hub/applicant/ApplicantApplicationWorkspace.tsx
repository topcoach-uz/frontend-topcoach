import { useSegmentLens } from "src/hooks/useSegmentLens";
import dayjs, { type Dayjs } from "dayjs";
import { submissionDateFields } from "./applicationPlanning";
import {
  applicationListReturnTo,
  updateApplicationListParams,
} from "./applicationNavigation";
import ApplicationSummaryCard from "./ApplicationSummaryCard";
import { useGetUniversityDetailQuery } from "src/app/services/universities";
import { useGetUndergraduateDegreesQuery } from "src/app/services/undergraduateDegreesApi";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Dropdown,
  DatePicker,
  Form,
  Input,
  Modal,
  Select,
  Tag,
  Tabs,
  message,
} from "antd";
import { LoaderBlock, LoadingMark } from "src/components/loader";
import {
  ArrowLeft,
  ArrowRight,
  Search,
  Plus,
  MoreHorizontal,
  SlidersHorizontal,
  ClipboardList,
  Building2,
  FileText,
  ListChecks,
  ExternalLink,
} from "lucide-react";
import {
  Link,
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  useGetArchivedCollegeApplicationsQuery,
  useArchiveCollegeApplicationMutation,
  useRestoreCollegeApplicationMutation,
  useGetCollegeApplicationsQuery,
  useGetCollegeApplicationQuery,
  useGetApplicationTasksQuery,
  useGetScholarshipApplicationsQuery,
  useUpdateCollegeApplicationMutation,
} from "src/app/services/student-hub/applicationTrackingApi";
import {
  useGetMenteeTasksQuery,
  useGetMenteePipelineQuery,
} from "src/app/services/fullSupportApi";
import {
  filterApplications,
  groupMilestones,
  milestoneType,
} from "./applicationListModel";
import { buildApplicationMilestones } from "./applicationMilestones";
import { getMentorFeedbackText } from "./essayFeedbackModel";
import { useGetStudentEssaysQuery } from "src/app/services/student-hub/essayManagementApi";
import type { CollegeApplication } from "src/app/services/student-hub/types";
import {
  useGetGraduateProgramQuery,
  type GraduateProgramFact,
} from "src/app/services/graduateProgramsApi";
import { getTranslation } from "src/lib/i18n/translationUtils";
import {
  ApplicantPage,
  Breadcrumb,
  QueryState,
  UniversityIdentity,
  displayDate,
  applicationStatusLabels,
} from "./ApplicantPage";
import ScholarshipManagement from "./ScholarshipManagement";
import ApplicationRequirements from "./ApplicationRequirements";
import ApplicationMentor from "./ApplicationMentor";
import { SchoolCounselorCard, useCounselorOnly } from "./SchoolCounselor";
import ApplicationTimeline from "../applications/components/ApplicationTimeline";
import { NextStepCard } from "./NextStepCard";
import { useApplicantOverview } from "./ApplicantOverviewContext";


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
  const [params, setParams] = useSearchParams();
  const isSaved = query.data?.data?.status === "researching";
  const selectedWorkspaceTab = ["checklist", "writing", "details"].includes(
    params.get("tab") || "",
  )
    ? params.get("tab")!
    : isSaved
      ? "details"
      : "checklist";
  const workspaceLens = useSegmentLens<HTMLDivElement>(".is-active", [
    selectedWorkspaceTab,
  ]);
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
  return (
    <ApplicantPage
      className={`application-workspace${isSaved ? " application-workspace--saved" : ""}`}
    >
      <Link className="application-workspace-back" to={returnTo}>
        <ArrowLeft size={16} aria-hidden="true" /> Applications
      </Link>
      <QueryState
        hasData={!!app}
        loading={query.isLoading}
        error={query.isError || (!query.isLoading && !app)}
        retry={query.refetch}
      >
        {app && (
          <>
            <header className="application-workspace-header">
              <div>
                <h1>{app.universityName || app.major || "Application"}</h1>
                <p>
                  {[
                    app.major || (isSaved ? "Program not chosen" : undefined),
                    app.degreeLevel === "master"
                      ? "Master’s"
                      : app.degreeLevel === "bachelor"
                        ? "Bachelor’s"
                        : undefined,
                    isSaved ? app.intake : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="application-workspace-actions">
                <span
                  className={`application-workspace-status application-workspace-status--${app.status}`}
                >
                  {applicationStatusLabels[app.status] ?? app.status}
                </span>
                {isSaved && (
                  <Button
                    type="primary"
                    loading={saving}
                    onClick={startApplication}
                  >
                    Start application
                  </Button>
                )}
                <Dropdown
                  trigger={["click"]}
                  menu={{
                    items: [
                      ...(!isSaved
                        ? [{ key: "status", label: "Update status" }]
                        : []),
                      {
                        key: "edit",
                        label: isSaved ? "Edit details" : "Edit application",
                      },
                    ],
                    onClick: ({ key }) => {
                      if (key === "edit")
                        navigate(`/student-hub/applications/${app.id}/edit`, {
                          state: returnState,
                        });
                      else {
                        const next = new URLSearchParams(params);
                        next.set("action", "status");
                        setParams(next, { state: location.state });
                      }
                    },
                  }}
                >
                  <Button
                    type="text"
                    aria-label="Application options"
                    icon={<MoreHorizontal size={20} />}
                  />
                </Dropdown>
              </div>
            </header>
            {!isSaved &&
              (app.intake ||
                app.submittedAt ||
                (app.deadline && app.status === "applying")) && (
                <div className="application-workspace-meta">
                  {app.intake && <span>{app.intake}</span>}
                  {app.deadline &&
                    ["researching", "applying"].includes(app.status) && (
                      <span>
                        Planning date{" "}
                        <strong>{displayDate(app.deadline)}</strong>
                      </span>
                    )}
                  {app.submittedAt && (
                    <span>
                      Submitted <strong>{displayDate(app.submittedAt)}</strong>
                    </span>
                  )}
                </div>
              )}
            {!["researching", "applying"].includes(app.status) && (
              <section
                className="application-workspace-outcome"
                aria-label="Application outcome tracking"
              >
                <div>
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
                <Button
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    next.set("action", "status");
                    setParams(next, { state: location.state });
                  }}
                >
                  Update status
                </Button>
              </section>
            )}
            <Tabs
              className="application-workspace-tabs"
              activeKey={selectedWorkspaceTab}
              onChange={changeWorkspaceTab}
              renderTabBar={() => (
                <div
                  ref={workspaceLens.ref}
                  className="applicant-view-tabs application-workspace-switcher"
                  data-lens={
                    workspaceLens.lensStyle.width != null ? "on" : undefined
                  }
                  role="group"
                  aria-label="Application sections"
                >
                  <span
                    className="applicant-view-tabs__lens"
                    style={workspaceLens.lensStyle}
                    aria-hidden
                  />
                  {[
                    ["checklist", "Checklist"],
                    ["writing", "Writing"],
                    ["details", "Details"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={
                        selectedWorkspaceTab === key ? "is-active" : undefined
                      }
                      aria-pressed={selectedWorkspaceTab === key}
                      onClick={() => changeWorkspaceTab(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              items={[
                {
                  key: "checklist",
                  label: "Checklist",
                  forceRender: true,
                  children: (
                    <section
                      className="applicant-panel application-workspace-checklist"
                      aria-label="Application checklist"
                    >
                      <ApplicationRequirements
                        compact
                        heading="Requirements"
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
                                    to={`/student-hub/applications/${app.id}/edit#major`}
                                    state={returnState}
                                  >
                                    {children}
                                  </Link>
                                ),
                              }
                            : undefined
                        }
                        actions={
                          <Link to="/student-hub/documents">Documents</Link>
                        }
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
                  ),
                },
                {
                  key: "writing",
                  label: "Writing",
                  forceRender: true,
                  children: (
                    <section
                      className="applicant-panel application-workspace-writing"
                      aria-label="Application writing"
                    >
                      <div className="application-workspace-section-heading">
                        <h2>Drafts</h2>
                        <Link
                          className="application-workspace-new-draft"
                          to={`/student-hub/essays/new?application=${app.id}`}
                        >
                          <Plus size={15} aria-hidden="true" /> New draft
                        </Link>
                      </div>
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
                        linkedEssays.map((essay) => {
                          const feedback = Boolean(
                            getMentorFeedbackText(essay.mentorFeedback),
                          );
                          return (
                            <Link
                              className="application-workspace-draft"
                              key={essay.id}
                              to={`/student-hub/essays/${essay.id}${feedback ? "?feedback=mentor" : ""}`}
                            >
                              <strong title={essay.title || "Untitled draft"}>
                                {essay.title || "Untitled draft"}
                              </strong>
                              <span className="application-workspace-draft-meta">
                                <span
                                  className={
                                    feedback
                                      ? "application-workspace-feedback"
                                      : undefined
                                  }
                                >
                                  {feedback
                                    ? "Feedback"
                                    : essay.status.replaceAll("_", " ")}
                                </span>
                                <span>{essay.wordCount ?? 0} words</span>
                              </span>
                            </Link>
                          );
                        })
                      ) : (
                        <p className="application-workspace-empty">
                          No drafts yet.
                        </p>
                      )}
                    </section>
                  ),
                },
                {
                  key: "details",
                  label: "Details",
                  forceRender: true,
                  children: (
                    <section
                      className="applicant-panel application-workspace-support"
                      aria-label={applicationCounselor
                        ? "Application notes, school counselor and activity"
                        : "Application notes, mentor and activity"}
                    >
                      <div className="application-workspace-plan-details">
                        <div className="application-workspace-section-heading">
                          <h2>
                            {isSaved ? "Your plan" : "Application details"}
                          </h2>
                          {!isSaved && (
                            <Link
                              to={`/student-hub/applications/${app.id}/edit`}
                              state={returnState}
                            >
                              Edit
                            </Link>
                          )}
                        </div>
                        <dl>
                          <div>
                            <dt>Intake</dt>
                            <dd>
                              {app.intake ||
                                (isSaved ? (
                                  <Link
                                    to={`/student-hub/applications/${app.id}/edit#intake`}
                                    state={returnState}
                                  >
                                    Choose intake
                                  </Link>
                                ) : (
                                  "Not set"
                                ))}
                            </dd>
                          </div>
                          <div>
                            <dt>Personal planning date</dt>
                            <dd>
                              {app.deadline ? (
                                displayDate(app.deadline)
                              ) : isSaved ? (
                                <Link
                                  to={`/student-hub/applications/${app.id}/edit#deadline`}
                                  state={returnState}
                                >
                                  Set planning date
                                </Link>
                              ) : (
                                "Not set"
                              )}
                            </dd>
                          </div>
                          {!["researching", "applying"].includes(
                            app.status,
                          ) && (
                            <div>
                              <dt>Submitted</dt>
                              <dd>
                                {app.submittedAt
                                  ? displayDate(app.submittedAt)
                                  : "Not recorded"}
                              </dd>
                            </div>
                          )}
                        </dl>
                        {!isSaved && (
                          <Link
                            to={`/student-hub/tasks?application=${encodeURIComponent(app.id)}`}
                          >
                            Tasks{nextTask ? ` · ${nextTask.title}` : ""}{" "}
                            <ArrowRight size={15} aria-hidden="true" />
                          </Link>
                        )}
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
                        {app.universityId && (
                          <ApplicationSourceLink app={app} />
                        )}
                      </div>
                      {isSaved ? (
                        <>
                          <section
                            className="application-workspace-saved-notes"
                            aria-label="Application notes"
                          >
                            <div className="application-workspace-section-heading">
                              <h2>Notes</h2>
                              <Link
                                to={`/student-hub/applications/${app.id}/edit#application-shared-notes`}
                                state={returnState}
                              >
                                {app.sharedNotes ||
                                app.notes ||
                                app.whyThisSchool
                                  ? "Edit notes"
                                  : "Add note"}
                              </Link>
                            </div>
                            {app.whyThisSchool && (
                              <>
                                <h3>Why this program?</h3>
                                <p className="application-workspace-note">
                                  {app.whyThisSchool}
                                </p>
                              </>
                            )}
                            {app.sharedNotes && (
                              <>
                                <h3>{applicationCounselor ? "Shared notes" : "Shared with mentors"}</h3>
                                <p className="application-workspace-note">
                                  {app.sharedNotes}
                                </p>
                              </>
                            )}
                            {app.notes && (
                              <>
                                <h3>Private notes</h3>
                                <p className="application-workspace-note">
                                  {app.notes}
                                </p>
                              </>
                            )}
                            {!app.sharedNotes &&
                              !app.notes &&
                              !app.whyThisSchool && (
                                <p className="application-workspace-empty">
                                  Keep your reasons for applying and questions
                                  here.
                                </p>
                              )}
                          </section>
                        </>
                      ) : (
                        <>
                          <details className="application-workspace-details">
                            <summary>Notes</summary>
                            <div className="application-workspace-section-heading">
                              <h3>Shared notes</h3>
                              <Link
                                to={`/student-hub/applications/${app.id}/edit#application-shared-notes`}
                                state={returnState}
                              >
                                Edit
                              </Link>
                            </div>
                            <p className="application-workspace-note">
                              {app.sharedNotes || "No shared notes."}
                            </p>
                            {!!app.notes && (
                              <>
                                <h3>Private notes</h3>
                                <p className="application-workspace-note">
                                  {app.notes}
                                </p>
                              </>
                            )}
                          </details>
                        </>
                      )}
                      {applicationCounselor ? (
                        <SchoolCounselorCard key={app.id} counselor={applicationCounselor} />
                      ) : isSaved ? (
                        <section
                          className="application-workspace-saved-mentor"
                          aria-label="Mentor support"
                        >
                          <h2>Mentor</h2>
                          <ApplicationMentor key={app.id} application={app} />
                        </section>
                      ) : (
                        <details className="application-workspace-details application-workspace-mentor">
                          <summary>Mentor</summary>
                          <ApplicationMentor key={app.id} application={app} />
                        </details>
                      )}
                      <details className="application-workspace-details">
                        <summary>Activity</summary>
                        <ApplicationTimeline
                          createdAt={app.createdAt}
                          activity={app.activity}
                        />
                      </details>
                    </section>
                  ),
                },
              ]}
            />
            {app.status === "applying" && (
              <p className="application-workspace-footnote">
                Submit through the university’s official platform.
              </p>
            )}
            <Modal
              rootClassName="applicant-modal"
              title="Update application status"
              open={params.get("action") === "status"}
              onCancel={() => closeStatus()}
              onOk={saveStatus}
              confirmLoading={saving}
              okText="Save status"
              okButtonProps={{ disabled: !status || status === app.status }}
            >
              <Form layout="vertical">
                <Form.Item label="Status" htmlFor="application-status">
                  <Select
                    id="application-status"
                    aria-label="Status"
                    value={status ?? app.status}
                    onChange={setStatus}
                    options={Object.entries(applicationStatusLabels).map(
                      ([value, label]) => ({ value, label }),
                    )}
                  />
                </Form.Item>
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
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                </Form.Item>
              </Form>
              <p>
                This updates your tracker. It does not submit an application.
              </p>
            </Modal>
          </>
        )}
      </QueryState>
    </ApplicantPage>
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
    <Link to={href}>
      {degree || major || app.programId ? "Program details" : "View university"}
    </Link>
  );
}
