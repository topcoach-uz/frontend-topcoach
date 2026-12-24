import { useState } from "react";
import { Button, Input } from "antd";
import type { Feedback } from "src/app/services/recommendationsApi";
import { Field } from "./Field";
import type { AnswerKey, Problem } from "./model";
import { ProfileImport } from "./ProfileImport";
import { appendItems } from "./profileItems";
import type { Translate } from "./useCopy";

export function AnswerField({ name, value, onChange, feedback, required, problem, disabled, c }: {
  name: AnswerKey;
  value: string;
  onChange: (value: string) => void;
  feedback: Feedback[];
  required?: boolean;
  problem?: Problem;
  disabled?: boolean;
  c: Translate;
}) {
  // What the answer said before a suggestion replaced it.
  const [previous, setPrevious] = useState<string | null>(null);
  return (
    <div className="rec-answer">
      <Field id={`rec-${name}`} label={c(`f_${name}`)} hint={c(`h_${name}`)} required={required} problem={problem} c={c}>
        {(control) => (
          <Input.TextArea {...control} value={value} disabled={disabled} status={problem ? "error" : undefined}
            autoSize={{ minRows: 3, maxRows: 12 }}
            onChange={(event) => { setPrevious(null); onChange(event.target.value); }} />
        )}
      </Field>
      {(name === "activities" || name === "awards") && (
        <ProfileImport kind={name} disabled={disabled} c={c}
          onAdd={(items) => { setPrevious(null); onChange(appendItems(value, items)); }} />
      )}
      {feedback.map((item, index) => {
        const applied = Boolean(item.suggestion) && value === item.suggestion;
        return (
          <div key={index} className="rec-feedback">
            <strong>{c("feedback")}</strong>
            {item.comment && <p>{item.comment}</p>}
            {item.suggestion && <>
              <small>{c("suggestion")}</small>
              <blockquote>{item.suggestion}</blockquote>
              <div className="applicant-actions" aria-live="polite">
                {applied ? <span>{c("suggestionApplied")}</span> : (
                  <Button size="small" disabled={disabled}
                    onClick={() => { setPrevious(value); onChange(item.suggestion); }}>{c("applySuggestion")}</Button>
                )}
                {applied && previous !== null && (
                  <Button size="small" type="text" disabled={disabled}
                    onClick={() => { onChange(previous); setPrevious(null); }}>{c("undo")}</Button>
                )}
              </div>
            </>}
          </div>
        );
      })}
    </div>
  );
}
