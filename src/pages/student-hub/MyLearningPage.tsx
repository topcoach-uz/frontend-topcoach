import { Alert, Button, Skeleton } from "antd";
import {
  ArrowRight,
  BookOpen,
  Check,
  FlaskConical,
  Headphones,
  Target,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useTypedSelector } from "src/app/store";
import {
  useGetEnrollmentStatusQuery,
  useGetUserProgressQuery,
} from "src/app/services/courses";
import { useGetResearchProgressSummaryQuery } from "src/app/services/research-prep";
import { useJourneyExperience } from "src/contexts/JourneyExperienceContext";
import { canUseResearchPrepLive } from "src/lib/researchPrepAccess";
import { applicantLinks } from "src/lib/applicantWorkspace";
import { ApplicantPage } from "./applicant/ApplicantPage";
import { useApplicantOverview } from "./applicant/ApplicantOverviewContext";
import "./myLearningPage.scss";

type CourseProgress = {
  completed: number;
  total: number;
  unit: "lessons" | "weeks";
};
type LearningCourse = {
  key: string;
  title: string;
  summary: string;
  Icon: LucideIcon;
  to: string;
  access: boolean | null;
  progress?: CourseProgress;
  pending?: boolean;
  error?: boolean;
  practice?: boolean;
  retry?: () => unknown;
};

