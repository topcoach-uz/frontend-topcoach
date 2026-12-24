import type { ReactNode } from "react";
import type { Problem } from "./model";
import type { Translate } from "./useCopy";

export interface FieldControl {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
}

export function Field({ id, label, hint, required, problem, c, children }: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  problem?: Problem;
  c: Translate;
  children: (control: FieldControl) => ReactNode;
}) {
  const describedBy = [hint && `${id}-hint`, problem && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="rec-field">
      <label htmlFor={id}>
        {label}
        {!required && <span className="rec-field__optional"> ({c("optional")})</span>}
      </label>
      {hint && <p id={`${id}-hint`} className="rec-field__hint">{hint}</p>}
      {children({
        id,
        "aria-describedby": describedBy || undefined,
        "aria-invalid": problem ? true : undefined,
        "aria-required": required || undefined,
      })}
      {problem && <p id={`${id}-error`} className="rec-field__error">{c(problem)}</p>}
    </div>
  );
}
