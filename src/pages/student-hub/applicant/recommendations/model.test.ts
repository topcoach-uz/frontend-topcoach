import { describe, expect, it } from "vitest";
import type { ActivitiesProfile } from "src/app/services/student-hub/types";
import { draftProblems, firstProblemStep, isOverdue, submitProblems, timelineIndex, toForm } from "./model";
import { appendItems, profileItems } from "./profileItems";

const complete = () => ({
  ...toForm(),
  orgId: "org", counselorId: "counselor", teacherName: "Teacher", teacherEmail: "teacher@example.com",
  subject: "Physics", grades: "11", dueDate: "2026-12-24",
  answers: { whyTeacher: "a", proudWork: "b", goals: "c" },
});

describe("letter request validation", () => {
  it("lets a draft stay incomplete but rejects a malformed email", () => {
    const draft = { ...toForm(), orgId: "org", counselorId: "counselor" };
    expect(draftProblems(draft)).toEqual({});
    expect(draftProblems({ ...draft, teacherEmail: "nope" })).toEqual({ teacherEmail: "invalidEmail" });
  });

  it("accepts a due date of today and rejects yesterday", () => {
    expect(submitProblems(complete(), "2026-12-24")).toEqual({});
    expect(submitProblems(complete(), "2026-12-25")).toEqual({ dueDate: "pastDate" });
  });

  it("opens the first step that needs work", () => {
    const form = complete();
    form.answers.goals = " ";
    expect(firstProblemStep(submitProblems(form, "2026-12-24"))).toBe("goals");
    form.subject = "";
    expect(firstProblemStep(submitProblems(form, "2026-12-24"))).toBe("academic");
  });
});

describe("letter progress", () => {
  it("places approved requests with the counselor until they are sent", () => {
    expect(timelineIndex("approved")).toBe(1);
    expect(timelineIndex("with_teacher")).toBe(2);
  });

  it("does not mark closed requests overdue", () => {
    expect(isOverdue({ status: "with_teacher", dueDate: "2026-12-23" }, "2026-12-24")).toBe(true);
    expect(isOverdue({ status: "submitted", dueDate: "2026-12-23" }, "2026-12-24")).toBe(false);
  });
});

describe("profile import", () => {
  it("formats saved entries and does not add one twice", () => {
    const profile = {
      extracurricularActivities: [{ name: "Robotics", position: "Captain", description: "Led a team" }],
      awards: [{ title: "Olympiad", year: 2025 }],
    } as unknown as ActivitiesProfile;
    expect(profileItems(profile, "activities")).toEqual(["Robotics, Captain: Led a team"]);
    expect(profileItems(profile, "awards")).toEqual(["Olympiad, 2025"]);
    expect(appendItems("• Olympiad, 2025", ["Olympiad, 2025", "Debate"])).toBe("• Olympiad, 2025\n• Debate");
  });
});
