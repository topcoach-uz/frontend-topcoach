// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import MyLearningPage from "./MyLearningPage";

const mocks = vi.hoisted(() => ({
  degree: "bachelor",
  community: false,
  researchAccess: false,
  admissionsAccess: false,
  satAccess: false,
  accessError: false,
  progressError: false,
  completed: 6,
  refetch: vi.fn(),
  enrollment: vi.fn(),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => {
      const labels: Record<string, string> = {
        "applicant.myLearning": "My learning",
        "applicant.admissions": "Admissions course",
        "applicant.researchPrepShort": "Research prep",
        "applicant.satTestPrep": "SAT test prep",
        "applicant.ieltsTestPrep": "IELTS prep",
        "applicant.retry": "Retry",
      };
      let value = labels[key] || String(options?.defaultValue || key);
      for (const [name, replacement] of Object.entries(options || {}))
        value = value.replaceAll("{{" + name + "}}", String(replacement));
      return value;
    },
  }),
}));
vi.mock("./applicant/ApplicantPage", () => ({
  ApplicantPage: ({
    title,
    actions,
    children,
  }: {
    title: string;
    actions: ReactNode;
    children: ReactNode;
  }) => (
    <section>
      <h1>{title}</h1>
      {actions}
      {children}
    </section>
  ),
}));
vi.mock("src/app/store", () => ({
  useTypedSelector: () => ({
    id: "student",
    managementRole: "User",
    email: "student@example.test",
  }),
}));
vi.mock("./applicant/ApplicantOverviewContext", () => ({
  useApplicantOverview: () => ({
    currentData: { profile: { targetDegree: mocks.degree } },
    isLoading: false,
  }),
}));
vi.mock("src/contexts/JourneyExperienceContext", () => ({
  useJourneyExperience: () => ({
    isCommunityEnrolled: mocks.community,
    hasResearchProgramAccess: mocks.researchAccess,
    isEntitlementLoading: false,
  }),
}));
vi.mock("src/lib/researchPrepAccess", () => ({
  canUseResearchPrepLive: () => mocks.community,
}));
vi.mock("src/app/services/courses", () => ({
  useGetEnrollmentStatusQuery: (course: string, options?: unknown) => {
    mocks.enrollment(course, options);
    return {
      currentData:
        mocks.accessError && course === "admissions"
          ? undefined
          : {
              canAccessLearning:
                course === "admissions"
                  ? mocks.admissionsAccess
                  : mocks.satAccess,
            },
      isLoading: false,
      isError: mocks.accessError && course === "admissions",
      refetch: mocks.refetch,
    };
  },
  useGetUserProgressQuery: (_course: string, options: { skip: boolean }) => ({
    currentData:
      options.skip || mocks.progressError
        ? undefined
        : { completedLessons: mocks.completed, totalLessons: 20 },
    isLoading: false,
    isError: !options.skip && mocks.progressError,
    refetch: mocks.refetch,
  }),
}));
vi.mock("src/app/services/research-prep", () => ({
  useGetResearchProgressSummaryQuery: () => ({
    currentData: mocks.community ? { weeksCompleted: 2 } : undefined,
    isLoading: false,
    isError: false,
    refetch: mocks.refetch,
  }),
}));

function showPage() {
  return render(
    <MemoryRouter
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <MyLearningPage />
    </MemoryRouter>,
  );
}
function course(title: string) {
  return screen.getByRole("heading", { name: title }).closest("article")!;
}
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(mocks, {
    degree: "bachelor",
    community: false,
    researchAccess: false,
    admissionsAccess: false,
    satAccess: false,
    accessError: false,
    progressError: false,
    completed: 6,
  });
});
afterEach(cleanup);

describe("My Learning course access and actions", () => {
  it("opens Research Prep alone for a student with a research mentor", () => {
    mocks.researchAccess = true;
    showPage();
    const research = within(course("Research prep"));
    expect(research.getByRole("link", { name: "Open course" }).getAttribute("href"))
      .toBe("/student-hub/research-prep");
    expect(screen.getByText("Watch free lessons")).toBeTruthy();
    expect(screen.getByText("See what SAT covers")).toBeTruthy();
  });
  it("offers usable IELTS practice and existing course previews without invented progress", () => {
    showPage();
    expect(
      screen.getByRole("link", { name: "Open practice" }).getAttribute("href"),
    ).toBe("/student-hub/ielts-prep");
    expect(
      screen
        .getByRole("link", { name: "Watch free lessons" })
        .getAttribute("href"),
    ).toBe("/student-hub?section=admissions-program");
    expect(
      screen
        .getByRole("link", { name: "See what SAT covers" })
        .getAttribute("href"),
    ).toBe("/student-hub?section=sat-course");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText("Coming soon")).toBeNull();
  });
  it("moves accessible courses above the catalogue with actual progress and resume links", () => {
    mocks.admissionsAccess = true;
    mocks.community = true;
    showPage();
    const admissions = within(course("Admissions course"));
    expect(
      admissions.getByRole("progressbar").getAttribute("aria-valuenow"),
    ).toBe("30");
    expect(
      admissions
        .getByRole("link", { name: "Resume learning" })
        .getAttribute("href"),
    ).toBe("/learning?course=admissions");
    expect(
      within(course("Research prep"))
        .getByRole("progressbar")
        .getAttribute("aria-valuenow"),
    ).toBe("25");
    expect(
      screen.queryByRole("link", { name: "Watch free lessons" }),
    ).toBeNull();
  });
  it("uses the purchased SAT course entitlement independently of the SAT practice release gate", () => {
    mocks.satAccess = true;
    showPage();
    const sat = within(course("SAT test prep"));
    expect(sat.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "30",
    );
    expect(
      sat.getByRole("link", { name: "Resume learning" }).getAttribute("href"),
    ).toBe("/learning?course=sat");
    expect(screen.queryByText("Coming soon")).toBeNull();
  });
  it("offers review instead of resume for a completed course", () => {
    mocks.admissionsAccess = true;
    mocks.completed = 20;
    showPage();
    const admissions = within(course("Admissions course"));
    expect(
      admissions.getByRole("progressbar").getAttribute("aria-valuenow"),
    ).toBe("100");
    expect(
      admissions
        .getByRole("link", { name: "Review course" })
        .getAttribute("href"),
    ).toBe("/learning?course=admissions");
    expect(
      admissions.queryByRole("link", { name: "Resume learning" }),
    ).toBeNull();
  });
  it("keeps a course accessible when progress fails instead of displaying zero percent", () => {
    mocks.admissionsAccess = true;
    mocks.progressError = true;
    showPage();
    const admissions = within(course("Admissions course"));
    expect(admissions.getByText("Progress unavailable")).toBeTruthy();
    expect(admissions.queryByRole("progressbar")).toBeNull();
    expect(
      admissions
        .getByRole("link", { name: "Open course" })
        .getAttribute("href"),
    ).toBe("/learning?course=admissions");
    fireEvent.click(admissions.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });
  it("does not mistake a failed enrollment lookup for a locked course", () => {
    mocks.accessError = true;
    showPage();
    expect(
      screen.getByText("Some course details couldn’t be loaded."),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { name: "Admissions course" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(2);
  });
  it("omits SAT and skips its enrollment lookup for a master’s goal", () => {
    mocks.degree = "master";
    showPage();
    expect(screen.queryByRole("heading", { name: "SAT test prep" })).toBeNull();
    expect(mocks.enrollment).toHaveBeenCalledWith("sat", { skip: true });
    expect(screen.getByRole("link", { name: "Open practice" })).toBeTruthy();
  });
});
