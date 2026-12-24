// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import AssignmentColumn from "./AssignmentColumn";

vi.mock("src/app/services/research-prep", () => ({
  useSubmitAssignmentMutation: () => [vi.fn(), { isLoading: false }],
}));

it("shows pending feedback instead of a booking offer when review is included", () => {
  const props = {
    weekId: "w1",
    weekNumber: 1,
    assignment: {
      id: "a1", title: "Topic", instructionsMd: "Choose a topic.",
      acceptedFileTypes: ["pdf"], maxFileSizeMb: 5, allowText: true,
    },
    lock: { locked: false, submissionStatus: "submitted" as const },
    submissions: [{
      id: "s1", assignmentId: "a1", weekNumber: 1, weekTitle: "Topic",
      studentId: "student", studentName: "Student", isFullSupport: false,
      attemptNumber: 1, status: "submitted" as const, submittedAt: "2026-12-01T12:00:00Z",
    }],
  };
  const view = render(<AssignmentColumn {...props} hasMentorReview />);
  expect(screen.getByText(/Waiting for feedback/)).toBeTruthy();
  expect(screen.queryByText("Book a mentor review")).toBeNull();
  view.rerender(<AssignmentColumn {...props} hasMentorReview={false} />);
  expect(screen.getByText("Book a mentor review")).toBeTruthy();
  view.unmount();
});
