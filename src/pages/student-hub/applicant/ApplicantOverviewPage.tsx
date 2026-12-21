import { useEffect, useState } from "react";
import { Alert, Button, Input, Skeleton } from "antd";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  FileText,
  GraduationCap,
  ListChecks,
  RefreshCw,
  Search,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ApplicantOverview } from "src/app/services/student-hub/applicantOverviewApi";
import {
  applicantLinks,
  applicationWorkspaceLink,
} from "src/lib/applicantWorkspace";
import { getTranslation } from "src/lib/i18n/translationUtils";
import { useApplicantOverview } from "./ApplicantOverviewContext";
import { useApplicantNextAction } from "./useApplicantNextAction";
import { applicantDegreeOrNull, displayName } from "./applicantOverviewModel";
import { parseApplicantDate } from "./applicantDate";
import { calendarDaysUntil } from "./overviewNextAction";
import { overviewActionCopy } from "./overviewActionCopy";
import { useCounselorOnly, SchoolCounselorCard } from "./SchoolCounselor";
import { mentorName } from "./studentSessionsModel";
import { EmptyState } from "src/components/student-hub/ui/EmptyState";
import { CommunityIntroVideo } from "../components/CommunityIntroVideo";
import { profileSetupLink } from "src/lib/profileSetup";
import "./applicantOverview.scss";

