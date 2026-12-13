import React, { useState } from "react";
import { RunnerModal } from "src/components/sat-prep/RunnerModal";
import { ScoreField, validScore } from "src/components/sat-prep/satx/ScoreField";
// Target chips and the edit modal (rendered in a portal) are styled here.
import "./sat-platform.scss";
import {
  useGetSatStudyGoalQuery,
  useSetSatStudyGoalMutation,
} from "src/app/services/sat-prep/study-goal";
export function validTargetScore(value: string) {
  return validScore(value, 400, 1600);
}
const QUICK_TARGETS = [1300, 1400, 1500];
export default function SatTargetScore({ score }: { score: number | null }) {
  const { data, isLoading, isError, refetch } = useGetSatStudyGoalQuery();
  const [save, { isLoading: saving }] = useSetSatStudyGoalMutation();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const target = data?.targetScore;
  const submit = async (targetScore: number | null) => {
    setError("");
    try {
      await save({ targetScore }).unwrap();
      setOpen(false);
    } catch {
      setError("Your target could not be saved. Please try again.");
    }
  };
  return (
    <>
      <div className="satx-target">
        <div className="satx-target__main">
          <span className="satx-label">
            {isLoading ? "Loading target…" : target ? "Target score" : "Set your target score"}
          </span>
          {target ? (
            <div className="satx-target__value">
              <strong>{target}</strong>
              <button
                type="button"
                className="satx-mini-btn"
                disabled={isLoading}
                aria-label="Edit target score"
                onClick={() => {
                  setValue(target.toString());
                  setError("");
                  setOpen(true);
                }}
              >
                Edit
              </button>
            </div>
          ) : isError ? (
            <button type="button" className="satx-link" onClick={() => refetch()}>
              Retry loading target
            </button>
          ) : (
            !isLoading && (
              <div className="satx-target__quick" role="group" aria-label="Quick-pick target score">
                {QUICK_TARGETS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="satx-mini-btn"
                    disabled={saving}
                    onClick={() => void submit(t)}
                  >
                    {t}
                  </button>
                ))}
                <button
                  type="button"
                  className="satx-mini-btn"
                  disabled={saving}
                  onClick={() => {
                    setValue("");
                    setError("");
                    setOpen(true);
                  }}
                >
                  Custom
                </button>
              </div>
            )
          )}
          {error && !open && (
            <p className="satx-target__error" role="status">
              {error}
            </p>
          )}
        </div>
        {target != null && score != null && (
          <span className={`satx-pill ${score < target ? "satx-pill--blush" : "satx-pill--ok"}`}>
            {score < target ? `${target - score} points to go` : "Target reached"}
          </span>
        )}
      </div>
      <RunnerModal
        open={open}
        onClose={() => setOpen(false)}
        title="Your SAT target"
        eyebrow="Score journey"
        footer={
          <>
            {target && (
              <button
                className="rm-btn rm-btn--ghost"
                disabled={saving}
                onClick={() => submit(null)}
              >
                Clear target
              </button>
            )}
            <button
              className="rm-btn rm-btn--primary"
              form="sat-target-form"
              type="submit"
              disabled={saving || !validTargetScore(value)}
            >
              {saving ? "Saving…" : "Save target"}
            </button>
          </>
        }
      >
        <form
          id="sat-target-form"
          className="satx-scoreform"
          onSubmit={(e) => {
            e.preventDefault();
            if (validTargetScore(value)) void submit(Number(value));
          }}
        >
          <p className="satx-scoreform__lead">Pick the score you’re aiming for. You can change it any time.</p>
          <div className="satx-scoreform__quick" role="group" aria-label="Common targets">
            {[1200, 1300, 1400, 1500, 1550].map((t) => (
              <button
                key={t}
                type="button"
                className={`satx-chip${value === String(t) ? " is-on" : ""}`}
                aria-pressed={value === String(t)}
                onClick={() => {
                  setValue(String(t));
                  setError("");
                }}
              >
                {t}
              </button>
            ))}
          </div>
          <ScoreField
            id="sat-target-value"
            label="Target score"
            value={value}
            onChange={(v) => {
              setValue(v);
              setError("");
            }}
            min={400}
            max={1600}
          />
          {score != null && validTargetScore(value) && (
            <p className="satx-scoreform__note">
              {Number(value) > score
                ? `${Number(value) - score} points above your current ${score}`
                : `At or below your current ${score}`}
            </p>
          )}
          <p className="satx-scoreform__error" role="status">
            {error}
          </p>
        </form>
      </RunnerModal>
    </>
  );
}
