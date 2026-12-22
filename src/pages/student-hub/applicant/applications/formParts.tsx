/**
 * Pieces shared by the redesigned application forms (Add application, Edit
 * plan, Add scholarship — Figma "My applications · Redesign"). Styles live in
 * forms.scss; the form card itself is a `satx-card` so it sits in the same
 * glass system as the rest of Applications.
 */
import { useId, type ReactNode } from 'react';
import { Check, Loader2, Plus } from 'lucide-react';
import 'src/components/sat-prep/satx/satx.scss';
import '../../my-programs/fs.scss';
import './forms.scss';

const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ');

/** Field label with a quiet "optional" marker, as in the Figma. */
export function FieldLabel({ children, optional }: { children: ReactNode; optional?: boolean }) {
  return (
    <span className="apx-label">
      {children}
      {optional && <em className="apx-label__opt">optional</em>}
    </span>
  );
}

/** Numbered form section: "1 University & program". */
export function FormSection({ n, title, hint, children }: { n: number; title: ReactNode; hint?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className="apx-fsec" aria-labelledby={id}>
      <h2 id={id} className="apx-fsec__title">
        <span className="apx-fsec__n" aria-hidden>
          {n}
        </span>
        {title}
      </h2>
      {hint && <p className="apx-fsec__hint">{hint}</p>}
      {children}
    </section>
  );
}

/** Two fields side by side; stacks when the form is narrow. */
export function FieldRow({ children }: { children: ReactNode }) {
  return <div className="apx-frow">{children}</div>;
}

/**
 * Single choice rendered as a pill segmented control (`variant="segmented"`)
 * or wrapping toggle chips (`variant="chips"`). Native radios underneath, so
 * arrow keys and screen readers behave like a radio group. Works as an antd
 * Form.Item child (value / onChange). With `allowClear`, picking the selected
 * option again clears it.
 */
export function ChoiceGroup<T extends string>({
  id,
  value,
  onChange,
  options,
  disabled,
  allowClear,
  variant = 'segmented',
  'aria-label': ariaLabel,
}: {
  id?: string;
  value?: T | null;
  onChange?: (value: T | undefined) => void;
  options: { value: T; label: ReactNode }[];
  disabled?: boolean;
  allowClear?: boolean;
  variant?: 'segmented' | 'chips';
  'aria-label'?: string;
}) {
  const name = useId();
  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      className={cx(variant === 'segmented' ? 'apx-seg' : 'apx-chips', disabled && 'is-disabled')}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <label key={option.value} className={cx(variant === 'segmented' ? 'apx-seg__opt' : 'apx-chip', on && 'is-on')}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={on}
              disabled={disabled}
              onChange={() => onChange?.(option.value)}
              onClick={() => {
                if (allowClear && on) onChange?.(undefined);
              }}
            />
            {variant === 'chips' && (on ? <Check size={14} strokeWidth={2.2} aria-hidden /> : <Plus size={14} strokeWidth={2} aria-hidden />)}
            <span>{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}

/** One on/off chip (checkbox underneath). Form.Item child with valuePropName="checked". */
export function ToggleChip({
  id,
  checked,
  onChange,
  disabled,
  children,
}: {
  id?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={cx('apx-chip', checked && 'is-on')}>
      <input id={id} type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} />
      {checked ? <Check size={14} strokeWidth={2.2} aria-hidden /> : <Plus size={14} strokeWidth={2} aria-hidden />}
      <span>{children}</span>
    </label>
  );
}

/** Footer: reassurance on the left, Cancel + primary on the right. */
export function FormFooter({
  note = 'You can change this later.',
  cancelDisabled,
  onCancel,
  submitLabel,
  submitting,
  submitDisabled,
}: {
  note?: ReactNode;
  cancelDisabled?: boolean;
  onCancel: () => void;
  submitLabel: ReactNode;
  submitting?: boolean;
  submitDisabled?: boolean;
}) {
  return (
    <div className="apx-ffoot">
      <p className="apx-ffoot__note">{note}</p>
      <div className="apx-ffoot__actions">
        <button type="button" className="satx-btn satx-btn--outline" disabled={cancelDisabled} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="satx-btn satx-btn--primary"
          disabled={submitting || submitDisabled}
          aria-busy={submitting || undefined}
        >
          {submitting && <Loader2 className="apx-spin" size={16} aria-hidden />}
          {submitLabel}
        </button>
      </div>
    </div>
  );
}

/** Side-column preview: what the new row will look like in your list. */
export function PreviewCard({ mark, title, sub, pill, date }: { mark: ReactNode; title: ReactNode; sub?: ReactNode; pill?: ReactNode; date?: ReactNode }) {
  return (
    <section className="satx-card apx-preview" aria-label="Preview">
      <p className="apx-eyebrow">Preview</p>
      <div className="apx-preview__row" aria-live="polite">
        {mark}
        <div className="apx-preview__body">
          <strong className="apx-preview__title">{title}</strong>
          {sub && <span className="apx-preview__sub">{sub}</span>}
          {(pill || date) && (
            <span className="apx-preview__meta">
              {pill}
              {date && <span className="apx-preview__date">{date}</span>}
            </span>
          )}
        </div>
      </div>
    </section>
  );
}

/** Compact list of icon + title + description rows ("What you'll get"). */
export function BenefitList({ items }: { items: { icon: ReactNode; title: ReactNode; text: ReactNode }[] }) {
  return (
    <ul className="apx-benefits">
      {items.map((item, i) => (
        <li key={i}>
          {item.icon}
          <div>
            <strong>{item.title}</strong>
            <span>{item.text}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
