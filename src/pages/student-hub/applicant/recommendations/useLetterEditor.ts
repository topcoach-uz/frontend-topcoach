import { useEffect, useRef, useState } from "react";
import { message } from "antd";
import {
  useCreateLetterMutation,
  useStudentLetterActionMutation,
  useUpdateLetterMutation,
  type Counselor,
  type Letter,
  type LetterInput,
} from "src/app/services/recommendationsApi";
import {
  draftProblems, firstProblemStep, isConflict, isEditable, submitProblems, toForm,
  type Problems, type StepKey,
} from "./model";
import type { CopyKey } from "./copy.en";
import type { Translate } from "./useCopy";

type Conflict = { latest: Letter | null };

export function useLetterEditor({ letter, counselors, reload, onSubmitted, c }: {
  letter: Letter | null;
  counselors: Counselor[];
  reload: () => Promise<Letter[]>;
  onSubmitted: (letter: Letter) => void;
  c: Translate;
}) {
  const [initial] = useState<LetterInput>(() => {
    const form = toForm(letter);
    if (!letter && counselors.length === 1) {
      form.orgId = counselors[0].orgId;
      form.counselorId = counselors[0].counselorId;
    }
    return form;
  });
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(letter);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [step, setStep] = useState<StepKey>("teacher");
  const [checked, setChecked] = useState<"draft" | "submit" | null>(null);
  const [error, setError] = useState<CopyKey | null>(null);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [phase, setPhase] = useState<"save" | "submit" | null>(null);
  const busy = useRef(false);
  const [create] = useCreateLetterMutation();
  const [update] = useUpdateLetterMutation();
  const [act] = useStudentLetterActionMutation();

  const dirty = JSON.stringify(form) !== baseline;
  const problems: Problems = checked === "submit" ? submitProblems(form)
    : checked === "draft" ? draftProblems(form) : {};

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (patch: Partial<LetterInput>) => setForm((current) => ({ ...current, ...patch }));

  /** After a 409, fetch the other version and let the student choose. */
  const resolveConflict = async (id: string) => {
    try {
      const latest = (await reload()).find((row) => row.id === id) ?? null;
      setConflict({ latest });
    } catch {
      setError("conflictRefresh");
    }
  };

  const persist = async (): Promise<Letter> => {
    if (saved && !dirty) return saved;
    const snapshot = JSON.stringify(form);
    const { orgId, counselorId, ...rest } = form;
    const fields = {
      ...rest,
      teacherName: form.teacherName.trim(),
      teacherEmail: form.teacherEmail.trim(),
      subject: form.subject.trim(),
      grades: form.grades.trim(),
    };
    const result = saved
      ? await update({ id: saved.id, version: saved.version, ...fields }).unwrap()
      : await create({ orgId, counselorId, ...fields }).unwrap();
    setSaved(result);
    setBaseline(snapshot);
    return result;
  };

  const run = async (kind: "save" | "submit") => {
    if (busy.current || conflict) return;
    const found = kind === "submit" ? submitProblems(form) : draftProblems(form);
    setChecked(kind === "submit" ? "submit" : "draft");
    const target = firstProblemStep(found);
    if (target) {
      setStep(target);
      setError("fixFields");
      return;
    }
    busy.current = true;
    setPhase(kind);
    setError(null);
    let current = saved;
    let stored = false;
    try {
      current = await persist();
      stored = true;
      if (kind === "save") {
        message.success(c("saved"));
        return;
      }
      const sent = await act({ id: current.id, version: current.version, action: "submit" }).unwrap();
      message.success(c("sent"));
      onSubmitted(sent);
    } catch (cause) {
      if (isConflict(cause) && current) await resolveConflict(current.id);
      else setError(stored ? "sendError" : "saveError");
    } finally {
      busy.current = false;
      setPhase(null);
    }
  };

  const latestEditable = conflict?.latest && isEditable(conflict.latest.status) ? conflict.latest : null;
  const loadLatest = () => {
    if (!latestEditable) return;
    const next = toForm(latestEditable);
    setForm(next);
    setBaseline(JSON.stringify(next));
    setSaved(latestEditable);
    setConflict(null);
    setChecked(null);
  };
  const keepMine = () => {
    if (!latestEditable) return;
    // Take the new version number but compare against its text, so ours still counts as unsaved.
    setBaseline(JSON.stringify(toForm(latestEditable)));
    setSaved(latestEditable);
    setConflict(null);
  };

  return {
    form, change, saved, step, setStep, problems, dirty, phase, error, conflict, latestEditable,
    loadLatest, keepMine, save: () => void run("save"), submit: () => void run("submit"),
  };
}