export default function MyLearningPage() {
  const { t } = useTranslation();
  const text = (key: string, fallback: string, values = {}) =>
    t("studentHub.learningLibrary." + key, {
      defaultValue: fallback,
      ...values,
    });
  const user = useTypedSelector((state) => state.auth.profile);
  const overview = useApplicantOverview();
  const masters = overview.currentData?.profile?.targetDegree === "master";
  const degreePending = overview.isLoading && !overview.currentData;
  const { isCommunityEnrolled, hasResearchProgramAccess, isEntitlementLoading } = useJourneyExperience();
  const canUseResearch = hasResearchProgramAccess || canUseResearchPrepLive(
    user?.email,
    user?.managementRole,
    isCommunityEnrolled,
  );
  const admissions = useGetEnrollmentStatusQuery("admissions");
  const sat = useGetEnrollmentStatusQuery("sat", {
    skip: masters || degreePending,
  });
  const admissionsProgress = useGetUserProgressQuery("admissions", {
    skip: !admissions.currentData?.canAccessLearning,
  });
  const satProgress = useGetUserProgressQuery("sat", {
    skip: masters || degreePending || !sat.currentData?.canAccessLearning,
  });
  const research = useGetResearchProgressSummaryQuery(undefined, {
    skip: !canUseResearch,
  });
  const lessonProgress = (value?: {
    completedLessons: number;
    totalLessons: number;
  }): CourseProgress | undefined => {
    if (
      !value ||
      !Number.isFinite(value.completedLessons) ||
      !Number.isFinite(value.totalLessons) ||
      value.totalLessons <= 0
    )
      return undefined;
    return {
      completed: Math.min(
        value.totalLessons,
        Math.max(0, value.completedLessons),
      ),
      total: value.totalLessons,
      unit: "lessons",
    };
  };
  const courses: LearningCourse[] = [
    {
      key: "admissions",
      title: t("applicant.admissions"),
      summary: text(
        "admissionsSummary",
        "Build your application, from university choices to essays.",
      ),
      Icon: BookOpen,
      to: admissions.currentData?.canAccessLearning
        ? "/learning?course=admissions"
        : applicantLinks.admissions,
      access: admissions.currentData
        ? admissions.currentData.canAccessLearning
        : null,
      progress: lessonProgress(admissionsProgress.currentData),
      pending: admissionsProgress.isLoading,
      error: admissionsProgress.isError,
      retry: admissionsProgress.refetch,
    },
    {
      key: "research",
      title: t("applicant.researchPrepShort"),
      summary: text(
        "researchSummary",
        "Develop a research project through weekly lessons and assignments.",
      ),
      Icon: FlaskConical,
      to: "/student-hub/research-prep",
      access: canUseResearch,
      progress:
        research.currentData &&
        Number.isFinite(research.currentData.weeksCompleted)
          ? {
              completed: Math.min(
                8,
                Math.max(0, research.currentData.weeksCompleted),
              ),
              total: 8,
              unit: "weeks",
            }
          : undefined,
      pending: canUseResearch && research.isLoading,
      error: research.isError,
      retry: research.refetch,
    },
    ...(!masters && !degreePending
      ? [
          {
            key: "sat",
            title: t("applicant.satTestPrep"),
            summary: text(
              "satSummary",
              "Prepare with SAT lessons and practice.",
            ),
            Icon: Target,
            to: sat.currentData?.canAccessLearning
              ? "/learning?course=sat"
              : applicantLinks.satCourse,
            access: sat.currentData ? sat.currentData.canAccessLearning : null,
            progress: lessonProgress(satProgress.currentData),
            pending: satProgress.isLoading,
            error: satProgress.isError,
            retry: satProgress.refetch,
          },
        ]
      : []),
    {
      key: "ielts",
      title: t("applicant.ieltsTestPrep"),
      summary: text(
        "ieltsSummary",
        "Practice listening, reading, writing, and speaking.",
      ),
      Icon: Headphones,
      to: "/student-hub/ielts-prep",
      access: false,
      practice: true,
    },
  ];
  const enrolled = courses.filter((course) => course.access === true);
  const available = courses.filter((course) => course.access === false);
  const practice = available.find((course) => course.practice);
  const courseIndex = available.filter((course) => !course.practice);
  const loading =
    admissions.isLoading ||
    degreePending ||
    isEntitlementLoading ||
    (!masters && sat.isLoading);
  const accessError = admissions.isError || (!masters && sat.isError);
  const retryAccess = () => {
    void admissions.refetch();
    if (!masters && !degreePending) void sat.refetch();
  };

  const renderCourse = (course: LearningCourse) => {
    const progress = course.progress;
    const percent = progress
      ? Math.round((progress.completed / progress.total) * 100)
      : null;
    const complete = percent === 100;
    const courseState = complete
      ? text("completed", "Completed")
      : percent !== null && percent > 0
        ? text("inProgress", "In progress")
        : text("notStarted", "Not started");
    return (
      <article
        className={"ml-course" + (course.access ? " ml-course--enrolled" : "")}
        key={course.key}
        data-course={course.key}
      >
        <div className="ml-course__top">
          <span className="ml-course__icon">
            <course.Icon size={23} aria-hidden="true" />
          </span>
          {course.access && progress ? (
            <span className="ml-course__state">
              {complete && <Check size={14} aria-hidden="true" />}
              {courseState}
            </span>
          ) : null}
        </div>
        <h3>{course.title}</h3>
        {!course.access && (
          <p className="ml-course__summary">{course.summary}</p>
        )}
        {course.access && (
          <div className="ml-course__progress">
            {course.pending ? (
              <Skeleton active title={false} paragraph={{ rows: 1 }} />
            ) : progress ? (
              <>
                <div className="ml-course__counts">
                  <span>
                    {text(
                      progress.unit === "weeks"
                        ? "weekProgress"
                        : "lessonProgress",
                      "{{completed}} of {{total}} " + progress.unit,
                      progress,
                    )}
                  </span>
                  <strong>{percent}%</strong>
                </div>
                <div
                  className="ml-progress"
                  role="progressbar"
                  aria-label={course.title}
                  aria-valuenow={percent!}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span style={{ width: percent + "%" }} />
                </div>
              </>
            ) : (
              <div className="ml-course__unknown" role="status">
                <span>
                  {text("progressUnavailable", "Progress unavailable")}
                </span>
                {course.error && (
                  <button type="button" onClick={course.retry}>
                    {t("applicant.retry")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        <div className="ml-course__footer">
          <Link
            className={
              "ml-course__link" +
              (course.access ? " ml-course__link--primary" : "")
            }
            to={course.to}
          >
            {course.practice
              ? text("openPractice", "Open practice")
              : course.access
                ? complete
                  ? text("reviewCourse", "Review course")
                  : percent !== null && percent > 0
                    ? text("resume", "Resume learning")
                    : text("openCourse", "Open course")
                : text("viewCourse", "View course")}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </article>
    );
  };

  const renderCourseIndex = (course: LearningCourse) => (
    <article
      className="ml-index__row"
      key={course.key}
      data-course={course.key}
    >
      <div className="ml-index__identity">
        <course.Icon size={22} aria-hidden="true" />
        <div>
          <h3>{course.title}</h3>
          <span>
            {course.key === "admissions"
              ? text("freePreviews", "Free introductory lessons")
              : course.key === "research"
                ? text("eightWeekProgram", "8-week program")
                : text("testPreparation", "Test preparation")}
          </span>
        </div>
      </div>
      <div className="ml-index__outline">
        {course.key === "admissions" ? (
          <ul className="ml-topics">
            <li>{text("portfolio", "Portfolio building")}</li>
            <li>{text("essayWriting", "Essay writing")}</li>
            <li>{text("supplementalEssays", "Supplemental essays")}</li>
          </ul>
        ) : course.key === "research" ? (
          <>
            <div
              className="ml-week-outline"
              role="img"
              aria-label={text("eightWeekOutline", "8-week course outline")}
            >
              {Array.from({ length: 8 }, (_, index) => (
                <span key={index} aria-hidden="true">
                  {index + 1}
                </span>
              ))}
            </div>
            <p className="ml-outline-caption">
              {text("researchRange", "Research foundations → final project")}
            </p>
          </>
        ) : (
          <div className="ml-sat-outline">
            <div>
              <strong>{text("satEnglish", "Reading & writing")}</strong>
              <span>{text("satEnglishTopics", "Reading · Grammar")}</span>
            </div>
            <div>
              <strong>{text("satMath", "Math")}</strong>
              <span>{text("satMathTopics", "Algebra · Data · Geometry")}</span>
            </div>
          </div>
        )}
      </div>
      <Link className="ml-course__link ml-index__action" to={course.to}>
        {course.key === "admissions"
          ? text("watchLessons", "Watch free lessons")
          : course.key === "research"
            ? text("seeWeeks", "See the 8 weeks")
            : text("seeSatOutline", "See what SAT covers")}
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </article>
  );

  return (
    <ApplicantPage
      title={t("applicant.myLearning")}
      className="ml-page"
      actions={
        <Link className="ml-browse" to="/programs">
          {text("allPrograms", "All programs")}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      }
    >
      {accessError && (
        <Alert
          type="warning"
          showIcon
          message={text(
            "accessError",
            "Some course details couldn’t be loaded.",
          )}
          action={<Button onClick={retryAccess}>{t("applicant.retry")}</Button>}
        />
      )}
      {loading && !enrolled.length ? (
        <div
          className="ml-grid"
          aria-busy="true"
          aria-label={t("applicant.loading")}
        >
          <div className="ml-course">
            <Skeleton active />
          </div>
          <div className="ml-course">
            <Skeleton active />
          </div>
        </div>
      ) : (
        <>
          {enrolled.length > 0 && (
            <section aria-labelledby="ml-enrolled">
              <h2 id="ml-enrolled">{text("yourCourses", "Your courses")}</h2>
              <div className="ml-grid">{enrolled.map(renderCourse)}</div>
            </section>
          )}
          {practice && (
            <section aria-labelledby="ml-practice">
              <h2 id="ml-practice">
                {text("readyPractice", "Ready to practice")}
              </h2>
              <article className="ml-practice" data-course="ielts">
                <span className="ml-course__icon">
                  <Headphones size={24} aria-hidden="true" />
                </span>
                <div className="ml-practice__copy">
                  <span className="ml-practice__access">
                    {text("included", "Included in your workspace")}
                  </span>
                  <h3>{practice.title}</h3>
                  <ul className="ml-skills">
                    {[
                      text("listening", "Listening"),
                      text("reading", "Reading"),
                      text("writing", "Writing"),
                      text("speaking", "Speaking"),
                    ].map((skill) => (
                      <li key={skill}>{skill}</li>
                    ))}
                  </ul>
                </div>
                <Link
                  className="ml-course__link ml-course__link--primary"
                  to={practice.to}
                >
                  {text("openPractice", "Open practice")}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </article>
            </section>
          )}
          {courseIndex.length > 0 && (
            <section aria-labelledby="ml-explore">
              <h2 id="ml-explore">
                {text("exploreCourses", "Explore courses")}
              </h2>
              <div className="ml-index">
                {courseIndex.map(renderCourseIndex)}
              </div>
            </section>
          )}
        </>
      )}
    </ApplicantPage>
  );
}
