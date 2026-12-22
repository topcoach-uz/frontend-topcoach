import { Pencil, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, Checkbox, Space, message } from "antd";
import {
  requirementRows,
  toggleRequirement,
  type RequirementRow,
  type Requirements,
} from "./requirementChecklistModel";
import { RequirementsEditor } from "./RequirementsEditor";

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
  other: "Other",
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
  const [editor, setEditor] = useState({ open: false, key: 0 });
  const [saving, setSaving] = useState(false);
  const rows = requirementRows(requirements);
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
              disabled={saving}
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
        {/* The group heading already names the type, except in "Other" and "Completed". */}
        {(row.completed || (group === "Other" && customType(row) !== "other")) && (
          <span className="apx-req__meta">
            {TYPE_LABEL[customType(row)] || "Requirement"}
          </span>
        )}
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
            disabled={saving}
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
            {group}
          </h3>
          <ul className="application-requirements-list apx-req__list">
            {inGroup.map(renderRow)}
          </ul>
        </div>
      );
    });
  const openEditor = () => setEditor(({ key }) => ({ open: true, key: key + 1 }));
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
            {rows.length > 0 && description && <p className="satx-muted">{description}</p>}
          </div>
          <div className="apx-req__tools">
            {actions}
            {onSave && !(setup && !rows.length) && (
              <button
                type="button"
                className="satx-btn satx-btn--outline satx-btn--sm"
                aria-label="Edit checklist"
                disabled={saving}
                onClick={openEditor}
              >
                <Pencil size={14} aria-hidden="true" /> Edit checklist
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
          <div className="apx-req__setup">
            <p>
              Add what this university asks for, then tick items off as you
              finish them. Its website has the official requirements.
            </p>
            <div>
              <button
                type="button"
                className="satx-btn satx-btn--primary"
                disabled={!onSave || saving}
                onClick={openEditor}
              >
                <Plus size={16} aria-hidden="true" /> Add requirements
              </button>
              {!setup.programName && setup.renderProgramLink("Choose a program")}
            </div>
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
      {editor.key > 0 && onSave && (
        <RequirementsEditor
          key={editor.key}
          open={editor.open}
          requirements={requirements}
          updatedAt={updatedAt}
          onSave={onSave}
          onClose={() => setEditor((current) => ({ ...current, open: false }))}
        />
      )}
    </section>
  );
}
