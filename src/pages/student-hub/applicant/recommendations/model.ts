import type { Answers, Feedback, Letter, LetterInput, Status } from "src/app/services/recommendationsApi";

export type AnswerKey = keyof Answers;
export type StepKey = "teacher" | "academic" | "achievements" | "goals";
export type RequiredField =
  | "counselor" | "teacherName" | "teacherEmail" | "subject" | "grades" | "dueDate"
  | "whyTeacher" | "proudWork" | "goals";
export type Problem = "required" | "invalidEmail" | "pastDate";
export type Problems = Partial<Record<RequiredField, Problem>>;

export const STEPS: StepKey[] = ["teacher", "academic", "achievements", "goals"];
export const STEP_ANSWERS: Record<StepKey, AnswerKey[]> = {
  teacher: [],
  academic: ["whyTeacher", "proudWork", "challenge", "contribution"],
  achievements: ["activities", "awards"],
  goals: ["goals", "traits", "context", "emphasis"],
};
export const ANSWER_KEYS: AnswerKey[] = STEPS.flatMap((step) => STEP_ANSWERS[step]);
const FIELD_STEP: Record<RequiredField, StepKey> = {
  counselor: "teacher", teacherName: "teacher", teacherEmail: "teacher", dueDate: "teacher",
  subject: "academic", grades: "academic", whyTeacher: "academic", proudWork: "academic",
  goals: "goals",
};

export function localToday(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function toForm(letter?: Letter | null): LetterInput {
  const answers: Answers = {};
  ANSWER_KEYS.forEach((key) => { answers[key] = letter?.answers?.[key] ?? ""; });
  return {
    orgId: letter?.orgId ?? "",
    counselorId: letter?.counselorId ?? "",
    teacherName: letter?.teacherName ?? "",
    teacherEmail: letter?.teacherEmail ?? "",
    subject: letter?.subject ?? "",
    grades: letter?.grades ?? "",
    dueDate: letter?.dueDate ?? "",
    note: letter?.note ?? "",
    answers,
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A draft only needs a counselor, and an email that is either empty or valid. */
export function draftProblems(form: LetterInput): Problems {
  const problems: Problems = {};
  if (!form.orgId || !form.counselorId) problems.counselor = "required";
  const email = form.teacherEmail.trim();
  if (email && !EMAIL.test(email)) problems.teacherEmail = "invalidEmail";
  return problems;
}

export function submitProblems(form: LetterInput, today = localToday()): Problems {
  const problems = draftProblems(form);
  (["teacherName", "teacherEmail", "subject", "grades"] as const).forEach((key) => {
    if (!form[key].trim()) problems[key] = "required";
  });
  if (!form.dueDate) problems.dueDate = "required";
  else if (form.dueDate < today) problems.dueDate = "pastDate";
  (["whyTeacher", "proudWork", "goals"] as const).forEach((key) => {
    if (!form.answers[key]?.trim()) problems[key] = "required";
  });
  return problems;
}

export function firstProblemStep(problems: Problems): StepKey | undefined {
  return STEPS.find((step) =>
    (Object.keys(problems) as RequiredField[]).some((field) => FIELD_STEP[field] === step));
}

export function stepHasProblem(step: StepKey, problems: Problems) {
  return (Object.keys(problems) as RequiredField[]).some((field) => FIELD_STEP[field] === step);
}

export const isEditable = (status: Status) => status === "draft" || status === "revision";
export const isCancellable = (status: Status) =>
  ["draft", "in_review", "revision", "approved"].includes(status);
export const isOverdue = (letter: Pick<Letter, "status" | "dueDate">, today = localToday()) =>
  Boolean(letter.dueDate) && letter.dueDate < today && !["submitted", "cancelled"].includes(letter.status);

/** 0 brag sheet, 1 counselor, 2 teacher, 3 submitted. */
export function timelineIndex(status: Status) {
  if (status === "submitted") return 3;
  if (status === "with_teacher") return 2;
  return status === "in_review" || status === "approved" ? 1 : 0;
}

/** Work waiting on the student comes first, closed requests last. */
export function sortLetters(letters: Letter[]) {
  const rank = (status: Status) =>
    status === "revision" ? 0 : status === "submitted" ? 2 : status === "cancelled" ? 3 : 1;
  return [...letters].sort((a, b) =>
    rank(a.status) - rank(b.status)
    || (a.dueDate || "9999").localeCompare(b.dueDate || "9999")
    || b.updatedAt.localeCompare(a.updatedAt));
}

export const feedbackFor = (feedback: Feedback[] | undefined, field: AnswerKey) =>
  (feedback ?? []).filter((item) => item.field === field);
export const generalFeedback = (feedback: Feedback[] | undefined) =>
  (feedback ?? []).filter((item) => !ANSWER_KEYS.includes(item.field as AnswerKey));

export const isConflict = (error: unknown) =>
  (error as { status?: unknown } | undefined)?.status === 409;