export default function ApplicantOverviewPage() {
  const navigate = useNavigate();
  const [universitySearch, setUniversitySearch] = useState("");
  const overview = useApplicantOverview();
  const data = overview.currentData;
  const next = useApplicantNextAction();
  const counselor = useCounselorOnly();
  const { t, i18n } = useTranslation();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [selectedTab, setSelectedTab] = useState<
    "shortlist" | "applications" | null
  >(null);
  const text = (
    key: string,
    fallback: string,
    values: Record<string, string | number> = {},
  ) =>
    t("applicant.overviewNext." + key, { defaultValue: fallback, ...values });
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    const previous = document.title;
    document.title = t("applicant.pageTitle", "Overview · TopCoach");
    return () => {
      document.title = previous;
    };
  }, [t]);
  useEffect(() => {
    setSelectedTab(null);
  }, [data?.profile?.id]);

  const date = (value?: string | null, withTime = false) => {
    if (!value) return t("applicant.noDate");
    const parsed = parseApplicantDate(value);
    if (!Number.isFinite(parsed.getTime())) return t("applicant.noDate");
    return new Intl.DateTimeFormat(i18n.language, {
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(withTime
        ? {
            hour: "2-digit" as const,
            minute: "2-digit" as const,
            timeZone: "Asia/Tashkent",
            timeZoneName: "short" as const,
          }
        : {}),
    }).format(parsed);
  };
  const sectionError = () => (
    <div className="ov-status" role="status">
      <p>{t("applicant.sectionError")}</p>
      <Button onClick={next.retry} loading={next.fetching}>
        {t("applicant.retry")}
      </Button>
    </div>
  );

  if (!data && (overview.isLoading || !overview.isError))
    return (
      <div
        className="ov ov-loading"
        role="status"
        aria-busy="true"
        aria-label={t("applicant.loading")}
      >
        <Skeleton active title={{ width: "25%" }} paragraph={{ rows: 1 }} />
        <div className="ov-next">
          <Skeleton active paragraph={{ rows: 3 }} />
        </div>
        <div className="ov-layout">
          <div className="ov-panel">
            <Skeleton active paragraph={{ rows: 5 }} />
          </div>
          <div className="ov-panel">
            <Skeleton active paragraph={{ rows: 3 }} />
          </div>
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="ov ov-panel ov-status" role="alert">
        <h1>
          {t(online ? "applicant.loadErrorTitle" : "applicant.offlineTitle")}
        </h1>
        <p>{t(online ? "applicant.loadErrorBody" : "applicant.offlineBody")}</p>
        <Button type="primary" onClick={next.retry} loading={next.fetching}>
          {t("applicant.retry")}
        </Button>
      </div>
    );

  const profile = data.profile;
  const degree = applicantDegreeOrNull(profile?.targetDegree);
  const completion =
    profile && Number.isFinite(profile.completionPercentage)
      ? Math.max(0, Math.min(100, profile.completionPercentage))
      : null;
  const firstName = displayName(profile?.name).split(" ")[0];
  const action = next.action;
  const copy = overviewActionCopy(action, t, next.now);
  const profileContext = ["goal", "profile"].includes(action.kind);
  const showDegreeChoices = profileContext && !degree;
  const activeTab =
    selectedTab ||
    ((next.applicationCount || 0) > 0 ? "applications" : "shortlist");
  const list = next.applications.filter((app) =>
    activeTab === "shortlist"
      ? app.status === "researching"
      : app.status !== "researching",
  );
  const listTotal =
    activeTab === "shortlist" ? next.shortlistTotal : next.applicationCount;
  const hasNoPlans = next.shortlistTotal === 0 && next.applicationCount === 0;
  const nextSession = next.sessions[0];
  const allSessionSourcesReady = next.sessionsReady;
  const changeTab = (tab: "shortlist" | "applications", focus = false) => {
    setSelectedTab(tab);
    if (focus) document.getElementById("ov-tab-" + tab)?.focus();
  };
  const dueLabel = (value?: string | null) => {
    const days = calendarDaysUntil(value, next.now);
    return days !== null && days < 0
      ? t("applicant.overdue")
      : days === 0
        ? text("dueToday", "Due today")
        : date(value);
  };
  const actionClick = () => next.acknowledge(action.acknowledge);
  const contextFacts: Array<[string, string]> = [];
  if (action.date)
    contextFacts.push([
      action.kind === "task" || action.kind === "revision"
        ? text("dueDateLabel", "Due date")
        : action.kind === "application"
          ? text("savedDeadline", "Saved deadline")
          : action.kind === "planning"
            ? text("planningLabel", "Your saved planning date")
            : action.kind === "session"
              ? text("sessionTime", "Session time")
              : text("dateLabel", "Date"),
      date(action.date, action.kind === "session" || action.kind === "program"),
    ]);
  if (action.detail)
    contextFacts.push([text("programLabel", "Program"), action.detail]);
  if (action.mentorName)
    contextFacts.push([text("mentorLabel", "Mentor"), action.mentorName]);
  if (action.durationMinutes)
    contextFacts.push([
      text("durationLabel", "Duration"),
      t("applicant.sessionDuration", { minutes: action.durationMinutes }),
    ]);
  if (action.kind === "application")
    contextFacts.push([
      text("recordedStatus", "Recorded stage"),
      t("applicant.status.applying"),
    ]);
  if (action.kind === "shortlist") {
    contextFacts.push([
      t("applicant.shortlist"),
      String(next.shortlistTotal ?? "—"),
    ]);
    contextFacts.push([
      t("applicant.applications"),
      String(next.applicationCount ?? "—"),
    ]);
  }
  const contextTitle =
    action.kind === "assessment-results"
      ? t("applicant.assessment.complete.summaryTitle")
      : action.kind === "learning"
        ? text("courseProgress", "Your course progress")
        : action.kind === "feedback"
          ? text("mentorFeedback", "Mentor feedback")
          : action.kind === "document"
            ? action.title || t("applicant.documents")
            : action.kind === "shortlist"
              ? text("savedPrograms", "Saved for consideration")
              : action.kind === "application" || action.kind === "planning"
                ? action.title || t("applicant.application")
                : action.kind === "session"
                  ? t("applicant.nextSession")
                  : action.kind === "program"
                    ? text("yourProgram", "Your upcoming program")
                    : action.kind === "revision"
                      ? text("mentorTask", "Mentor task")
                      : action.kind === "task"
                        ? t("applicant.task")
                        : t("applicant.studyProfile");
  const hasContext =
    (profileContext && completion !== null && completion > 0) ||
    contextFacts.length > 0 ||
    !!action.matches?.length ||
    action.kind === "learning" ||
    action.kind === "feedback" ||
    action.kind === "document";
  const showIntroVideo =
    !hasContext &&
    [
      "profile",
      "goal",
      "assessment-new",
      "assessment-draft",
      "explore",
    ].includes(action.kind);
  const progress =
    action.total && action.completed !== undefined
      ? Math.max(0, Math.min(100, (action.completed / action.total) * 100))
      : 0;
  const renderActionLink = (className: string) =>
    action.kind === "unavailable" ? (
      <Button
        className={className}
        onClick={next.retry}
        loading={next.fetching}
      >
        {copy.button}
        <RefreshCw size={16} aria-hidden />
      </Button>
    ) : action.kind === "session" && action.meetingLink ? (
      <a
        className={className}
        href={action.meetingLink}
        target="_blank"
        rel="noopener noreferrer"
      >
        {copy.button}
        <ArrowRight size={17} aria-hidden />
        <span className="applicant-sr-only">
          {t("applicant.opensInNewTab")}
        </span>
      </a>
    ) : (
      <Link
        className={className}
        to={profileContext ? profileSetupLink() : action.to}
        onClick={actionClick}
      >
        {copy.button}
        <ArrowRight size={17} aria-hidden />
      </Link>
    );

  return (
    <div className="ov" data-degree={degree || "unknown"}>
      {!online && (
        <Alert
          type="warning"
          showIcon
          message={t("applicant.offlineTitle")}
          description={t("applicant.offlineBody")}
        />
      )}
      {(overview.isError || next.failed) &&
        action.kind !== "unavailable" &&
        online && (
          <Alert
            type="warning"
            showIcon
            message={text(
              "partialError",
              "Some details are unavailable. Other sections remain accessible.",
            )}
            action={
              <Button onClick={next.retry} loading={next.fetching}>
                {t("applicant.retry")}
              </Button>
            }
          />
        )}
      <header className="ov-heading">
        <div>
          <h1>{t("applicant.overview")}</h1>
          {firstName && (
            <p>{text("greeting", "Hi, {{name}}.", { name: firstName })}</p>
          )}
        </div>
        <div className="ov-heading-actions">
          {!profileContext && completion !== null && (
            <Link className="ov-profile-shortcut" to={applicantLinks.profile}>
              <span>{completion}%</span>
              {t("applicant.studyProfile")}
              <ChevronRight size={15} aria-hidden />
            </Link>
          )}
          <Button
            type="text"
            className="ov-refresh"
            onClick={next.retry}
            loading={next.fetching}
            aria-label={t("applicant.refresh")}
            title={t("applicant.refresh")}
            icon={<RefreshCw size={17} aria-hidden />}
          />
        </div>
      </header>

      {next.counselorInvitation && (
        <Alert
          type="info"
          showIcon
          message={next.counselorInvitation.title}
          description={
            <Link
              className="ov-text-link"
              to={`${applicantLinks.sessions}?meeting=${encodeURIComponent(next.counselorInvitation.id)}`}
            >
              Review your counselor invitation{" "}
              <ArrowRight size={15} aria-hidden />
            </Link>
          }
        />
      )}
      <section
        className={
          "ov-next" +
          (showDegreeChoices ? " ov-next--setup" : "") +
          (action.compact
            ? " ov-next--compact"
            : showIntroVideo
              ? " ov-next--video"
              : !hasContext
                ? " ov-next--single"
                : "")
        }
        aria-labelledby="ov-next-title"
        aria-busy={action.kind === "loading"}
        data-action-kind={action.kind}
      >
        <div className="ov-next-copy">
          <p className="ov-eyebrow">{copy.eyebrow}</p>
          <h2 id="ov-next-title">
            {showDegreeChoices ? t("applicant.chooseGoal") : copy.title}
          </h2>
          {action.kind === "loading" ? (
            <div role="status">
              <Skeleton active title={false} paragraph={{ rows: 2 }} />
            </div>
          ) : (
            <>
              {showDegreeChoices && (
                <div className="ov-degree-choices">
                  {(["bachelor", "master"] as const).map((option) => {
                    return (
                      <Link
                        key={option}
                        className="ov-degree-choice"
                        to={profileSetupLink(option)}
                      >
                        <span
                          className="ov-degree-choice__icon"
                          aria-hidden="true"
                        >
                          {option === "bachelor" ? (
                            <GraduationCap size={23} />
                          ) : (
                            <BookOpen size={23} />
                          )}
                        </span>
                        <span className="ov-degree-choice__copy">
                          <strong>
                            {t(
                              option === "bachelor"
                                ? "studentHub.applications.degreeBachelor"
                                : "studentHub.applications.degreeMaster",
                            )}
                          </strong>
                          <span>
                            {t(
                              option === "bachelor"
                                ? "studentHub.profile.degreeBachelorHint"
                                : "studentHub.profile.degreeMasterHint",
                              option === "bachelor"
                                ? "Undergraduate · your first degree"
                                : "Graduate · after a bachelor’s degree",
                            )}
                          </span>
                        </span>
                        <ArrowRight
                          size={17}
                          className="ov-degree-choice__arrow"
                          aria-hidden
                        />
                      </Link>
                    );
                  })}
                </div>
              )}
              {![
                "profile",
                "goal",
                "explore",
                "shortlist",
                "caught-up",
                "assessment-draft",
                "application",
                "task",
              ].includes(action.kind) && (
                <p className="ov-next-description">{copy.body}</p>
              )}
              <div className="ov-next-actions">
                {showDegreeChoices ? (
                  <Link className="ov-text-link" to={profileSetupLink()}>
                    {text("viewProfile", "View profile")}
                    <ChevronRight size={15} aria-hidden />
                  </Link>
                ) : (
                  renderActionLink(
                    "ov-action" +
                      (action.compact ? " ov-action--secondary" : ""),
                  )
                )}
                {[
                  "assessment-new",
                  "assessment-draft",
                  "assessment-results",
                ].includes(action.kind) && (
                  <Link
                    className="ov-text-link"
                    to={applicantLinks.universities}
                  >
                    {text("explorePrograms", "Explore programs")}
                    <ArrowRight size={15} aria-hidden />
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
        {showIntroVideo && (
          <CommunityIntroVideo className="ov-next-media" preview />
        )}
        {action.kind !== "loading" && hasContext && !action.compact && (
          <aside
            className={
              "ov-next-context" +
              (profileContext ? " ov-next-context--profile" : "")
            }
            aria-label={
              profileContext ? t("applicant.studyProfile") : contextTitle
            }
          >
            {profileContext ? (
              <>
                <div className="ov-context-heading">
                  <h3>{t("applicant.studyProfile")}</h3>
                  <Link className="ov-text-link" to={applicantLinks.profile}>
                    {text("viewProfile", "View profile")}
                    <ChevronRight size={15} aria-hidden />
                  </Link>
                </div>
                {completion !== null ? (
                  <>
                    <div className="ov-completion">
                      {completion}
                      <span>{text("percentComplete", "% complete")}</span>
                    </div>
                    <div
                      className="ov-progress"
                      role="progressbar"
                      aria-label={t("applicant.profileCompletion", {
                        percent: completion,
                      })}
                      aria-valuenow={completion}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span style={{ width: completion + "%" }} />
                    </div>
                    <dl className="ov-facts">
                      <div>
                        <dt>{t("applicant.degree")}</dt>
                        <dd>
                          {degree
                            ? t("applicant." + degree + "Degree")
                            : t("applicant.notSet")}
                        </dd>
                      </div>
                    </dl>
                  </>
                ) : (
                  <p className="ov-context-note">
                    {text(
                      "profileBody",
                      "Add your degree goal and background so your workspace can show relevant next steps.",
                    )}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="ov-context-heading">
                  <h3>{contextTitle}</h3>
                </div>
                {action.matches && action.matches.length > 0 && (
                  <ol className="ov-matches">
                    {action.matches.map((major) => (
                      <li key={major}>{major}</li>
                    ))}
                  </ol>
                )}
                {action.kind === "learning" && (
                  <>
                    <div className="ov-course-value">
                      {text(
                        "lessonProgress",
                        "{{completed}} of {{total}} lessons",
                        {
                          completed: action.completed || 0,
                          total: action.total || 0,
                        },
                      )}
                    </div>
                    <div
                      className="ov-progress"
                      role="progressbar"
                      aria-label={text(
                        "courseProgress",
                        "Your course progress",
                      )}
                      aria-valuenow={Math.round(progress)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span style={{ width: progress + "%" }} />
                    </div>
                  </>
                )}
                {!!contextFacts.length && (
                  <dl className="ov-facts">
                    {contextFacts.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {action.kind === "planning" && (
                  <p className="ov-context-note">
                    {text(
                      "confirmDates",
                      "This is your saved reminder. Confirm university dates separately.",
                    )}
                  </p>
                )}
                {action.kind === "feedback" && (
                  <p className="ov-context-note">{action.title}</p>
                )}
                {action.kind === "document" && (
                  <p className="ov-context-note">
                    {text("changesRequested", "Changes requested")}
                  </p>
                )}
              </>
            )}
          </aside>
        )}
      </section>

      <div className="ov-layout">
        <div className="ov-main">
          <section
            className="ov-panel ov-plans"
            aria-labelledby="ov-plans-title"
          >
            <header className="ov-section-heading">
              <div>
                <h2 id="ov-plans-title">
                  {text("plansTitle", "Your university plans")}
                </h2>
              </div>
            </header>
            {hasNoPlans ? (
              <div className="ov-plan-starter">
                <form
                  className="ov-university-search"
                  role="search"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const query = universitySearch.trim();
                    navigate(
                      applicantLinks.universities +
                        (query
                          ? "?" + new URLSearchParams({ q: query }).toString()
                          : ""),
                    );
                  }}
                >
                  <Input
                    className="tc-search"
                    prefix={
                      <Search
                        size={16}
                        aria-hidden="true"
                        className="tc-search-icon"
                      />
                    }
                    allowClear
                    aria-label={text(
                      "searchUniversities",
                      "Search universities",
                    )}
                    placeholder={text(
                      "searchUniversities",
                      "Search universities",
                    )}
                    value={universitySearch}
                    onChange={(event) =>
                      setUniversitySearch(event.target.value)
                    }
                    type="search"
                  />
                </form>
                <div className="ov-plan-starter__actions">
                  <Link
                    className="ov-text-link"
                    to={applicantLinks.universities}
                  >
                    {text("browseUniversities", "Browse universities")}
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                  <Link
                    className="ov-text-link"
                    to={applicantLinks.newApplication}
                  >
                    {text("addManually", "Add manually")}
                    <ArrowRight size={15} aria-hidden />
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div
                  className="ov-plan-tabs"
                  role="tablist"
                  aria-label={text("plansTitle", "Your university plans")}
                >
                  {(["shortlist", "applications"] as const).map((tab) => (
                    <button
                      key={tab}
                      id={"ov-tab-" + tab}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab}
                      aria-controls="ov-plans-content"
                      tabIndex={activeTab === tab ? 0 : -1}
                      className={activeTab === tab ? "is-active" : ""}
                      onClick={() => changeTab(tab)}
                      onKeyDown={(event) => {
                        if (
                          !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                            event.key,
                          )
                        )
                          return;
                        event.preventDefault();
                        changeTab(
                          event.key === "Home"
                            ? "shortlist"
                            : event.key === "End"
                              ? "applications"
                              : activeTab === "shortlist"
                                ? "applications"
                                : "shortlist",
                          true,
                        );
                      }}
                    >
                      {t("applicant." + tab)}
                      <span>
                        {(tab === "shortlist"
                          ? next.shortlistTotal
                          : next.applicationCount) ?? "—"}
                      </span>
                    </button>
                  ))}
                </div>
                <div
                  id="ov-plans-content"
                  role="tabpanel"
                  aria-labelledby={"ov-tab-" + activeTab}
                  tabIndex={0}
                >
                  {listTotal === null || (listTotal > 0 && !list.length) ? (
                    sectionError()
                  ) : list.length ? (
                    <ul className="ov-program-list">
                      {list.slice(0, 4).map((app) => (
                        <li key={app.id}>
                          <Link
                            className="ov-program-row"
                            to={applicationWorkspaceLink(app.id)}
                          >
                            <span className="ov-school-icon" aria-hidden>
                              <GraduationCap size={23} />
                            </span>
                            <span className="ov-program-info">
                              <strong>
                                {getTranslation(app.universityName) ||
                                  t("applicant.universityNotSet")}
                              </strong>
                              <span>
                                {getTranslation(app.major) ||
                                  t("applicant.fieldNotSet")}
                              </span>
                            </span>
                            <span
                              className="ov-status-pill"
                              data-status={app.status}
                            >
                              {t(
                                "applicant.status." + app.status,
                                t("applicant.statusUnknown"),
                              )}
                            </span>
                            <ChevronRight
                              size={16}
                              className="ov-row-chevron"
                              aria-hidden
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      className="ov-empty"
                      icon={GraduationCap}
                      level={2}
                      title={t(
                        "applicant.empty." +
                          (activeTab === "shortlist" ? "shortlist" : "active") +
                          ".title",
                      )}
                      actions={
                        activeTab === "applications" &&
                        (next.shortlistTotal || 0) > 0 ? (
                          <button
                            className="ov-action ov-action--secondary"
                            onClick={() => changeTab("shortlist", true)}
                          >
                            {text("reviewShortlist", "Review your shortlist")}
                            <ArrowRight size={16} aria-hidden />
                          </button>
                        ) : (
                          <Link
                            className="ov-action ov-action--secondary"
                            to={
                              activeTab === "shortlist"
                                ? applicantLinks.universities
                                : applicantLinks.newApplication
                            }
                          >
                            {activeTab === "shortlist"
                              ? text("explorePrograms", "Explore programs")
                              : t("applicant.addApplication")}
                            <ArrowRight size={16} aria-hidden />
                          </Link>
                        )
                      }
                    />
                  )}
                  {(listTotal || 0) > Math.min(list.length, 4) && (
                    <Link
                      className="ov-text-link ov-view-all"
                      to={applicantLinks.applications}
                    >
                      {text("viewCount", "View all {{count}}", {
                        count: listTotal!,
                      })}
                      <ChevronRight size={15} aria-hidden />
                    </Link>
                  )}
                  {activeTab === "applications" && (listTotal || 0) > 0 && (
                    <p className="ov-plan-note">
                      {text(
                        "recordedNote",
                        "Statuses reflect your saved records, not confirmation from a university.",
                      )}
                    </p>
                  )}
                </div>
              </>
            )}
          </section>

          {next.tasks.length > 0 && (
            <section
              className="ov-panel ov-task-list"
              aria-labelledby="ov-task-title"
            >
              <header className="ov-context-heading">
                <h2 id="ov-task-title">{t("applicant.upcomingTasks")}</h2>
                <Link className="ov-text-link" to={applicantLinks.tasks}>
                  {t("applicant.viewAll")}
                  <ChevronRight size={15} aria-hidden />
                </Link>
              </header>
              <ul>
                {next.tasks.slice(0, 3).map((task) => (
                  <li key={task.id}>
                    <Link to={task.to}>
                      <span>
                        <strong>{task.title}</strong>
                        <small>
                          {task.source === "mentor"
                            ? text("mentorTask", "Mentor task")
                            : t("applicant.task")}
                        </small>
                      </span>
                      <span
                        className={
                          calendarDaysUntil(task.dueDate, next.now) !== null &&
                          calendarDaysUntil(task.dueDate, next.now)! < 0
                            ? "is-overdue"
                            : ""
                        }
                      >
                        {dueLabel(task.dueDate)}
                      </span>
                      <ChevronRight size={15} aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav
            className="ov-essentials"
            aria-label={text("essentials", "Your workspace essentials")}
          >
            <Link className="ov-panel ov-essential" to={applicantLinks.tasks}>
              <span className="ov-icon-tile">
                <ListChecks size={20} aria-hidden />
              </span>
              <span>
                <strong>
                  {t("applicant.tasks")}
                  <span>{next.taskCount ?? "—"}</span>
                </strong>
              </span>
              <ChevronRight size={16} className="ov-row-chevron" aria-hidden />
            </Link>
            <Link
              className="ov-panel ov-essential"
              to={applicantLinks.documents}
            >
              <span className="ov-icon-tile">
                <FileText size={20} aria-hidden />
              </span>
              <span>
                <strong>
                  {t("applicant.documents")}
                  <span>{next.documentCount ?? "—"}</span>
                </strong>
              </span>
              <ChevronRight size={16} className="ov-row-chevron" aria-hidden />
            </Link>
          </nav>
          {next.report && action.kind !== "assessment-results" && (
            <Link
              className="ov-text-link ov-report-link"
              to={applicantLinks.majorMatch + "?step=results"}
              onClick={() => next.acknowledge("report:" + next.report!.id)}
            >
              {t("applicant.assessment.complete.reportAction")}
              <ArrowRight size={15} aria-hidden />
            </Link>
          )}
        </div>

        <aside className="ov-side" aria-label={t("applicant.yourSessions")}>
          {counselor && <SchoolCounselorCard counselor={counselor} />}
          <section className="ov-panel ov-sessions">
            <header className="ov-context-heading">
              <h2>{t("applicant.yourSessions")}</h2>
              <Link className="ov-text-link" to={applicantLinks.sessions}>
                {text("allSessions", "All sessions")}
                <ArrowRight size={15} aria-hidden />
              </Link>
            </header>
            {nextSession ? (
              <div className="ov-session-info">
                <span className="ov-icon-tile">
                  <CalendarDays size={24} aria-hidden />
                </span>
                <h3>{date(nextSession.date, true)}</h3>
                <p>
                  {nextSession.mentorName || t("applicant.mentor")}
                  {" · "}
                  {t("applicant.sessionDuration", {
                    minutes: nextSession.durationMinutes,
                  })}
                </p>
                <Link
                  className="ov-action ov-action--secondary"
                  to={nextSession.to}
                >
                  {text("viewSession", "View session")}
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </div>
            ) : next.counselorInvitation ? (
              <Link
                className="ov-text-link"
                to={`${applicantLinks.sessions}?meeting=${encodeURIComponent(next.counselorInvitation.id)}`}
              >
                Choose a time for your counselor session{" "}
                <ArrowRight size={15} aria-hidden />
              </Link>
            ) : allSessionSourcesReady ? (
              <EmptyState
                className="ov-session-empty"
                icon={CalendarDays}
                title={t("applicant.noSessions")}
                actions={
                  <Link
                    className="ov-action ov-action--secondary"
                    to={counselor ? applicantLinks.sessions : "/mentors"}
                  >
                    {counselor
                      ? "View school sessions"
                      : t("applicant.findMentor")}
                    <ArrowRight size={16} aria-hidden />
                  </Link>
                }
              />
            ) : next.sessionsLoading ? (
              <Skeleton active title={false} paragraph={{ rows: 3 }} />
            ) : (
              sectionError()
            )}
            {next.unratedSession && (
              <p className="ov-note">
                How was your session with {mentorName(next.unratedSession)}?{" "}
                <Link className="ov-text-link" to={applicantLinks.sessions}>
                  Rate it
                </Link>
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

export type { ApplicantOverview };
