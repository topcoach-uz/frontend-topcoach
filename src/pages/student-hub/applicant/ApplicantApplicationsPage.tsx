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
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Flag,
  Info,
  Layers,
  ListChecks,
  MoreHorizontal,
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
import { parseApplicantDate } from "./applicantDate";
import {
  AppsCard,
  AppsColumns,
  AppsPage,
  ApplicationStatusPill,
  type AppsTab,
} from "./applications/applicationsKit";
import { DateTile } from "../my-programs/fsParts";
import "./applications/list.scss";

const LIST = "/student-hub/applications";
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
  const navigate = useNavigate();
  const isMasters =
    useApplicantOverview().currentData?.profile?.targetDegree === "master";
  const applications = query.data?.data ?? [];
  const counselorOnly = !!counselor && !applications.some((app) => app.mentorId);
  // ?view=shortlist is the older address of the Saved tab.
  const collection =
    listParams.get("collection") === "saved" ||
    (isMasters && listParams.get("view") === "shortlist")
      ? "saved"
      : "active";
  const search = listParams.get("q") || "";
  const statusFilter = listParams.get("status") || "all";
  const sort = listParams.get("sort") === "name" ? "name" : "deadline";
  const setSearch = (value: string) => updateFilters({ q: value });
  const setStatusFilter = (value: string) => updateFilters({ status: value });
  const setSort = (value: string) => updateFilters({ sort: value });
  const [timelineFilter, setTimelineFilter] = useState("all");
  const filtered = filterApplications(
    applications,
    search,
    collection === "saved" ? "all" : statusFilter,
    sort,
  );
  const active = filtered.filter((app) => app.status !== "researching");
  // By date, work still to do comes before applications already sent.
  if (sort === "deadline")
    active.sort(
      (a, b) =>
        Number(a.status !== "applying") - Number(b.status !== "applying"),
    );
  const saved = filtered.filter((app) => app.status === "researching");
  const showTimeline = listParams.get("tab") === "timeline";
  const showScholarships = listParams.get("tab") === "scholarships";
  // Always loaded: the Scholarships tab shows its count.
  const scholarships = useGetScholarshipApplicationsQuery(
    { page: 1, limit: 100 },
    { pollingInterval: 10000 },
  );
  const assignedTasks = useGetMenteeTasksQuery(undefined, {
    skip: !showTimeline && (showScholarships || collection === "saved"),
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
  const canCompare =
    collection === "saved" &&
    isMasters &&
    applications.filter((app) => app.status === "researching").length > 1;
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
          tasksError={tasks.isError}
          compared={comparedIds.includes(app.id)}
          comparisonDisabled={
            comparedIds.length >= 4 && !comparedIds.includes(app.id)
          }
          onCompare={
            canCompare
              ? (checked) => toggleComparison(app.id, checked)
              : undefined
          }
          onStart={() => void startApplication(app)}
          starting={startingId === app.id}
          archiving={archiveState.isLoading}
          onArchive={() =>
            Modal.confirm({
              title: `Archive ${app.universityName || app.major || "this application"}?`,
              content:
                "Its planning tasks are archived with it. Writing and documents stay saved, and you can restore it from Archived at any time.",
              okText: "Archive",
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
  const backToList = { label: "My applications", to: LIST };
  const savedNoun = isMasters ? "programs" : "universities";
  const findLabel = isMasters ? "Explore programs" : "Find universities";
  const addApplication = () =>
    navigate("/student-hub/applications/new", { state: returnState });

  if (showArchived)
    return (
      <AppsPage
        title="Archived applications"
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
                <h3>No archived applications</h3>
                <p className="satx-muted">
                  Applications you archive appear here, and you can restore them
                  with their planning tasks.
                </p>
              </div>
            </AppsCard>
          ) : (
            <AppsCard className="apl-list-card">
              <ul className="apl-rows">
                {archived.data.data.map((app) => {
                  const archivedAt =
                    app.activity?.slice(-1)[0]?.type === "application_archived"
                      ? app.activity.slice(-1)[0].at
                      : undefined;
                  const name = app.universityName || app.major || "University";
                  const restoring =
                    restoreState.isLoading && restoreState.originalArgs === app.id;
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
                              {name}
                            </strong>
                            <ApplicationStatusPill status={app.status} />
                          </div>
                          <p className="apl-row__meta">
                            {[
                              app.universityName ? app.major : undefined,
                              app.intake,
                              app.deadline &&
                                `Planning date ${displayDate(app.deadline)}`,
                              archivedAt && `Archived ${displayDate(archivedAt)}`,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <div className="apl-row__actions">
                          <button
                            type="button"
                            className="satx-btn satx-btn--outline satx-btn--sm"
                            aria-label={`Restore ${name}`}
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
                            {restoring ? (
                              <LoadingMark size={14} />
                            ) : (
                              <RotateCcw size={14} aria-hidden />
                            )}
                            Restore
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
    const typeLabels: Record<string, string> = {
      Application: "Applications",
      "Personal task": "Your tasks",
      Scholarship: "Scholarships",
      "Mentor work": counselorOnly ? "Assigned work" : "Mentor work",
    };
    const typeCount = (value: string) =>
      milestones.filter((item) => milestoneType(item.id) === value).length;
    const types = Object.keys(typeLabels).filter(
      (value) => typeCount(value) > 0 || value === timelineFilter,
    );
    return (
      <AppsPage
        title="Deadlines"
        subtitle={
          milestones.length
            ? "Application dates here are your own planning dates. Confirm official deadlines on each university’s website."
            : undefined
        }
        back={backToList}
      >
        {types.length > 1 && (
          <Segmented
            label="Filter deadline types"
            value={timelineFilter}
            onChange={setTimelineFilter}
            options={[
              { value: "all", label: "All", count: milestones.length },
              ...types.map((value) => ({
                value,
                label: typeLabels[value],
                count: typeCount(value),
              })),
            ]}
          />
        )}
        {!!timelineErrors.length && (
          <Alert
            type="warning"
            showIcon
            message="Some deadlines could not be loaded"
            description="This list may be missing dates."
            action={
              <Button
                onClick={() =>
                  timelineErrors.forEach((source) => source.refetch())
                }
              >
                Retry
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
                          hot={group !== "Upcoming"}
                        />
                      ))}
                    </ul>
                  </>
                )}
              </section>
            ),
        )}
        {!milestones.length && !timelineLoading && !timelineErrors.length && (
          <AppsCard>
            <div className="apl-empty">
              <h3>No deadlines yet</h3>
              <p className="satx-muted">
                Planning dates, task due dates and scholarship deadlines appear
                here once you set them.
              </p>
              {applications.length ? (
                <Link className="satx-btn satx-btn--outline" to={LIST}>
                  Set a planning date
                </Link>
              ) : (
                <button
                  type="button"
                  className="satx-btn satx-btn--primary"
                  onClick={addApplication}
                >
                  <Plus size={16} aria-hidden /> Add application
                </button>
              )}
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
                  Show all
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
    const savedParams = new URLSearchParams(listParams);
    savedParams.delete("view");
    savedParams.set("collection", "saved");
    const savedPrograms = `${LIST}?${savedParams}`;
    return (
      <AppsPage
        title="Compare programs"
        subtitle="“Verification needed” means we have no verified record for that detail. Check the program’s official page before applying."
        back={{ label: "Saved programs", to: savedPrograms }}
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
                <h3>No programs selected</h3>
                <p className="satx-muted">
                  Select two to four saved programs to compare them.
                </p>
                <Link className="satx-btn satx-btn--primary" to={savedPrograms}>
                  Choose programs
                </Link>
              </div>
            </AppsCard>
          ) : (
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
  // An empty tab shows its own prompt, so the header does not repeat it.
  const headerAction =
    activeTab === "scholarships"
      ? scholarships.data?.data.length !== 0 && (
          <Link
            key="scholarship"
            className="satx-btn satx-btn--primary"
            to="/student-hub/applications/scholarships/new"
            aria-label="Add scholarship"
          >
            <Plus size={16} aria-hidden />
            <span className="apl-add-full">Add scholarship</span>
            <span className="apl-add-short">Add</span>
          </Link>
        )
      : activeTab === "saved"
        ? savedCount > 0 && (
            <Link
              key="find"
              className="satx-btn satx-btn--outline"
              to="/student-hub/universities"
              aria-label={findLabel}
            >
              <Search size={15} aria-hidden />
              <span className="apl-add-full">{findLabel}</span>
              <span className="apl-add-short">Find</span>
            </Link>
          )
        : query.data?.data.length !== 0 && (
            <button
              type="button"
              className="satx-btn satx-btn--primary"
              onClick={addApplication}
              aria-label="Add application"
            >
              <Plus size={16} aria-hidden />
              <span className="apl-add-full">Add application</span>
              <span className="apl-add-short">Add</span>
            </button>
          );
  const headerActions = (
    <>
      {headerAction}
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{
          items: [
            { key: `${LIST}?tab=timeline`, label: "Deadlines" },
            { key: `${LIST}?view=archived`, label: "Archived" },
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
      title="My applications"
      actions={headerActions}
      tabs={tabs}
      activeTab={activeTab}
    >
      {body}
    </AppsPage>
  );
  if (showScholarships) return shell(<ScholarshipManagement />);

  const today = startOfToday();
  const plural = (n: number, one: string, many = `${one}s`) =>
    `${n} ${n === 1 ? one : many}`;

  const statusCounts = (key: string) =>
    filterApplications(applications, search, key, sort).filter(
      (app) => app.status !== "researching",
    ).length;
  const filtering = !!search || (collection === "active" && statusFilter !== "all");
  const resultText = `${visibleApplications.length} ${
    filtering ? "matching" : collection === "saved" ? "saved" : "active"
  } ${
    collection === "saved"
      ? savedNoun
      : visibleApplications.length === 1
        ? "application"
        : "applications"
  }`;

  // Search and sort only help once this tab has something to search.
  const collectionHasItems = applications.some((app) =>
    collection === "saved"
      ? app.status === "researching"
      : app.status !== "researching",
  );
  const showToolbar = collectionHasItems || filtering;

  const statusEmpty: Record<string, string> = {
    preparing: "No applications in preparation",
    submitted: "No submitted applications yet",
    decisions: "No decisions yet",
  };
  const findLink = (kind: "primary" | "outline") => (
    <Link className={`satx-btn satx-btn--${kind}`} to="/student-hub/universities">
      <Search size={15} aria-hidden /> {findLabel}
    </Link>
  );
  const emptyList = (
    <div className="apl-empty">
      {filtering ? (
        <>
          <h3>{(!search && statusEmpty[statusFilter]) || "No matches"}</h3>
          <button
            type="button"
            className="satx-btn satx-btn--outline"
            onClick={() => updateFilters({ q: "", status: "all" })}
          >
            {search ? "Clear filters" : "Show all applications"}
          </button>
        </>
      ) : collection === "saved" ? (
        <>
          <h3>No saved {savedNoun} yet</h3>
          <p className="satx-muted">
            Add {savedNoun} you’re considering to your list, then start an
            application when you’re ready.
          </p>
          {findLink("primary")}
        </>
      ) : savedCount > 0 ? (
        <>
          <h3>No applications yet</h3>
          <p className="satx-muted">
            You can start one from{" "}
            {isMasters
              ? plural(savedCount, "saved program")
              : plural(savedCount, "saved university", "saved universities")}
            .
          </p>
          <Link className="satx-btn satx-btn--outline" to={tabHref("saved")}>
            View saved {savedNoun}
          </Link>
        </>
      ) : (
        <>
          <h3>No applications yet</h3>
          <p className="satx-muted">
            Each application gets its own checklist for deadlines, documents and
            essays. You submit it through the university’s official platform, not
            here.
          </p>
          <div className="apl-empty__actions">
            <button
              type="button"
              className="satx-btn satx-btn--primary"
              onClick={addApplication}
            >
              <Plus size={16} aria-hidden /> Add application
            </button>
            {findLink("outline")}
          </div>
        </>
      )}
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
      meta={
        canCompare ? "Select two to four programs to compare them." : undefined
      }
      action={
        canCompare ? (
          <button
            type="button"
            className="satx-btn satx-btn--outline satx-btn--sm"
            disabled={comparedIds.length < 2}
            onClick={openCompare}
          >
            <Layers size={15} aria-hidden /> Compare ({comparedIds.length}/4)
          </button>
        ) : undefined
      }
    >
      {showToolbar && (
        <div
          className={`apl-toolbar${collection === "active" ? "" : " apl-toolbar--plain"}`}
          role="search"
          aria-label={
            collection === "saved"
              ? `Filter saved ${savedNoun}`
              : "Filter applications"
          }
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
              aria-label={
                collection === "saved"
                  ? `Search saved ${savedNoun}`
                  : "Search applications"
              }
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
                { value: "deadline", label: "Nearest date" },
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
      {visibleApplications.some(
        (app) =>
          app.deadline && ["researching", "applying"].includes(app.status),
      ) && (
        <p className="apl-footnote">
          <Info size={14} aria-hidden /> These are your own planning dates.
          Confirm official deadlines on each university’s website.
        </p>
      )}
      {pagination}
    </AppsCard>
  );

  const isPast = (item: (typeof milestones)[number]) =>
    parseApplicantDate(item.date).getTime() < today.getTime();
  const actionable = milestones.filter((item) => item.actionable !== false);
  const overdueCount = actionable.filter(isPast).length;
  const upcoming = actionable.filter((item) => !isPast(item)).slice(0, 4);
  const comingUp = (
    <AppsCard
      className="apl-side-card"
      title="Coming up"
      action={
        milestones.length > 0 && (
          <Link className="satx-link" to={`${LIST}?tab=timeline`}>
            All deadlines
          </Link>
        )
      }
    >
      {overdueCount > 0 && (
        <Link className="apl-overdue" to={`${LIST}?tab=timeline`}>
          {plural(overdueCount, "overdue date")}
          <ArrowRight size={15} aria-hidden />
        </Link>
      )}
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
          {tasks.isLoading ? "Loading dates…" : "No upcoming dates."}
        </p>
      )}
    </AppsCard>
  );
  const plansCard = (mentorPlans.isError || !!mentorPlans.data?.data.length) && (
    <AppsCard
      className="apl-side-card"
      title={counselorOnly ? "Application plans" : "Mentor application plans"}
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
      <AppsColumns
        main={listCard}
        side={
          collection === "active" && applications.length ? activeSide : undefined
        }
      />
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
  hot = false,
}: {
  milestone: ReturnType<typeof buildApplicationMilestones>[number];
  hot?: boolean;
}) {
  return (
    <li className="fs-row apl-deadline">
      <DateTile iso={isoOf(milestone.date)} hot={hot} />
      <div className="fs-row__main">
        <Link className="fs-row__title" to={milestone.path}>
          {milestone.title}
        </Link>
        <p className="fs-row__meta">
          {displayDate(milestone.date)} · {milestone.detail}
        </p>
      </div>
      <ChevronRight className="apl-row__chev" size={18} aria-hidden />
    </li>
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
      verified?.deadline ? "Official deadline" : "Planning date",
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
          className="satx-btn satx-btn--outline satx-btn--sm"
          onClick={onOpen}
        >
          View details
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
