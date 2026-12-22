import { useId, useState } from "react";
import { Button, Input, Modal, Select, Switch, message } from "antd";
import { ChevronDown, Minus, Plus, X } from "lucide-react";
import {
  addCustomRequirement,
  requirementRows,
  setRequirementCount,
  type Requirements,
} from "./requirementChecklistModel";
import "./applications/requirements.scss";

const MAX_CUSTOM = 100;
const COUNTS = [
  ["essays", "Essays"],
  ["supplements", "Supplemental essays"],
  ["recommendations", "Recommendation letters"],
] as const;
const TYPES = [
  { value: "other", label: "Other" },
  { value: "test_score", label: "Test score" },
  { value: "transcript", label: "Document" },
  { value: "essay", label: "Essay" },
  { value: "recommendation", label: "Recommendation" },
  { value: "interview", label: "Interview" },
  { value: "portfolio", label: "Portfolio" },
  { value: "financial_aid", label: "Financial aid" },
];

/**
 * Chooses what is on the checklist. Ticking items off happens on the checklist itself.
 * Give it a new `key` each time it opens, so it starts from the saved checklist.
 */
export function RequirementsEditor({
  open,
  requirements,
  updatedAt,
  onSave,
  onClose,
}: {
  open: boolean;
  requirements: Requirements;
  updatedAt?: string;
  onSave: (requirements: Requirements, expectedUpdatedAt?: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<Requirements>(() => structuredClone(requirements));
  const [baseline, setBaseline] = useState({ requirements, updatedAt });
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("other");
  const [saving, setSaving] = useState(false);

  const custom: { id: string; title: string }[] = draft.custom?.items || [];
  const testScores: string[] = draft.testScores?.required || [];
  const full = custom.length >= MAX_CUSTOM;
  const blankItem = custom.some((item) => !item.title.trim());
  const isNew = !requirementRows(baseline.requirements).length;
  const changedElsewhere = updatedAt !== baseline.updatedAt;
  const dirty =
    !!title.trim() || JSON.stringify(draft) !== JSON.stringify(baseline.requirements);

  const setCustom = (items: unknown[]) =>
    setDraft({ ...draft, custom: { ...draft.custom, items } });
  const add = () => {
    if (!title.trim() || full) return;
    setDraft(addCustomRequirement(draft, title, kind));
    setTitle("");
  };
  const toggleSection = (key: "transcripts" | "interviews", on: boolean) => {
    const next = { ...draft };
    if (!on) delete next[key];
    else
      next[key] =
        key === "transcripts"
          ? { status: "pending", verified: false }
          : { required: true };
    setDraft(next);
  };
  const removeTestScore = (name: string) => {
    const keep = (names: string[] = []) => names.filter((item) => item !== name);
    setDraft({
      ...draft,
      testScores: {
        ...draft.testScores,
        required: keep(draft.testScores.required),
        submitted: keep(draft.testScores.submitted),
      },
    });
  };
  const close = () => {
    if (saving) return;
    if (!dirty || window.confirm("Discard your unsaved checklist changes?")) onClose();
  };
  const save = async () => {
    setSaving(true);
    try {
      // Text still in the add field counts: nobody types a requirement to lose it.
      await onSave(
        title.trim() && !full ? addCustomRequirement(draft, title, kind) : draft,
        baseline.updatedAt,
      );
      message.success("Checklist saved.");
      setSaving(false);
      onClose();
    } catch (error: any) {
      message.error(
        error?.data?.message ||
          "Could not save the checklist. Your changes are still here.",
      );
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      rootClassName="applicant-modal req-editor-modal"
      title={isNew ? "Add requirements" : "Edit checklist"}
      width={560}
      onCancel={close}
      onOk={() => void save()}
      okText="Save checklist"
      okButtonProps={{ disabled: !dirty || blankItem || (full && !!title.trim()) }}
      cancelButtonProps={{ disabled: saving }}
      confirmLoading={saving}
      closable={!saving}
      maskClosable={!saving}
    >
      <div className="req-editor">
        <p className="req-editor__intro">
          Copy these from the university’s official admissions page.
        </p>
        {changedElsewhere && (
          <div className="req-editor__notice" role="status">
            <span>This checklist was changed somewhere else.</span>
            <Button
              disabled={saving}
              onClick={() => {
                setDraft(structuredClone(requirements));
                setBaseline({ requirements, updatedAt });
              }}
            >
              Load latest version
            </Button>
          </div>
        )}
        <ul className="req-editor__rows">
          {COUNTS.map(([key, label]) => {
            const count = Number(draft[key]?.required) || 0;
            const set = (n: number) => setDraft(setRequirementCount(draft, key, n));
            return (
              <li className="req-editor__row" key={key}>
                <span id={`${id}-${key}`}>{label}</span>
                <span
                  className="req-editor__stepper"
                  role="group"
                  aria-labelledby={`${id}-${key}`}
                >
                  <button
                    type="button"
                    aria-label={`Fewer: ${label}`}
                    disabled={saving || count <= 0}
                    onClick={() => set(count - 1)}
                  >
                    <Minus size={15} aria-hidden />
                  </button>
                  <output aria-live="polite">{count}</output>
                  <button
                    type="button"
                    aria-label={`More: ${label}`}
                    disabled={saving || count >= 50}
                    onClick={() => set(count + 1)}
                  >
                    <Plus size={15} aria-hidden />
                  </button>
                </span>
              </li>
            );
          })}
          <li className="req-editor__row">
            <label htmlFor={`${id}-transcripts`}>Official transcript</label>
            <Switch
              id={`${id}-transcripts`}
              disabled={saving}
              checked={!!draft.transcripts}
              onChange={(on) => toggleSection("transcripts", on)}
            />
          </li>
          <li className="req-editor__row">
            <label htmlFor={`${id}-interviews`}>Interview</label>
            <Switch
              id={`${id}-interviews`}
              disabled={saving}
              checked={!!draft.interviews?.required}
              onChange={(on) => toggleSection("interviews", on)}
            />
          </li>
        </ul>
        <section className="req-editor__others" aria-labelledby={`${id}-other`}>
          <h3 id={`${id}-other`}>Anything else</h3>
          {testScores.map((name) => (
            <div className="req-editor__item" key={name}>
              <span>{name}</span>
              <Button
                type="text"
                className="req-editor__remove"
                disabled={saving}
                aria-label={`Remove ${name}`}
                icon={<X size={16} aria-hidden />}
                onClick={() => removeTestScore(name)}
              />
            </div>
          ))}
          {custom.map((item) => (
            <div className="req-editor__item" key={item.id}>
              <Input
                aria-label="Requirement name"
                maxLength={255}
                disabled={saving}
                status={item.title.trim() ? undefined : "error"}
                value={item.title}
                onChange={(event) =>
                  setCustom(
                    custom.map((other) =>
                      other.id === item.id
                        ? { ...other, title: event.target.value }
                        : other,
                    ),
                  )
                }
              />
              <Button
                type="text"
                className="req-editor__remove"
                disabled={saving}
                aria-label={`Remove ${item.title || "requirement"}`}
                icon={<X size={16} aria-hidden />}
                onClick={() => setCustom(custom.filter((other) => other.id !== item.id))}
              />
            </div>
          ))}
          {full ? (
            <p className="req-editor__intro">You’ve reached the limit of {MAX_CUSTOM} items.</p>
          ) : (
            <div className="req-editor__add">
              <Input
                aria-label="New requirement"
                placeholder="e.g. IELTS score report"
                maxLength={255}
                disabled={saving}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onPressEnter={add}
              />
              <Select
                aria-label="Requirement type"
                value={kind}
                disabled={saving}
                onChange={setKind}
                suffixIcon={<ChevronDown size={16} aria-hidden />}
                options={TYPES}
              />
              <Button disabled={saving || !title.trim()} onClick={add}>
                Add
              </Button>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
