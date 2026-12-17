// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { type PropsWithChildren } from "react";
import ApplicantDocumentReviewPage from "./ApplicantDocumentReviewPage";

const mock = vi.hoisted(() => ({ school: vi.fn(), review: vi.fn(), mentors: vi.fn(), feedback: vi.fn() }));
vi.mock("src/hooks/useSchoolSupport", () => ({ useSchoolSupportOnly: mock.school }));
vi.mock("src/app/store", () => ({ useTypedSelector: () => "student" }));
vi.mock("src/app/services/schoolDocumentReviewsApi", () => ({ useGetMySchoolDocumentReviewsQuery: mock.feedback }));
vi.mock("src/app/services/student-hub/essayReviewApi", () => ({ useGetEligibleEssayMentorsQuery: mock.mentors }));
vi.mock("src/app/services/student-hub/documentManagementApi", () => ({
  useGetDocumentQuery: () => ({ data: { data: { id: "doc", fileName: "Project.pdf", privateStorage: true } } }),
  useGetDocumentReviewQuery: mock.review,
  useGetDocumentVersionsQuery: () => ({}),
  useDownloadDocumentMutation: () => [],
  useDownloadDocumentVersionMutation: () => [],
  useUploadDocumentVersionMutation: () => [null, {}],
  useUpdateDocumentAccessMutation: () => [null, {}],
  useReviewDocumentWithAiMutation: () => [null, { reset: vi.fn() }],
}));
vi.mock("./ApplicantPage", () => {
  const wrapper = ({ children }: PropsWithChildren) => <>{children}</>;
  return { ApplicantPage: wrapper, QueryState: wrapper, Breadcrumb: wrapper, displayDate: () => "Today" };
});
vi.mock("src/components/student-hub/ui/SegmentThumb", () => ({ useSegmentThumb: () => ({}), SegmentThumb: () => null }));
vi.mock("react-pdf", () => ({}));
vi.mock("src/pages/learning/components/pdfWorker", () => ({}));

function show() {
  render(<MemoryRouter initialEntries={["/documents/doc?feedback=counselor"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <Routes><Route path="/documents/:documentId" element={<ApplicantDocumentReviewPage />} /></Routes>
  </MemoryRouter>);
}
beforeEach(() => {
  mock.school.mockReturnValue(true);
  mock.mentors.mockReturnValue({ data: [] });
  mock.review.mockReturnValue({ data: { data: { currentVersion: 1, status: "private", feedback: [] } } });
  mock.feedback.mockReturnValue({ currentData: [{ id: "a", studentUserId: "student", documentId: "doc", version: 1,
    isCurrent: true, status: "revision_requested", counselorName: "Ava", schoolName: "School", feedback: "Add a caption." }] });
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

it("keeps the original document feedback while displaying short names only for the selected student", () => {
  const review = { id: "a", studentUserId: "student", documentId: "doc", version: 1, isCurrent: true,
    status: "revision_requested", counselorName: "Demo Counselor", schoolName: "TopCoach Demo School", feedback: "Keep this note." };
  mock.feedback.mockReturnValue({ currentData: [review] });
  vi.stubEnv("VITE_SCHOOL_ALIAS_STUDENT_ID", "student");
  show();
  expect(screen.getByText("Counselor · TopCoach School · Today")).toBeTruthy();
  expect(screen.getByText("Keep this note.")).toBeTruthy();
  cleanup();
  vi.stubEnv("VITE_SCHOOL_ALIAS_STUDENT_ID", "other");
  show();
  expect(screen.getByText("Demo Counselor · TopCoach Demo School · Today")).toBeTruthy();
});

it("shows only counselor feedback and the revision action for a school-only student", () => {
  show();
  expect(screen.getByText("Add a caption.")).toBeTruthy();
  expect(screen.getByText("Upload revised file")).toBeTruthy();
  expect(screen.queryAllByText(/mentor/i)).toHaveLength(0);
});
it("has a neutral empty state when a school has not reviewed this file", () => {
  mock.feedback.mockReturnValue({ currentData: [] });
  show();
  expect(screen.getByText("No feedback has been shared yet.")).toBeTruthy();
});
it("preserves an earlier decision and mentor comments after reassignment", () => {
  mock.review.mockReturnValue({ data: { data: { currentVersion: 1, status: "approved", feedback: [{ id: "b", content: "Good example." }] } } });
  show();
  expect(screen.getByText("Mentor review: Approved")).toBeTruthy();
  expect(screen.getByText("Good example.")).toBeTruthy();
  expect(screen.queryByText("Share with mentor")).toBeNull();
});
it("keeps sharing available with a current mentor", () => {
  mock.school.mockReturnValue(false);
  mock.mentors.mockReturnValue({ data: [{ source: "full_support" }] });
  show();
  expect(screen.getByText("Share with mentor")).toBeTruthy();
  expect(screen.getByText("Mentor feedback")).toBeTruthy();
});
it("keeps removal available on a previously shared file", () => {
  mock.review.mockReturnValue({ data: { data: { currentVersion: 1, reviewerAccess: true, status: "pending", feedback: [] } } });
  show();
  expect(screen.getByText("Remove access")).toBeTruthy();
});
