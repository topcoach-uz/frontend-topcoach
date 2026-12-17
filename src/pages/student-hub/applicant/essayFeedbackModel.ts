import type { StudentEssay } from "src/app/services/student-hub/types";

// A completed one-to-one meeting can make a reviewer available even when
// the student's only current assignment is a school counselor.
export function essayReviewOptions(
  schoolOnly: boolean,
  eligibleMentors: number,
  schoolReviews?: readonly { status: string }[],
) {
  return {
    showMentorSubmission: !schoolOnly || eligibleMentors > 0,
    prioritizeRevision: schoolOnly && !!schoolReviews?.some(review => review.status === "revision_requested"),
  };
}

export function getMentorFeedbackText(
  feedback: StudentEssay["mentorFeedback"],
): string {
  if (typeof feedback === "string") return feedback.trim();
  if (!feedback) return "";

  return [
    feedback.strengths?.join("\n"),
    feedback.areasForImprovement?.join("\n"),
    feedback.suggestions?.join("\n"),
    feedback.approvalNotes,
  ]
    .filter((value): value is string => Boolean(value?.trim()))
    .join("\n\n");
}
