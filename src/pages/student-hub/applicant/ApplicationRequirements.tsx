import { ChevronRight, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  message,
} from "antd";
import {
  requirementRows,
  setRequirementCount,
  toggleRequirement,
  type RequirementRow,
  type Requirements,
} from "./requirementChecklistModel";

/** Groups for the workspace checklist, in the order they are shown. */
const GROUPS = [
  "Tests",
  "Documents",
  "Recommendations",
  "Essays & writing",
  "Interview",
  "Other",
] as const;
export type RequirementGroup = (typeof GROUPS)[number];

const SECTION_GROUP: Record<string, RequirementGroup> = {
  testScores: "Tests",
  transcripts: "Documents",
  recommendations: "Recommendations",
  essays: "Essays & writing",
  supplements: "Essays & writing",
  interviews: "Interview",
};
const CUSTOM_GROUP: Record<string, RequirementGroup> = {
  test_score: "Tests",
  transcript: "Documents",
  recommendation: "Recommendations",
  essay: "Essays & writing",
  interview: "Interview",
};
const TYPE_LABEL: Record<string, string> = {
  essays: "Essay",
  supplements: "Supplement",
  recommendations: "Recommendation letter",
  transcripts: "Official document",
  testScores: "Test score",
  interviews: "Interview",
  essay: "Essay",
  recommendation: "Recommendation letter",
  transcript: "Document",
  test_score: "Test score",
  interview: "Interview",
  portfolio: "Portfolio",
  financial_aid: "Financial aid",
  other: "Your requirement",
};

