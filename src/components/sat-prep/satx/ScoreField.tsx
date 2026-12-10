/**
 * Score input for the SAT dialogs: a large number you can type, − / + steppers
 * (10 points) and a slider across the whole scale. All three stay in sync.
 */

import { Minus, Plus } from "lucide-react";
import type { CSSProperties } from "react";

export function validScore(value: string, min: number, max: number) {
  const n = Number(value);
  return value.trim() !== "" && Number.isInteger(n) && n >= min && n <= max && n % 10 === 0;
}

export function ScoreField({
  id,
  label,
  value,
  onChange,
  min,
  max,
  placeholder,
  size = "lg",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  placeholder?: string;
  size?: "lg" | "md";
}) {
  const n = Number(value);
  const has = value.trim() !== "" && Number.isFinite(n);
  const invalid = value.trim() !== "" && !validScore(value, min, max);
  const step = (delta: number) => {
    const base = has ? Math.round(n / 10) * 10 : delta > 0 ? min : max;
    onChange(String(Math.min(max, Math.max(min, has ? base + delta : base))));
  };
  const pct = has ? Math.min(1, Math.max(0, (n - min) / (max - min))) : 0;
  return (
    <div className={`satx-scorefield satx-scorefield--${size}${invalid ? " is-invalid" : ""}`}>
      <label className="satx-scorefield__label" htmlFor={id}>
        {label}
      </label>
      <div className="satx-scorefield__row">
        <button
          type="button"
          className="satx-scorefield__step"
          aria-label={`Lower ${label} by 10`}
          disabled={has && n <= min}
          onClick={() => step(-10)}
        >
          <Minus size={16} aria-hidden />
        </button>
        <input
          id={id}
          className="satx-scorefield__input"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={10}
          placeholder={placeholder ?? "—"}
          value={value}
          aria-invalid={invalid}
          aria-describedby={`${id}-range`}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="satx-scorefield__step"
          aria-label={`Raise ${label} by 10`}
          disabled={has && n >= max}
          onClick={() => step(10)}
        >
          <Plus size={16} aria-hidden />
        </button>
      </div>
      <input
        className="satx-range"
        type="range"
        min={min}
        max={max}
        step={10}
        value={has ? Math.min(max, Math.max(min, n)) : min}
        aria-label={`${label} slider`}
        style={{ "--satx-range": `${pct * 100}%` } as CSSProperties}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="satx-scorefield__range" id={`${id}-range`}>
        <span>{min}</span>
        <span>{invalid ? `Whole score, ${min}–${max}, in steps of 10` : `${min}–${max}`}</span>
        <span>{max}</span>
      </span>
    </div>
  );
}
