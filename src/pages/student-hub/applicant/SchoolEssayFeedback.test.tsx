// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ConfigProvider, message } from "antd";
import { SchoolEssayFeedback, SchoolEssayTasks } from "./SchoolEssayFeedback";
import { useSchoolReviews } from "./useSchoolReviews";
import type { SchoolEssayReview } from "src/app/services/schoolEssayReviewsApi";

const mocks = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn(), refetch: vi.fn() }));
vi.mock("src/app/store", () => ({ useTypedSelector: () => "student" }));
vi.mock("src/app/services/schoolEssayReviewsApi", () => ({
  essayParagraphs: (content: string) => content.split(/\r?\n+/).map(p => p.trim()).filter(Boolean),
  useGetMySchoolEssayReviewsQuery: mocks.query,
  useGetMySchoolEssaySummariesQuery: mocks.query,
  useReturnSchoolEssayRevisionMutation: () => [mocks.send],
}));

const row: SchoolEssayReview = {
  id: "review", studentUserId: "student", counselorUserId: "counselor", orgId: "org", essayId: "essay",
  schoolName: "Demo School", counselorName: "Ava", snapshotTitle: "Community project",
  snapshotContent: "I built a map.\n\nIt helped.", snapshotVersion: 2, snapshotWordCount: 6,
  snapshotPrompt: "How did you help someone?", feedback: "Who used your map?", paragraphIndex: 1,
  createdAt: "2026-12-01", updatedAt: "2026-12-01", dueDate: "2026-12-21",
  status: "revision_requested", essayStatus: "draft", returnedAt: null, returnedContent: null,
};
const save = vi.fn(async () => true);
const find = vi.fn(() => true);
const content = "I built a map.\n\nMy neighbor uses it to get to the pharmacy.";
function Panel({ draft = content, openEditor }: { draft?: string; openEditor?: () => void }) {
  const reviews = useSchoolReviews("essay");
  return <ConfigProvider theme={{ token: { motion: false } }}>
    <SchoolEssayFeedback reviews={reviews} essayId="essay" selectedReview="review" content={draft}
      onFind={find} saving={false} save={save} openEditor={openEditor} />
  </ConfigProvider>;
}
function setup(rows: SchoolEssayReview[]) {
  mocks.query.mockReturnValue({ currentData: rows, isError: false, refetch: mocks.refetch });
}

beforeEach(() => {
  vi.clearAllMocks();
  setup([row]);
  const style = window.getComputedStyle.bind(window);
  vi.spyOn(window, "getComputedStyle").mockImplementation(el => style(el));
  vi.spyOn(message, "success").mockImplementation(vi.fn());
  mocks.send.mockReturnValue({ unwrap: async () => ({ ...row, status: "returned" }) });
});
afterEach(() => {
  vi.unstubAllEnvs();
  cleanup();
  vi.restoreAllMocks();
});

describe("School counselor feedback in the student workspace", () => {
  it("displays clean revision labels without changing the saved title, due date or review link", () => {
    vi.stubEnv("VITE_SCHOOL_ALIAS_STUDENT_ID", "student");
    const review = { ...row, schoolName: "TopCoach Demo School", counselorName: "Demo Counselor",
      snapshotTitle: "DEMO · The map that left out the stairs", dueDate: "2026-12-22" };
    setup([review]);
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SchoolEssayTasks /></MemoryRouter>);
    const link = screen.getByRole("link");
    expect(link.textContent).not.toMatch(/demo/i);
    expect(screen.getByText("The map that left out the stairs")).toBeTruthy();
    expect(screen.getByText("Counselor · TopCoach School · Due 22 Dec 2026")).toBeTruthy();
    expect(link.getAttribute("href")).toBe("/student-hub/essays/essay?feedback=counselor&reviewId=review");
    expect(review.snapshotTitle).toBe("DEMO · The map that left out the stairs");
  });
  it("shows short names throughout counselor feedback, preserving the original review", () => {
    vi.stubEnv("VITE_SCHOOL_ALIAS_STUDENT_ID", "student");
    const review = { ...row, schoolName: "TopCoach Demo School", counselorName: "Demo Counselor" };
    setup([review]);
    render(<Panel />);
    expect(screen.getByText("Counselor · TopCoach School")).toBeTruthy();
    expect(review.counselorName).toBe("Demo Counselor");
    expect(review.schoolName).toBe("TopCoach Demo School");
  });
  it("shows only this student's active revision tasks with direct review links", () => {
    setup([row, { ...row, id: "old", status: "returned" }, { ...row, studentUserId: "someone", id: "private" }]);
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><SchoolEssayTasks /></MemoryRouter>);
    expect(screen.getByRole("link").getAttribute("href")).toBe("/student-hub/essays/essay?feedback=counselor&reviewId=review");
    expect(screen.getByRole("link").textContent).toContain("Ava · Demo School");
  });
  it("keeps each comment on its reviewed passage, even after edits", () => {
    setup([{ ...row, id: "other", essayId: "different", feedback: "Elsewhere" }, row]);
    render(<Panel />);
    expect(screen.queryByText("Elsewhere")).toBeNull();
    expect(screen.getByText("Paragraph 2")).toBeTruthy();
    fireEvent.click(screen.getByText("Find in draft"));
    expect(find).toHaveBeenCalledWith(1, "It helped.");
  });
  it("blocks unchanged submissions and prompts master's students to open their editor", () => {
    const open = vi.fn();
    const view = render(<Panel draft=" I built a map. It helped.  " />);
    expect((screen.getByText("Return revised draft").closest("button") as HTMLButtonElement).disabled).toBe(true);
    view.rerender(<Panel openEditor={open} />);
    fireEvent.click(screen.getByText("Revise in editor"));
    expect(open).toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("asks for confirmation before saving and sharing the exact draft", async () => {
    render(<Panel />);
    fireEvent.click(screen.getByText("Return revised draft"));
    expect(save).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByText("Return to counselor"));
    await waitFor(() => expect(mocks.send).toHaveBeenCalledWith({ id: row.id, expectedContent: content }));
    expect(save.mock.invocationCallOrder[0]).toBeLessThan(mocks.send.mock.invocationCallOrder[0]);
  });
  it("preserves the draft after a failed save and refreshes stale reviews", async () => {
    save.mockResolvedValueOnce(false);
    mocks.send.mockReturnValueOnce({ unwrap: async () => { throw { status: 409 }; } });
    render(<Panel />);
    fireEvent.click(screen.getByText("Return revised draft"));
    fireEvent.click(await screen.findByText("Return to counselor"));
    await screen.findByText(/haven’t been saved/);
    expect(mocks.send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Return to counselor"));
    await screen.findByText(/saved draft or review has changed/);
    expect(mocks.refetch).toHaveBeenCalled();
  });
  it("keeps returned snapshots visible without a second return action", () => {
    setup([{ ...row, status: "returned", returnedAt: "2026-12-02", returnedContent: content }]);
    render(<Panel />);
    expect(screen.getByText("Revision returned")).toBeTruthy();
    expect(screen.queryByText("Return revised draft")).toBeNull();
    expect(screen.getByText(/My neighbor uses/)).toBeTruthy();
  });
});
