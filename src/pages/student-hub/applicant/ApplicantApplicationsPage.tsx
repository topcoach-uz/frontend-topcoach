import { useState, type CSSProperties, type ReactNode } from "react";
import { useSegmentLens } from "src/hooks/useSegmentLens";
import { updateApplicationListParams } from "./applicationNavigation";
import ApplicationSummaryCard, {
  UniversityMark,
  deadlineCountdown,
} from "./ApplicationSummaryCard";
import { Alert, Button, Dropdown, Input, Modal, Select, message } from "antd";
import { LoaderBlock, LoadingMark } from "src/components/loader";
import {
  AlarmClock,
  ArrowRight,
  Bookmark,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileText,
  Flag,
  GraduationCap,
  Info,
  Layers,
  ListChecks,
  MoreHorizontal,
  PenLine,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  Link,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import {
  useGetArchivedCollegeApplicationsQuery,
  useArchiveCollegeApplicationMutation,
  useRestoreCollegeApplicationMutation,
  useGetCollegeApplicationsQuery,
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
import { useGetStudentEssaysQuery } from "src/app/services/student-hub/essayManagementApi";
import type { CollegeApplication } from "src/app/services/student-hub/types";
import {
  useGetGraduateProgramQuery,
  type GraduateProgramFact,
} from "src/app/services/graduateProgramsApi";
import { getTranslation } from "src/lib/i18n/translationUtils";
import { QueryState, displayDate } from "./ApplicantPage";
import ScholarshipManagement from "./ScholarshipManagement";
import { SchoolCounselorCard, useCounselorOnly } from "./SchoolCounselor";
import { NextStepCard } from "./NextStepCard";
import { useApplicantOverview } from "./ApplicantOverviewContext";
import { requirementRows } from "./requirementChecklistModel";
import { parseApplicantDate } from "./applicantDate";
import {
  AppsCard,
  AppsColumns,
  AppsPage,
  ApplicationStatusPill,
  type AppsTab,
} from "./applications/applicationsKit";
import { DateTile, Pill, Tile } from "../my-programs/fsParts";
import "./applications/list.scss";

const LIST = "/student-hub/applications";
const SENT = ["submitted", "under_review", "accepted", "rejected", "waitlisted", "deferred"];
const startOfToday = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};
const isoOf = (value: string) => parseApplicantDate(value).toISOString();

export default function ApplicantApplicationsPage() {
  const counselor = useCounselorOnly();
  const [listParams, setListParams] = useSearchParams();
  const location = useLocation();
  const currentListPath = `${location.pathname}${location.search}`;
  const returnState = { applicationListReturnTo: currentListPath };
  const updateFilters = (values: Record<string, string>, replace = true) =>
    setListParams((previous) => updateApplicationListParams(previous, values), {
      replace,
    });
  const showArchived = listParams.get("view") === "archived";
  const archived = useGetArchivedCollegeApplicationsQuery(undefined, {
    skip: !showArchived,
  });
  const [archive, archiveState] = useArchiveCollegeApplicationMutation();
  const [restore, restoreState] = useRestoreCollegeApplicationMutation();
  const [updateApplication] = useUpdateCollegeApplicationMutation();
  const [startingId, setStartingId] = useState<string>();
  const page = Math.max(1, Number(listParams.get("page")) || 1);
  const query = useGetCollegeApplicationsQuery(
    { page, limit: 100 },
    {
      pollingInterval: 10000,
      refetchOnMountOrArgChange: true,
      refetchOnFocus: true,
    },
  );
  // Comparison uses a stable query independent of the list URL's page parameter.
  // The current backend returns all applications for the signed-in profile.
  const allApplicationsQuery = useGetCollegeApplicationsQuery(
    { page: 1, limit: 100 },
    { pollingInterval: 10000, refetchOnFocus: true },
  );
  const tasks = useGetApplicationTasksQuery(
    { page: 1, limit: 100 },
    { pollingInterval: 10000 },
  );
  // Same arguments as the next-step card, so it is one cached request.
  const essays = useGetStudentEssaysQuery({ page: 1, limit: 100 });
  const navigate = useNavigate();
  const isMasters =
    useApplicantOverview().currentData?.profile?.targetDegree === "master";
  const shortlistMode = isMasters && listParams.get("view") === "shortlist";
  const applications = query.data?.data ?? [];
  const counselorOnly = !!counselor && !applications.some((app) => app.mentorId);
  const collection =
    listParams.get("collection") === "saved" ? "saved" : "active";
  const search = listParams.get("q") || "";
  const statusFilter = listParams.get("status") || "all";
  const sort = listParams.get("sort") === "name" ? "name" : "deadline";
  const setSearch = (value: string) => updateFilters({ q: value });
  const setStatusFilter = (value: string) => updateFilters({ status: value });
  const setSort = (value: string) => updateFilters({ sort: value });
  const [timelineFilter, setTimelineFilter] = useState("all");
  const filtered = filterApplications(applications, search, statusFilter, sort);
  const active = filtered.filter((app) => app.status !== "researching");
  const saved = (shortlistMode ? applications : filtered).filter(
    (app) => app.status === "researching",
  );
  const showTimeline = listParams.get("tab") === "timeline";
  const showScholarships = listParams.get("tab") === "scholarships";
  // Always loaded: the Scholarships tab shows its count.
  const scholarships = useGetScholarshipApplicationsQuery(
    { page: 1, limit: 100 },
    { pollingInterval: 10000 },
  );
  const assignedTasks = useGetMenteeTasksQuery(undefined, {
    skip: !showTimeline,
    pollingInterval: 10000,
  });
  const mentorPlans = useGetMenteePipelineQuery(undefined, {
    pollingInterval: 10000,
  });
  const comparedIds = (listParams.get("compare") ?? "")
    .split(",")
    .filter(Boolean)
    .slice(0, 4);
  const comparedPrograms = (allApplicationsQuery.data?.data ?? []).filter(
    (app) => comparedIds.includes(app.id),
  );
  const compareMode = listParams.get("view") === "compare";
  const toggleComparison = (id: string, checked: boolean) => {
    const next = new URLSearchParams(listParams);
    const ids = checked
      ? [...new Set([...comparedIds, id])]
      : comparedIds.filter((item) => item !== id);
    if (ids.length) next.set("compare", ids.join(","));
    else next.delete("compare");
    setListParams(next);
  };
  const openCompare = () => {
    const next = new URLSearchParams(listParams);
    next.set("view", "compare");
    setListParams(next);
  };
  const milestones = buildApplicationMilestones(
    applications,
    tasks.data?.data ?? [],
    scholarships.data?.data ?? [],
    assignedTasks.data?.data ?? [],
    mentorPlans.data?.data ?? [],
    counselorOnly,
  );
  const milestoneGroups = groupMilestones(
    milestones.filter(
      (item) =>
        timelineFilter === "all" || milestoneType(item.id) === timelineFilter,
    ),
  );
  const timelineSources = [
    query,
    tasks,
    scholarships,
    assignedTasks,
    mentorPlans,
  ];
  const timelineErrors = timelineSources.filter((source) => source.isError);
  const selectedMilestone = milestones.find(
    (item) => item.id === listParams.get("milestone"),
  );
  const startApplication = async (app: CollegeApplication) => {
    if (startingId) return;
    setStartingId(app.id);
    try {
      await updateApplication({
        id: app.id,
        data: { status: "applying", expectedUpdatedAt: app.updatedAt },
      }).unwrap();
      message.success("Application started. Your saved details are ready.");
      navigate(
        `/student-hub/applications/${encodeURIComponent(app.id)}?tab=checklist`,
        { state: returnState },
      );
    } catch {
      message.error("Could not start this application. Please retry.");
    } finally {
      setStartingId(undefined);
    }
  };
  const row = (app: CollegeApplication) => {
    const nextTask = tasks.data?.data
      .filter(
        (task) =>
          task.collegeApplicationId === app.id &&
          !["completed", "cancelled"].includes(task.status),
      )
      .sort((a, b) =>
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
      )[0];
    return (
      <li key={app.id}>
        <ApplicationSummaryCard
          application={app}
          hasCounselor={!!counselor && !app.mentorId}
          returnTo={currentListPath}
          task={nextTask}
          tasksLoading={tasks.isLoading}
          tasksError={tasks.isError}
          compared={comparedIds.includes(app.id)}
          comparisonDisabled={
            comparedIds.length >= 4 && !comparedIds.includes(app.id)
          }
          onCompare={
            isMasters ? (checked) => toggleComparison(app.id, checked) : undefined
          }
          onStart={() => void startApplication(app)}
          starting={startingId === app.id}
          archiving={archiveState.isLoading}
          onArchive={() =>
            Modal.confirm({
              title: "Archive this application?",
              content:
                "The application and its planning tasks leave active lists. Writing and documents stay saved. You can restore it from Archived applications.",
              okText: "Archive application",
              onOk: async () => {
                try {
                  await archive(app.id).unwrap();
                  message.success("Application archived.");
                } catch {
                  message.error("Could not archive this application.");
                  throw new Error("Archive failed");
                }
              },
            })
          }
        />
      </li>
    );
  };
  const visibleApplications = collection === "saved" ? saved : active;
  const backToList = { label: "Applications", to: LIST };
  const addApplication = () =>
    navigate("/student-hub/applications/new", { state: returnState });

  if (showArchived)
    return (
      <AppsPage
        title="Archived applications"
        subtitle="Restore an application to resume planning. Writing and documents are retained."
        back={backToList}
      >
        <QueryState
          hasData={archived.data !== undefined}
          loading={archived.isLoading}
          error={archived.isError}
          retry={archived.refetch}
        >
          {!archived.data?.data.length ? (
            <AppsCard>
              <div className="apl-empty">
                <Tile icon={ClipboardList} size="lg" tone="muted" />
                <h3>No archived applications</h3>
                <p className="satx-muted">
                  Applications you archive will appear here. You can restore
                  them along with their planning tasks.
                </p>
                <button
                  type="button"
                  className="satx-btn satx-btn--outline"
                  onClick={() => navigate(LIST)}
                >
                  View applications
                </button>
              </div>
            </AppsCard>
          ) : (
            <AppsCard
              className="apl-list-card"
              title="Archived"
              meta={`${archived.data.data.length} ${archived.data.data.length === 1 ? "application" : "applications"}`}
            >
              <ul className="apl-rows">
                {archived.data.data.map((app) => {
                  const archivedAt =
                    app.activity?.slice(-1)[0]?.type === "application_archived"
                      ? app.activity.slice(-1)[0].at
                      : undefined;
                  return (
                    <li key={app.id}>
                      <div className="apl-row apl-row--static">
                        <UniversityMark
                          universityId={app.universityId}
                          name={app.universityName}
                        />
                        <div className="apl-row__main">
                          <div className="apl-row__name">
                            <strong className="apl-row__title">
                              {app.universityName || app.major || "University"}
                            </strong>
                            <ApplicationStatusPill status={app.status} />
                          </div>
                          <p className="apl-row__meta">
                            {[
                              app.universityName ? app.major : undefined,
                              app.intake || "Intake not set",
                              `Planning deadline: ${displayDate(app.deadline)}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {archivedAt && (
                            <p className="apl-row__next">
                              Archived: {displayDate(archivedAt)}
                            </p>
                          )}
                        </div>
                        <div className="apl-row__actions">
                          <button
                            type="button"
                            className="satx-btn satx-btn--outline satx-btn--sm"
                            disabled={restoreState.isLoading}
                            onClick={async () => {
                              try {
                                await restore(app.id).unwrap();
                                message.success(
                                  "Application restored with its planning tasks.",
                                );
                              } catch {
                                message.error(
                                  "Could not restore this application. Please try again.",
                                );
                              }
                            }}
                          >
                            {restoreState.isLoading ? (
                              <LoadingMark size={14} />
                            ) : (
                              <RotateCcw size={14} aria-hidden />
                            )}
                            Restore application
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </AppsCard>
          )}
        </QueryState>
      </AppsPage>
    );
  if (showTimeline) {
    const timelineLoading = timelineSources.some((source) => source.isLoading);
    const typeLabel = (value: string) =>
      counselorOnly && value === "Mentor work" ? "Assigned work" : value;
    return (
      <AppsPage
        title="Deadline timeline"
        subtitle="Application deadlines and planned tasks, ordered by date."
        back={backToList}
      >
        <Segmented
          label="Filter deadline types"
          value={timelineFilter}
          onChange={setTimelineFilter}
          options={[
            "all",
            "Application",
            "Personal task",
            "Scholarship",
            "Mentor work",
          ].map((value) => ({
            value,
            label: value === "all" ? "All types" : typeLabel(value),
            count:
              value === "all"
                ? milestones.length
                : milestones.filter((item) => milestoneType(item.id) === value)
                    .length,
          }))}
        />
        {!!timelineErrors.length && (
          <Alert
            type="warning"
            showIcon
            message="Some deadlines could not be loaded"
            description="Available deadlines are shown below. Retry to load the remaining sources."
            action={
              <Button
                onClick={() =>
                  timelineErrors.forEach((source) => source.refetch())
                }
              >
                Retry missing sources
              </Button>
            }
          />
        )}
        {timelineLoading && <LoaderBlock minHeight={48} size={28} />}
        {Object.entries(milestoneGroups).map(
          ([group, entries]) =>
            entries.length > 0 && (
              <section
                key={group}
                className="satx-card apx-card apl-deadline-group"
                aria-label={group}
              >
                {group === "Past" ? (
                  <details className="apl-past">
                    <summary>
                      Past dates · {entries.length}
                      <ChevronDown size={16} aria-hidden />
                    </summary>
                    <ul className="fs-list">
                      {entries.map((milestone) => (
                        <DeadlineRow
                          key={milestone.id}
                          milestone={milestone}
                          counselorOnly={counselorOnly}
                        />
                      ))}
                    </ul>
                  </details>
                ) : (
                  <>
                    <div className="satx-card-head apx-card__head">
                      <h2>
                        {group}{" "}
                        <span className="apx-count">{entries.length}</span>
                      </h2>
                    </div>
                    <ul className="fs-list">
                      {entries.map((milestone) => (
                        <DeadlineRow
                          key={milestone.id}
                          milestone={milestone}
                          counselorOnly={counselorOnly}
                          hot={group !== "Upcoming"}
                        />
                      ))}
                    </ul>
                  </>
                )}
              </section>
            ),
        )}
        {!milestones.length && !timelineLoading && (
          <AppsCard>
            <div className="apl-empty">
              <Tile icon={CalendarDays} size="lg" />
              <h3>
                {timelineErrors.length
                  ? "No dates available yet"
                  : "No deadlines yet"}
              </h3>
              <p className="satx-muted">
                {timelineErrors.length
                  ? "Retry the unavailable sources to see your saved dates."
                  : "Add an application deadline or a dated task to see it here."}
              </p>
              <button
                type="button"
                className="satx-btn satx-btn--primary"
                onClick={addApplication}
              >
                <Plus size={16} aria-hidden /> Add application
              </button>
            </div>
          </AppsCard>
        )}
        {!!milestones.length &&
          !Object.values(milestoneGroups).some((entries) => entries.length) && (
            <AppsCard>
              <div className="apl-empty">
                <p className="satx-muted">No dates match this filter.</p>
                <button
                  type="button"
                  className="satx-btn satx-btn--outline satx-btn--sm"
                  onClick={() => setTimelineFilter("all")}
                >
                  Show all types
                </button>
              </div>
            </AppsCard>
          )}
        <Modal
          title={selectedMilestone?.title}
          open={!!selectedMilestone}
          footer={null}
          onCancel={() => {
            const next = new URLSearchParams(listParams);
            next.delete("milestone");
            setListParams(next);
          }}
        >
          <p>{selectedMilestone?.detail}</p>
          <p>Deadline: {displayDate(selectedMilestone?.date)}</p>
          {selectedMilestone?.notes && <p>{selectedMilestone.notes}</p>}
        </Modal>
      </AppsPage>
    );
  }
  if (isMasters && compareMode) {
    const backToPrograms = () => {
      const next = new URLSearchParams(listParams);
      next.delete("view");
      setListParams(next);
    };
    return (
      <AppsPage
        title="Compare graduate programs"
        subtitle="Compare the details you have saved. Institution facts are clearly separated from program-specific information."
        crumbs={[
          { label: "Applications", to: LIST },
          { label: "Shortlist", to: `${LIST}?view=shortlist` },
          { label: "Compare" },
        ]}
        actions={
          <button
            type="button"
            className="satx-btn satx-btn--outline"
            onClick={backToPrograms}
          >
            Back to program list
          </button>
        }
      >
        <QueryState
          hasData={allApplicationsQuery.data !== undefined}
          loading={allApplicationsQuery.isLoading}
          error={allApplicationsQuery.isError}
          retry={allApplicationsQuery.refetch}
        >
          {!comparedPrograms.length ? (
            <AppsCard>
              <div className="apl-empty">
                <Tile icon={Layers} size="lg" />
                <h3>No saved programs selected.</h3>
                <p className="satx-muted">
                  Select two or more programs from your saved list to compare
                  them.
                </p>
                <button
                  type="button"
                  className="satx-btn satx-btn--outline"
                  onClick={backToPrograms}
                >
                  View saved programs
                </button>
              </div>
            </AppsCard>
          ) : (
            <>
              <Alert
                type="info"
                showIcon
                message="Comparison uses verified program records and your saved details"
                description="A field marked “Verification needed” is absent from the program record. Use the official source before applying."
              />
              <div
                className="apl-compare-grid"
                style={
                  {
                    "--comparison-count": comparedPrograms.length,
                  } as CSSProperties
                }
              >
                {comparedPrograms.map((app) => (
                  <GraduateComparisonCard
                    key={app.id}
                    app={app}
                    onOpen={() =>
                      navigate(
                        `/student-hub/applications/${encodeURIComponent(app.id)}`,
                        { state: returnState },
                      )
                    }
                    onRemove={() => toggleComparison(app.id, false)}
                  />
                ))}
              </div>
            </>
          )}
        </QueryState>
      </AppsPage>
    );
  }
  if (shortlistMode) {
    return (
      <AppsPage
        title="Your shortlist"
        subtitle="Programs you have saved to consider. Open a workspace when you are ready to plan an application."
        back={backToList}
        actions={
          <button
            type="button"
            className="satx-btn satx-btn--primary"
            disabled={comparedIds.length < 2}
            onClick={openCompare}
          >
            <Layers size={16} aria-hidden /> Compare selected (
            {comparedIds.length}/4)
          </button>
        }
      >
        <QueryState
          hasData={query.data !== undefined}
          loading={query.isLoading}
          error={query.isError}
          retry={query.refetch}
        >
          {saved.length ? (
            <AppsCard
              className="apl-list-card"
              title="Saved programs"
              meta="Select two to four saved programs to compare their details."
            >
              <ul className="apl-rows">{saved.map(row)}</ul>
            </AppsCard>
          ) : (
            <AppsCard>
              <div className="apl-empty">
                <Tile icon={Building2} size="lg" />
                <h3>Your shortlist is empty.</h3>
                <p className="satx-muted">
                  Explore programs and save the ones you want to revisit.
                </p>
                <button
                  type="button"
                  className="satx-btn satx-btn--primary"
                  onClick={() => navigate("/student-hub/universities")}
                >
                  Explore programs <ArrowRight size={16} aria-hidden />
                </button>
              </div>
            </AppsCard>
          )}
        </QueryState>
      </AppsPage>
    );
  }

  // ─── Default view: Applications · Saved · Scholarships ───────────────
  const activeApps = applications.filter((app) => app.status !== "researching");
  const savedCount = applications.length - activeApps.length;
  const tabBase = new URLSearchParams(listParams);
  ["tab", "view", "milestone", "page"].forEach((key) => tabBase.delete(key));
  const tabHref = (value: "active" | "saved") => {
    const next = updateApplicationListParams(tabBase, {
      collection: value,
      status: "all",
    }).toString();
    return next ? `${LIST}?${next}` : LIST;
  };
  const tabs: AppsTab[] = [
    {
      key: "applications",
      label: "Applications",
      to: tabHref("active"),
      icon: ListChecks,
      count: query.data ? activeApps.length : undefined,
    },
    {
      key: "saved",
      label: "Saved",
      to: tabHref("saved"),
      icon: Bookmark,
      count: query.data ? savedCount : undefined,
    },
    {
      key: "scholarships",
      label: "Scholarships",
      to: `${LIST}?tab=scholarships`,
      icon: Flag,
      count: scholarships.data?.data.length,
    },
  ];
  const activeTab = showScholarships
    ? "scholarships"
    : collection === "saved"
      ? "saved"
      : "applications";
  const headerActions = (
    <>
      {(applications.length > 0 || showScholarships) && (
        <Link
          className="satx-btn satx-btn--outline apl-head-secondary"
          to="/student-hub/applications/scholarships/new"
        >
          <Plus size={16} aria-hidden /> Add scholarship
        </Link>
      )}
      <button
        type="button"
        className="satx-btn satx-btn--primary"
        onClick={addApplication}
      >
        <Plus size={16} aria-hidden />
        <span className="apl-add-full">Add application</span>
        <span className="apl-add-short">Add</span>
      </button>
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{
          items: [
            { key: `${LIST}?view=archived`, label: "Archived" },
            { key: `${LIST}?tab=timeline`, label: "Deadlines" },
            { key: `${LIST}?tab=scholarships`, label: "Scholarships" },
          ],
          onClick: ({ key }) => navigate(key),
        }}
      >
        <button
          type="button"
          className="apl-icon-btn apl-icon-btn--glass"
          aria-label="More application tools"
        >
          <MoreHorizontal size={18} aria-hidden />
        </button>
      </Dropdown>
    </>
  );
  const shell = (body: ReactNode) => (
    <AppsPage
      title="Applications"
      subtitle={
        isMasters
          ? "Every program you’re applying to, in one place."
          : "Every university you’re applying to, in one place."
      }
      actions={headerActions}
      tabs={tabs}
      activeTab={activeTab}
    >
      {body}
    </AppsPage>
  );
  if (showScholarships) return shell(<ScholarshipManagement />);

  // Summary strip: only numbers the page already has.
  const today = startOfToday();
  const preparingApps = activeApps.filter((app) => app.status === "applying");
  const nextDeadline = preparingApps
    .map((app) => ({ app, left: deadlineCountdown(app.deadline) }))
    .filter((item) => item.left && item.left.days >= 0)
    .sort((a, b) => a.left!.days - b.left!.days)[0];
  const submittedCount = activeApps.filter((app) => SENT.includes(app.status)).length;
  const reqRows = preparingApps.flatMap((app) => requirementRows(app.requirements));
  const reqDone = reqRows.filter((item) => item.completed).length;
  const openTasks = (tasks.data?.data ?? []).filter(
    (task) => !["completed", "cancelled"].includes(task.status),
  );
  const overdueTasks = openTasks.filter(
    (task) =>
      task.status === "overdue" ||
      (!!task.dueDate &&
        parseApplicantDate(task.dueDate).getTime() < today.getTime()),
  ).length;
  const essaysInProgress = (essays.data?.data ?? []).filter((essay) =>
    ["draft", "review", "revision"].includes(essay.status),
  );
  const essaysInReview = essaysInProgress.filter((e) => e.status === "review").length;
  const deadlinesThisMonth = preparingApps.filter((app) => {
    if (!app.deadline) return false;
    const date = parseApplicantDate(app.deadline);
    return (
      date.getTime() >= today.getTime() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  }).length;
  const plural = (n: number, one: string, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;

  const summary = (
    <section className="satx-card apl-summary" aria-label="Application summary">
      <div className={`apl-stat${nextDeadline ? " apl-stat--hot" : ""}`}>
        <Tile icon={AlarmClock} size="sm" tone={nextDeadline ? "brand" : "muted"} />
        <div>
          <b>{nextDeadline ? "Next deadline" : "No deadlines yet"}</b>
          {nextDeadline ? (
            <>
              <span>
                {nextDeadline.app.universityName || nextDeadline.app.major || "Application"}{" "}
                · {displayDate(nextDeadline.app.deadline)}
              </span>
              <small>{nextDeadline.left!.label}</small>
            </>
          ) : (
            <span>Add a planning date to an application</span>
          )}
        </div>
      </div>
      <div className="apl-stat">
        <Tile icon={GraduationCap} size="sm" />
        <div>
          <b>{plural(activeApps.length, "application")}</b>
          <span>
            {submittedCount} submitted
            {preparingApps.length > 0 && ` · ${preparingApps.length} preparing`}
          </span>
        </div>
      </div>
      {reqRows.length ? (
        <div className="apl-stat">
          <Tile icon={CheckCircle2} size="sm" />
          <div>
            <b>
              {reqDone} of {reqRows.length}
            </b>
            <span>requirements ready</span>
            <small>{Math.round((reqDone / reqRows.length) * 100)}% complete</small>
          </div>
        </div>
      ) : (
        <div className="apl-stat">
          <Tile icon={ListChecks} size="sm" />
          <div>
            <b>{tasks.data ? plural(openTasks.length, "open task") : "Tasks"}</b>
            <span>
              {tasks.isError
                ? "Temporarily unavailable"
                : tasks.data
                  ? "on your plan"
                  : "Loading…"}
            </span>
            {overdueTasks > 0 && <small className="is-late">{overdueTasks} overdue</small>}
          </div>
        </div>
      )}
      {essaysInProgress.length ? (
        <div className="apl-stat">
          <Tile icon={PenLine} size="sm" />
          <div>
            <b>{plural(essaysInProgress.length, "essay")}</b>
            <span>in progress</span>
            {essaysInReview > 0 && <small>{essaysInReview} in review</small>}
          </div>
        </div>
      ) : (
        <div className="apl-stat">
          <Tile icon={CalendarDays} size="sm" />
          <div>
            <b>{plural(deadlinesThisMonth, "deadline")}</b>
            <span>this month</span>
          </div>
        </div>
      )}
    </section>
  );

  const statusCounts = (key: string) =>
    filterApplications(applications, search, key, sort).filter(
      (app) => app.status !== "researching",
    ).length;
  const filtering = !!search || (collection === "active" && statusFilter !== "all");
  const resultText = `${visibleApplications.length} ${
    filtering ? "matching" : collection === "saved" ? "saved" : "active"
  } ${visibleApplications.length === 1 ? "application" : "applications"}`;

  // Search and sort only help once this tab has something to search.
  const collectionHasItems = applications.some((app) =>
    collection === "saved"
      ? app.status === "researching"
      : app.status !== "researching",
  );
  const showToolbar = collectionHasItems || filtering;

  const emptyList = (
    <div className="apl-empty">
      <Tile
        icon={filtering ? Search : collection === "saved" ? Bookmark : ListChecks}
        size="lg"
        tone={filtering ? "muted" : "brand"}
      />
      <h3>
        {filtering
          ? "No matching applications"
          : collection === "saved"
            ? "No saved choices yet"
            : "Ready to start preparing?"}
      </h3>
      <p className="satx-muted">
        {filtering
          ? "Try another university, program or intake, or clear your filters."
          : collection === "saved"
            ? "Explore programs and save the ones you want to consider."
            : "Open a saved choice to plan your application."}
      </p>
      <button
        type="button"
        className={`satx-btn ${filtering ? "satx-btn--outline" : "satx-btn--primary"}`}
        onClick={() => {
          if (filtering) updateFilters({ q: "", status: "all" });
          else if (collection === "active") navigate(tabHref("saved"));
          else navigate("/student-hub/universities");
        }}
      >
        {filtering
          ? "Clear filters"
          : collection === "active"
            ? "View saved choices"
            : "Explore programs"}
        {!filtering && <ArrowRight size={16} aria-hidden />}
      </button>
    </div>
  );

  const pagination = (query.data?.totalPages ?? 1) > 1 && (
    <nav className="apl-pager" aria-label="Pages">
      <button
        type="button"
        className="satx-btn satx-btn--outline satx-btn--sm"
        disabled={page <= 1}
        onClick={() => {
          const next = new URLSearchParams(listParams);
          next.set("page", String(page - 1));
          setListParams(next);
        }}
      >
        Previous
      </button>
      <span className="satx-muted">
        Page {page} of {query.data?.totalPages}
      </span>
      <button
        type="button"
        className="satx-btn satx-btn--outline satx-btn--sm"
        disabled={page >= (query.data?.totalPages ?? 1)}
        onClick={() => {
          const next = new URLSearchParams(listParams);
          next.set("page", String(page + 1));
          setListParams(next);
        }}
      >
        Next
      </button>
    </nav>
  );

  const listCard = (
    <AppsCard
      className="apl-list-card"
      title={
        collection === "saved"
          ? isMasters
            ? "Saved programs"
            : "Saved choices"
          : undefined
      }
      meta={
        collection === "saved"
          ? "Shortlist programs, compare them, then start an application."
          : undefined
      }
      action={
        collection === "saved" && isMasters ? (
          <button
            type="button"
            className="satx-btn satx-btn--outline satx-btn--sm"
            disabled={comparedIds.length < 2}
            onClick={openCompare}
          >
            <Layers size={15} aria-hidden /> Compare selected (
            {comparedIds.length}/4)
          </button>
        ) : undefined
      }
    >
      {showToolbar && (
        <div
          className={`apl-toolbar${collection === "active" ? "" : " apl-toolbar--plain"}`}
          role="search"
          aria-label="Filter applications"
        >
          {collection === "active" && (
            <Segmented
              label="Application status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "All" },
                { value: "preparing", label: "Preparing" },
                { value: "submitted", label: "Submitted" },
                { value: "decisions", label: "Decisions" },
              ].map((option) => ({ ...option, count: statusCounts(option.value) }))}
            />
          )}
          <div className="apl-toolbar__tools">
            <Input
              className="apl-search"
              prefix={<Search size={16} aria-hidden="true" />}
              aria-label="Search applications"
              placeholder="Search"
              allowClear
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Select
              className="apl-select"
              popupMatchSelectWidth={false}
              suffixIcon={<ChevronDown size={15} aria-hidden />}
              aria-label="Sort applications"
              value={sort}
              onChange={setSort}
              options={[
                { value: "deadline", label: "Planning date" },
                { value: "name", label: "University name" },
              ]}
            />
          </div>
        </div>
      )}
      <p className="satx-sr" role="status" aria-live="polite" aria-atomic="true">
        {resultText}
      </p>
      {visibleApplications.length ? (
        <ul className="apl-rows">{visibleApplications.map(row)}</ul>
      ) : (
        emptyList
      )}
      {collection === "active" && visibleApplications.length > 0 && (
        <p className="apl-footnote">
          <Info size={14} aria-hidden /> Deadlines here are your planning dates.
          Confirm official deadlines on each university’s website.
        </p>
      )}
      {pagination}
    </AppsCard>
  );

  const upcoming = milestones
    .filter(
      (item) =>
        item.actionable !== false &&
        parseApplicantDate(item.date).getTime() >= today.getTime(),
    )
    .slice(0, 4);
  const comingUp = (
    <AppsCard
      className="apl-side-card"
      title="Coming up"
      meta="Your next dates across applications and tasks"
      action={
        <Link className="satx-link" to={`${LIST}?tab=timeline`}>
          All
          <ArrowRight size={14} aria-hidden />
        </Link>
      }
    >
      {upcoming.length ? (
        <ul className="fs-list apl-coming">
          {upcoming.map((item) => {
            const left = deadlineCountdown(item.date);
            return (
              <li key={item.id} className="fs-row">
                <DateTile iso={isoOf(item.date)} hot={!!left && left.days <= 7} />
                <div className="fs-row__main">
                  <Link className="fs-row__title" to={item.path}>
                    {item.title}
                  </Link>
                  <p className={`fs-row__meta${left && left.days <= 7 ? " is-late" : ""}`}>
                    {item.detail}
                    {left ? ` · ${left.label}` : ""}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="satx-muted apl-side-empty">
          No upcoming dates. Add a planning date or a dated task to see it here.
        </p>
      )}
    </AppsCard>
  );
  const plansCard = (mentorPlans.isError || !!mentorPlans.data?.data.length) && (
    <AppsCard
      className="apl-side-card"
      title={counselorOnly ? "Application plans" : "Mentor application plans"}
      meta={
        mentorPlans.data?.data.length
          ? plural(mentorPlans.data.data.length, "plan")
          : undefined
      }
    >
      {mentorPlans.isError && (
        <Alert
          type="warning"
          message={
            counselorOnly
              ? "Application plans are temporarily unavailable."
              : "Mentor plans are temporarily unavailable."
          }
          action={
            <Button size="small" onClick={() => void mentorPlans.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      {!!mentorPlans.data?.data.length && (
        <ul className="fs-list">
          {mentorPlans.data.data.map((plan) => (
            <li key={plan.id} className="fs-row">
              <div className="fs-row__main">
                <span className="fs-row__title">{plan.program}</span>
                <p className="fs-row__meta">
                  {plan.stage} · {plan.status}
                </p>
              </div>
              <span className="fs-row__end satx-muted apl-plan-date">
                {displayDate(plan.deadline)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </AppsCard>
  );
  const savedSide = (
    <>
      {isMasters && (
        <AppsCard className="apl-side-card apl-promo">
          <Tile icon={Layers} />
          <h3>Compare side by side</h3>
          <p className="satx-muted">
            Pick two to four saved programs to compare intake, deadlines,
            eligibility, language evidence and funding.
          </p>
          <button
            type="button"
            className="satx-btn satx-btn--primary satx-btn--sm"
            disabled={comparedIds.length < 2}
            onClick={openCompare}
          >
            <Layers size={15} aria-hidden /> Compare {comparedIds.length || ""}{" "}
            {comparedIds.length === 1 ? "program" : "programs"}
          </button>
        </AppsCard>
      )}
      <AppsCard
        className="apl-side-card apl-promo"
        title="Find more programs"
        meta="Search universities and save the ones that fit."
      >
        <Link
          className="satx-btn satx-btn--outline satx-btn--sm"
          to="/student-hub/universities"
        >
          <Search size={15} aria-hidden /> Find universities
        </Link>
      </AppsCard>
    </>
  );
  const activeSide = (
    <>
      {comingUp}
      <NextStepCard variant="card" />
      {counselor && <SchoolCounselorCard counselor={counselor} />}
      {plansCard}
    </>
  );

  return shell(
    <QueryState
      hasData={query.data !== undefined}
      loading={query.isLoading}
      error={query.isError}
      retry={query.refetch}
    >
      {!applications.length && isMasters ? (
        <MasterApplicationsEmpty />
      ) : !applications.length ? (
        <ApplicationsEmpty onAdd={addApplication} />
      ) : (
        <>
          {collection === "active" && summary}
          <AppsColumns
            main={listCard}
            side={collection === "saved" ? savedSide : activeSide}
          />
        </>
      )}
    </QueryState>,
  );
}

/** Segmented chips with a sliding thumb (status and type filters). */
function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; count?: number }[];
  onChange: (value: string) => void;
}) {
  const lens = useSegmentLens<HTMLDivElement>(".is-on", [
    value,
    options.map((option) => `${option.value}:${option.count ?? ""}`).join(),
  ]);
  return (
    <div className="apl-seg__scroller">
      <div ref={lens.ref} className="apl-seg" role="group" aria-label={label}>
        <span className="apl-seg__lens" style={lens.lensStyle} aria-hidden />
        {options.map((option) => {
          const on = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              className={`apl-seg__btn${on ? " is-on" : ""}`}
              aria-pressed={on}
              onClick={() => onChange(option.value)}
            >
              {option.label}
              {option.count != null && <small>{option.count}</small>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DeadlineRow({
  milestone,
  counselorOnly,
  hot = false,
}: {
  counselorOnly: boolean;
  milestone: ReturnType<typeof buildApplicationMilestones>[number];
  hot?: boolean;
}) {
  const kind = milestoneType(milestone.id);
  return (
    <li className="fs-row apl-deadline">
      <DateTile iso={isoOf(milestone.date)} hot={hot} />
      <div className="fs-row__main">
        <span className="fs-row__title">{milestone.title}</span>
        <p className="fs-row__meta">
          {displayDate(milestone.date)} · {milestone.detail}
        </p>
      </div>
      <div className="fs-row__end">
        <span className="apl-deadline__kind">
          <Pill tone={kind === "Application" ? "brand" : kind === "Scholarship" ? "ok" : "info"} dot={false}>
            {counselorOnly && kind === "Mentor work" ? "Assigned work" : kind}
          </Pill>
        </span>
        <Link className="satx-link" to={milestone.path}>
          View details <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
    </li>
  );
}

type EmptyStep = { icon: typeof Search; label: string; title: string; body: string };

function EmptyHero({
  eyebrow,
  title,
  body,
  actions,
  steps,
  notice,
}: {
  eyebrow?: string;
  title: string;
  body: ReactNode;
  actions: ReactNode;
  steps: EmptyStep[];
  notice?: ReactNode;
}) {
  return (
    <section
      className="satx-card apl-hero"
      aria-labelledby="applications-empty-title"
    >
      <span className="apl-hero__icon" aria-hidden>
        <GraduationCap size={22} strokeWidth={1.8} />
      </span>
      {eyebrow && <span className="apl-hero__eyebrow">{eyebrow}</span>}
      <h2 id="applications-empty-title">{title}</h2>
      <p className="apl-hero__body">{body}</p>
      <div className="apl-hero__actions">{actions}</div>
      <ol className="apl-hero__steps" aria-label="How it works">
        {steps.map(({ icon, label, title: stepTitle, body: stepBody }) => (
          <li key={label} className="apl-hero__step">
            <span className="apl-hero__step-meta">
              <Tile icon={icon} size="sm" />
              {label}
            </span>
            <h3>{stepTitle}</h3>
            <p>{stepBody}</p>
          </li>
        ))}
      </ol>
      {notice}
    </section>
  );
}

function ApplicationsEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <EmptyHero
      title="Start your first application"
      body="Add the universities you’re applying to. Each one gets its own checklist with deadlines, documents and essays, so nothing slips."
      actions={
        <>
          <button
            type="button"
            className="satx-btn satx-btn--primary"
            onClick={onAdd}
          >
            <Plus size={16} aria-hidden /> Add application
          </button>
          <Link
            className="satx-btn satx-btn--outline"
            to="/student-hub/universities"
          >
            <Search size={15} aria-hidden /> Find universities
          </Link>
        </>
      }
      steps={[
        {
          icon: Search,
          label: "Step 1",
          title: "Choose universities",
          body: "Search universities and add the ones you want to apply to.",
        },
        {
          icon: ListChecks,
          label: "Step 2",
          title: "Track requirements",
          body: "Each application gets its own checklist: essays, letters, transcripts and tasks.",
        },
        {
          icon: AlarmClock,
          label: "Step 3",
          title: "Stay ahead of deadlines",
          body: "See what’s due next across every application, ordered by date.",
        },
      ]}
    />
  );
}

function MasterApplicationsEmpty() {
  return (
    <EmptyHero
      eyebrow="Your application workspace"
      title="No applications yet"
      body={
        <>
          Choose a university to create your first workspace. Add your program
          and plan what comes next.
        </>
      }
      actions={
        <>
          <Link
            className="satx-btn satx-btn--primary"
            to="/student-hub/applications/new"
          >
            Start an application <ArrowRight size={16} aria-hidden />
          </Link>
          <Link
            className="satx-btn satx-btn--outline"
            to="/student-hub/universities"
          >
            Explore programs <ArrowRight size={16} aria-hidden />
          </Link>
        </>
      }
      steps={[
        {
          icon: Building2,
          label: "01 · Choose",
          title: "Choose your university",
          body: "Start a workspace for the university and program you want to apply to.",
        },
        {
          icon: FileText,
          label: "02 · Prepare",
          title: "Prepare your materials",
          body: "Keep your drafts, documents and application tasks together.",
        },
        {
          icon: ListChecks,
          label: "03 · Track",
          title: "Track your next steps",
          body: "Record deadlines and update your application status as you go.",
        },
      ]}
      notice={
        <aside className="apl-hero__notice">
          <ExternalLink size={17} aria-hidden />
          <span>
            <strong>Prepare here. Submit through the university.</strong>
            <small>
              Creating a workspace does not send an application. Use the
              university’s official platform to submit.
            </small>
          </span>
        </aside>
      }
    />
  );
}

const programFact = (fact: GraduateProgramFact | undefined) =>
  !fact || !Object.keys(fact).length
    ? "Verification needed"
    : Object.entries(fact)
        .map(
          ([key, value]) =>
            `${key.replace(/([A-Z])/g, " $1")}: ${Array.isArray(value) ? value.join(", ") : String(value)}`,
        )
        .join(" · ");

function GraduateComparisonCard({
  app,
  onOpen,
  onRemove,
}: {
  app: CollegeApplication;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const program = useGetGraduateProgramQuery(app.programId ?? "", {
    skip: !app.programId,
  });
  const verified = program.data;
  const universityName = verified?.university.name
    ? getTranslation(verified.university.name)
    : app.universityName;
  const fields = [
    ["Intake", verified?.intake || app.intake || "Verification needed"],
    [
      verified?.deadline ? "Official deadline" : "My planning deadline",
      verified?.deadline
        ? displayDate(verified.deadline)
        : displayDate(app.deadline),
    ],
    ["Eligibility", programFact(verified?.eligibility)],
    ["Language evidence", programFact(verified?.languageEvidence)],
    ["Funding", programFact(verified?.funding)],
    [
      "Platform",
      app.applicationType?.replaceAll("-", " ").replaceAll("_", " ") ||
        "Not set",
    ],
    ["Your fit notes", app.whyThisSchool || "Not added"],
  ];
  return (
    <section
      className="satx-card apx-card apl-compare-card"
      aria-label={app.major || app.universityName || "Program"}
    >
      <div className="apl-compare-card__head">
        <UniversityMark universityId={app.universityId} name={universityName} />
        <div>
          <strong>
            {verified?.programName || app.major || app.universityName || "Program"}
          </strong>
          {universityName && <p className="satx-muted">{universityName}</p>}
        </div>
      </div>
      {program.isError && (
        <Alert
          type="warning"
          message="Verified facts unavailable."
          action={
            <Button size="small" onClick={() => program.refetch()}>
              Retry
            </Button>
          }
        />
      )}
      <dl className="apl-compare-card__fields">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{program.isLoading ? <LoadingMark size={18} /> : value}</dd>
          </div>
        ))}
      </dl>
      <div className="apl-compare-card__actions">
        <button
          type="button"
          className="satx-btn satx-btn--primary satx-btn--sm"
          onClick={onOpen}
        >
          Open workspace
        </button>
        <button
          type="button"
          className="satx-btn satx-btn--outline satx-btn--sm"
          onClick={onRemove}
        >
          Remove
        </button>
      </div>
    </section>
  );
}

// The single-application workspace lives in ./ApplicantApplicationWorkspace.
export { ApplicantApplicationPage } from './ApplicantApplicationWorkspace';