export default function ApplicationRequirements({
  requirements = {},
  updatedAt,
  onSave,
  compact = false,
  heading,
  actions,
  setup,
  description,
  rowAction,
}: {
  compact?: boolean;
  heading?: string;
  /** Compact only: a line under the heading. */
  description?: ReactNode;
  /** Compact only: one action for an unfinished row (e.g. “Continue writing”). */
  rowAction?: (row: RequirementRow, group: RequirementGroup) => ReactNode;
  actions?: ReactNode;
  setup?: {
    programName?: string;
    renderProgramLink: (children: ReactNode) => ReactNode;
  };
  requirements?: Requirements;
  updatedAt?: string;
  onSave?: (
    requirements: Requirements,
    expectedUpdatedAt?: string,
  ) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<Requirements | null>(null);
  useEffect(() => {
    if (!onSave) setDraft(null);
  }, [onSave]);
  const [draftUpdatedAt, setDraftUpdatedAt] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("other");
  const rows = requirementRows(requirements);
  const draftRows = requirementRows(draft || {});
  const unfinishedRows = rows.filter((row) => !row.completed);
  const completedRows = rows.filter((row) => row.completed);
  const renderRows = (items: typeof rows) => (
    <ul
      className="application-requirements-list"
      style={{ listStyle: "none", padding: 0 }}
    >
      {items.map((row) => (
        <li key={`${row.section}-${row.id}`} style={{ padding: "4px 0" }}>
          {onSave ? (
            <Checkbox
              checked={row.completed}
              disabled={saving || draft !== null}
              onChange={(event) => void toggle(row, event.target.checked)}
            >
              {row.title}
            </Checkbox>
          ) : (
            <>
              <span aria-label={row.completed ? "Complete" : "Incomplete"}>
                {row.completed ? "✓" : "○"}
              </span>{" "}
              {row.title}
            </>
          )}
        </li>
      ))}
    </ul>
  );
  const customType = (row: RequirementRow) =>
    row.section === "custom"
      ? (requirements.custom?.items || []).find((item: { id: string; type?: string }) => item.id === row.id)
          ?.type || "other"
      : row.section;
  const groupOf = (row: RequirementRow): RequirementGroup =>
    row.section === "custom"
      ? CUSTOM_GROUP[customType(row)] || "Other"
      : SECTION_GROUP[row.section] || "Other";
  const toggle = async (row: RequirementRow, checked: boolean) => {
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave(toggleRequirement(requirements, row, checked), updatedAt);
    } catch (error: any) {
      message.error(
        error?.data?.message ||
          "Could not update this requirement. Please retry.",
      );
    } finally {
      setSaving(false);
    }
  };
  // Workspace checklist: round check, title with a type line, one action.
  const renderRow = (row: RequirementRow) => {
    const group = groupOf(row);
    const body = (
      <span className="apx-req__text">
        <span className="apx-req__title">{row.title}</span>
        <span className="apx-req__meta">
          {TYPE_LABEL[customType(row)] || "Requirement"}
          {row.completed ? " · done" : ""}
        </span>
      </span>
    );
    const action = !row.completed && rowAction?.(row, group);
    return (
      <li
        key={`${row.section}-${row.id}`}
        className={`apx-req__row${row.completed ? " is-done" : ""}`}
      >
        {onSave ? (
          <Checkbox
            className="apx-req__check"
            checked={row.completed}
            disabled={saving || draft !== null}
            onChange={(event) => void toggle(row, event.target.checked)}
          >
            {body}
          </Checkbox>
        ) : (
          <span className="apx-req__check apx-req__check--static">
            <span
              className="apx-req__dot"
              aria-label={row.completed ? "Complete" : "Incomplete"}
            >
              {row.completed ? "✓" : "○"}
            </span>
            {body}
          </span>
        )}
        {action && <span className="apx-req__action">{action}</span>}
      </li>
    );
  };
  const renderGroups = (items: RequirementRow[]) =>
    GROUPS.map((group) => {
      const inGroup = items.filter((row) => groupOf(row) === group);
      if (!inGroup.length) return null;
      return (
        <div className="apx-req__group" key={group}>
          <h3 className="apx-req__group-title">
            {group} <span>{inGroup.length} to do</span>
          </h3>
          <ul className="application-requirements-list apx-req__list">
            {inGroup.map(renderRow)}
          </ul>
        </div>
      );
    });
  const openEditor = () => {
    setDraft(structuredClone(requirements));
    setDraftUpdatedAt(updatedAt);
    setTitle("");
  };
  const add = () => {
    if (!title.trim() || !draft || (draft.custom?.items?.length || 0) >= 100)
      return;
    setDraft({
      ...draft,
      custom: {
        ...draft.custom,
        items: [
          ...(draft.custom?.items || []),
          {
            id: `custom-${crypto.randomUUID()}`,
            title: title.trim(),
            completed: false,
            type: kind,
          },
        ],
      },
    });
    setTitle("");
  };
  return (
    <section
      className={
        compact ? "application-requirements--compact apx-req" : undefined
      }
      aria-label="Application requirements checklist"
    >
      {compact ? (
        <div className="apx-req__head">
          <div className="apx-req__heading">
            {heading && <h2>{heading}</h2>}
            {description && <p className="satx-muted">{description}</p>}
          </div>
          <div className="apx-req__tools">
            {unfinishedRows.length > 0 && (
              <strong
                className="application-requirements-remaining"
                role="status"
                aria-label={`${unfinishedRows.length} requirements remaining`}
              >
                {`${unfinishedRows.length} remaining`}
              </strong>
            )}
            {actions}
            {onSave && !(setup && !rows.length) && (
              <button
                type="button"
                className="satx-btn satx-btn--outline satx-btn--sm"
                aria-label="Edit checklist"
                disabled={saving}
                onClick={openEditor}
              >
                <Plus size={15} aria-hidden="true" /> Edit checklist
              </button>
            )}
          </div>
        </div>
      ) : (
        <Space wrap style={{ marginBottom: 12 }}>
          {heading && <h2>{heading}</h2>}
          <strong
            aria-label={`${completedRows.length} of ${rows.length} requirements complete`}
          >
            {`${completedRows.length} of ${rows.length} requirements complete`}
          </strong>
          {actions}
          {onSave && !(setup && !rows.length) && (
            <Button
              aria-label="Edit checklist"
              disabled={saving}
              onClick={openEditor}
            >
              Edit checklist
            </Button>
          )}
        </Space>
      )}
      {!rows.length &&
        (setup ? (
          <div className="application-checklist-setup">
            <p>Choose your program, then track what it asks you to prepare.</p>
            <ol>
              <li>
                {setup.renderProgramLink(
                  <>
                    <span
                      className="application-checklist-step-number"
                      aria-hidden="true"
                    >
                      1
                    </span>
                    <span className="application-checklist-step-body">
                      <strong>
                        {setup.programName
                          ? "Program selected"
                          : "Choose a program"}
                      </strong>
                      <span>
                        {setup.programName ||
                          "Add your intended program so your plan stays specific."}
                      </span>
                    </span>
                    <ChevronRight size={17} aria-hidden="true" />
                  </>,
                )}
              </li>
              <li>
                <button
                  className="application-checklist-step"
                  type="button"
                  aria-label="Add requirements"
                  onClick={openEditor}
                  disabled={!onSave || saving}
                >
                  <span
                    className="application-checklist-step-number"
                    aria-hidden="true"
                  >
                    2
                  </span>
                  <span className="application-checklist-step-body">
                    <strong>Add your requirements</strong>
                    <span>
                      Check the university’s official requirements, then add
                      essays, references, documents and other items.
                    </span>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </button>
              </li>
            </ol>
          </div>
        ) : (
          <p>No requirements added yet.</p>
        ))}
      {compact ? (
        <>
          {unfinishedRows.length > 0 && (
            <div className="apx-req__groups">{renderGroups(unfinishedRows)}</div>
          )}
          {completedRows.length > 0 && (
            <details className="application-requirements-completed">
              <summary>
                {unfinishedRows.length === 0
                  ? `Checklist complete · ${completedRows.length} ${completedRows.length === 1 ? "item" : "items"}`
                  : `Completed (${completedRows.length})`}
              </summary>
              <ul className="application-requirements-list apx-req__list">
                {completedRows.map(renderRow)}
              </ul>
            </details>
          )}
        </>
      ) : (
        renderRows(rows)
      )}
      <Modal
        title="Edit application requirements"
        open={draft !== null}
        onCancel={() => {
          if (
            !saving &&
            ((!title.trim() &&
              JSON.stringify(draft) === JSON.stringify(requirements)) ||
              window.confirm("Discard your unsaved checklist changes?"))
          )
            setDraft(null);
        }}
        destroyOnClose
        okText="Save checklist"
        okButtonProps={{
          disabled:
            !!title.trim() ||
            !!draft?.custom?.items?.some((item: any) => !item.title.trim()),
        }}
        confirmLoading={saving}
        cancelButtonProps={{ disabled: saving }}
        closable={!saving}
        maskClosable={!saving}
        onOk={async () => {
          if (!draft || !onSave) return;
          setSaving(true);
          try {
            await onSave(draft, draftUpdatedAt);
            setDraft(null);
            message.success("Requirements checklist saved.");
          } catch (error: any) {
            message.error(
              error?.data?.message ||
                "Could not save checklist. Your changes are still here.",
            );
          } finally {
            setSaving(false);
          }
        }}
      >
        {draft && (
          <Space direction="vertical" style={{ width: "100%" }} size="middle">
            <Button
              disabled={saving}
              onClick={() => {
                setDraft(structuredClone(requirements));
                setDraftUpdatedAt(updatedAt);
                setTitle("");
              }}
            >
              Reload saved checklist
            </Button>
            <Alert
              type="info"
              message="Track the university’s requirements here. Completing a checkbox records your progress; it does not submit a file or request a review."
            />
            <Space wrap>
              {[
                ["essays", "Essays"],
                ["recommendations", "Recommendations"],
                ["supplements", "Supplements"],
              ].map(([key, label]) => (
                <label key={key}>
                  {label}{" "}
                  <InputNumber
                    aria-label={`${label} required`}
                    min={0}
                    max={50}
                    precision={0}
                    disabled={saving}
                    value={draft[key]?.required || 0}
                    onChange={(n) =>
                      setDraft(setRequirementCount(draft, key, Number(n) || 0))
                    }
                  />
                </label>
              ))}
            </Space>
            <Space wrap>
              {[
                ["transcripts", "Transcript"],
                ["interviews", "Interview"],
              ].map(([key, label]) => (
                <Checkbox
                  key={key}
                  disabled={saving}
                  checked={
                    !!draft[key] &&
                    (key !== "interviews" || draft.interviews.required)
                  }
                  onChange={(event) => {
                    const next = { ...draft };
                    if (event.target.checked)
                      next[key] =
                        key === "transcripts"
                          ? { status: "pending", verified: false }
                          : { required: true };
                    else delete next[key];
                    setDraft(next);
                  }}
                >
                  Require {label.toLowerCase()}
                </Checkbox>
              ))}
            </Space>
            {draftRows.map((row) => (
              <Space
                key={`${row.section}-${row.id}`}
                style={{ display: "flex" }}
              >
                <Checkbox
                  disabled={saving}
                  aria-label={row.section === "custom" ? row.title : undefined}
                  checked={row.completed}
                  onChange={(event) =>
                    setDraft(
                      toggleRequirement(draft, row, event.target.checked),
                    )
                  }
                >
                  {row.section !== "custom" && row.title}
                </Checkbox>
                {row.section === "custom" && (
                  <>
                    <Input
                      aria-label="Requirement title"
                      maxLength={255}
                      disabled={saving}
                      value={row.title}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          custom: {
                            ...draft.custom,
                            items: draft.custom.items.map((item: any) =>
                              item.id === row.id
                                ? { ...item, title: event.target.value }
                                : item,
                            ),
                          },
                        })
                      }
                    />
                    <Button
                      disabled={saving}
                      aria-label={`Remove ${row.title}`}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          custom: {
                            ...draft.custom,
                            items: draft.custom.items.filter(
                              (item: any) => item.id !== row.id,
                            ),
                          },
                        })
                      }
                    >
                      Remove
                    </Button>
                  </>
                )}
              </Space>
            ))}
            <Space wrap>
              <Select
                aria-label="Requirement type"
                value={kind}
                disabled={saving}
                onChange={setKind}
                options={[
                  "other",
                  "essay",
                  "recommendation",
                  "transcript",
                  "test_score",
                  "interview",
                  "portfolio",
                  "financial_aid",
                ].map((value) => ({
                  value,
                  label: value.replaceAll("_", " "),
                }))}
              />
              <Input
                aria-label="New requirement"
                placeholder="e.g. IELTS score report"
                maxLength={255}
                disabled={saving}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onPressEnter={add}
              />
              <Button
                disabled={
                  saving ||
                  !title.trim() ||
                  (draft.custom?.items?.length || 0) >= 100
                }
                onClick={add}
              >
                Add requirement
              </Button>
            </Space>
            {!!title.trim() && (
              <span>Add this requirement before saving the checklist.</span>
            )}
          </Space>
        )}
      </Modal>
    </section>
  );
}
