import { describe, expect, it } from "vitest";
import { essayReviewOptions, getMentorFeedbackText } from "./essayFeedbackModel";

describe("essay review options", () => {
  const revision = [{ status: "revision_requested" }];

  it("prioritizes a real counselor revision and hides unavailable mentor actions", () => {
    expect(essayReviewOptions(true, 0, revision)).toEqual({ showMentorSubmission: false, prioritizeRevision: true });
    expect(essayReviewOptions(true, 0, [])).toEqual({ showMentorSubmission: false, prioritizeRevision: false });
  });

  it("preserves eligible one-to-one reviews and ordinary mentor availability guidance", () => {
    expect(essayReviewOptions(true, 1, revision).showMentorSubmission).toBe(true);
    expect(essayReviewOptions(false, 0, revision)).toEqual({ showMentorSubmission: true, prioritizeRevision: false });
  });
});

describe("getMentorFeedbackText", () => {
  it("does not treat the API's default empty object as feedback", () => {
    expect(getMentorFeedbackText({})).toBe("");
  });

  it("does not treat whitespace-only feedback as available", () => {
    expect(getMentorFeedbackText("   ")).toBe("");
    expect(getMentorFeedbackText({ suggestions: ["  "] })).toBe("");
  });

  it("returns substantive mentor comments", () => {
    expect(
      getMentorFeedbackText({
        strengths: ["Clear opening"],
        suggestions: ["Add one concrete example"],
      }),
    ).toBe("Clear opening\n\nAdd one concrete example");
  });
});
