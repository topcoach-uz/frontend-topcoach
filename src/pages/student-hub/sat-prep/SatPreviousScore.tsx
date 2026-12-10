/**
 * "Previous SAT score": the official score a student already has. Saved to the
 * Academic profile (testScores.sat), the same field the profile page edits, so
 * the two stay in sync. The backend merges testScores per test, so writing
 * `sat` leaves ACT / IELTS / … untouched.
 */

import { useState } from "react";
import { message } from "antd";
import { RunnerModal } from "src/components/sat-prep/RunnerModal";
import { ViewTabs } from "src/components/student-hub/ui";
import { ScoreField, validScore } from "src/components/sat-prep/satx/ScoreField";
import { useStudentProfile } from "src/hooks/useStudentHub";

export interface ReportedSat {
  math?: number;
  readingWriting?: number;
  total?: number;
}

type Mode = "sections" | "total";

const str = (n?: number) => (n == null ? "" : String(n));

export default function SatPreviousScore({
  open,
  onClose,
  reported,
  removable,
}: {
  open: boolean;
  onClose: () => void;
  reported: ReportedSat | null;
  /** Only a score saved in the profile can be removed (not the onboarding answer). */
  removable: boolean;
}) {
  const { updateStudentProfile } = useStudentProfile();
  const [mode, setMode] = useState<Mode>("sections");
  const [math, setMath] = useState("");
  const [rw, setRw] = useState("");
  const [total, setTotal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [lastOpen, setLastOpen] = useState(false);

  // Fill the form from the saved score each time the dialog opens.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      const hasSections = reported?.math != null || reported?.readingWriting != null;
      setMode(hasSections || reported?.total == null ? "sections" : "total");
      setMath(str(reported?.math));
      setRw(str(reported?.readingWriting));
      setTotal(str(reported?.total));
      setError("");
    }
  }

  const sectionsOk = validScore(math, 200, 800) && validScore(rw, 200, 800);
  const sum = sectionsOk ? Number(math) + Number(rw) : null;
  const canSave = mode === "sections" ? sectionsOk : validScore(total, 400, 1600);

  const save = async (sat: ReportedSat) => {
    setSaving(true);
    setError("");
    try {
      const result = await updateStudentProfile({ academicProfile: { testScores: { sat } } });
      if (result === undefined) throw new Error("read-only");
      message.success(sat.total ? "Previous SAT score saved" : "Previous SAT score removed");
      onClose();
    } catch {
      setError("Your score could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    if (!canSave) return;
    void save(
      mode === "sections"
        ? { math: Number(math), readingWriting: Number(rw), total: sum ?? undefined }
        : { total: Number(total) },
    );
  };

  return (
    <RunnerModal
      open={open}
      onClose={onClose}
      eyebrow="Score journey"
      title="Your previous SAT score"
      footer={
        <>
          {removable && (
            <button className="rm-btn rm-btn--ghost" disabled={saving} onClick={() => void save({})}>
              Remove score
            </button>
          )}
          <button className="rm-btn rm-btn--primary" form="sat-previous-form" type="submit" disabled={saving || !canSave}>
            {saving ? "Saving…" : "Save score"}
          </button>
        </>
      }
    >
      <form
        id="sat-previous-form"
        className="satx-scoreform"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <p className="satx-scoreform__lead">
          Add an official SAT you’ve already taken. We use it as your starting point until you finish a Math and a
          Reading &amp; Writing mock.
        </p>
        <ViewTabs
          ariaLabel="How to enter your score"
          className="satx-seg satx-seg--fill"
          value={mode}
          onChange={(key) => {
            setMode(key as Mode);
            setError("");
          }}
          items={[
            { key: "sections", label: "By section" },
            { key: "total", label: "Total only" },
          ]}
        />
        {mode === "sections" ? (
          <>
            <div className="satx-scoreform__pair">
              <ScoreField id="sat-prev-math" label="Math" size="md" value={math} onChange={setMath} min={200} max={800} />
              <ScoreField
                id="sat-prev-rw"
                label="Reading & Writing"
                size="md"
                value={rw}
                onChange={setRw}
                min={200}
                max={800}
              />
            </div>
            <div className="satx-scoreform__sum" aria-live="polite">
              <span>Total</span>
              <strong>{sum ?? "—"}</strong>
              <small>/ 1600</small>
            </div>
          </>
        ) : (
          <ScoreField id="sat-prev-total" label="Total score" value={total} onChange={setTotal} min={400} max={1600} />
        )}
        <p className="satx-scoreform__error" role="status">
          {error}
        </p>
      </form>
    </RunnerModal>
  );
}
