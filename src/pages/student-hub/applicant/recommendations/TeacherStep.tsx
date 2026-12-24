import { DatePicker, Input, Select } from "antd";
import dayjs from "dayjs";
import type { Counselor, Letter, LetterInput } from "src/app/services/recommendationsApi";
import { Field } from "./Field";
import type { Problems } from "./model";
import type { Translate } from "./useCopy";

const key = (row: { orgId: string; counselorId: string }) => `${row.orgId}|${row.counselorId}`;

// Popups default to <body>, outside the modal's session replay opt-outs. The modal
// root carries them, and sits outside the scrolling body so popups are not clipped.
const popupRoot = (trigger: HTMLElement) => trigger.closest<HTMLElement>(".rec-modal") ?? document.body;

export function TeacherStep({ form, saved, counselors, problems, disabled, onChange, c }: {
  form: LetterInput;
  saved: Letter | null;
  counselors: Counselor[];
  problems: Problems;
  disabled?: boolean;
  onChange: (patch: Partial<LetterInput>) => void;
  c: Translate;
}) {
  return <>
    <Field id="rec-counselor" label={c("f_counselor")} hint={c("h_counselor")} required problem={problems.counselor} c={c}>
      {(control) => saved ? (
        <Input {...control} value={saved.counselorName} disabled />
      ) : (
        <Select {...control} getPopupContainer={popupRoot} disabled={disabled} status={problems.counselor ? "error" : undefined}
          placeholder={c("p_counselor")} value={form.counselorId ? key(form) : undefined}
          options={counselors.map((row) => ({ value: key(row), label: `${row.counselorName} · ${row.orgName}` }))}
          onChange={(value) => {
            const chosen = counselors.find((row) => key(row) === value);
            if (chosen) onChange({ orgId: chosen.orgId, counselorId: chosen.counselorId });
          }} />
      )}
    </Field>
    <Field id="rec-teacher-name" label={c("f_teacherName")} required problem={problems.teacherName} c={c}>
      {(control) => (
        <Input {...control} value={form.teacherName} disabled={disabled} maxLength={200} autoComplete="off"
          status={problems.teacherName ? "error" : undefined}
          onChange={(event) => onChange({ teacherName: event.target.value })} />
      )}
    </Field>
    <Field id="rec-teacher-email" label={c("f_teacherEmail")} hint={c("h_teacherEmail")} required problem={problems.teacherEmail} c={c}>
      {(control) => (
        <Input {...control} type="email" value={form.teacherEmail} disabled={disabled} maxLength={254} autoComplete="off"
          status={problems.teacherEmail ? "error" : undefined}
          onChange={(event) => onChange({ teacherEmail: event.target.value })} />
      )}
    </Field>
    <Field id="rec-due-date" label={c("f_dueDate")} required problem={problems.dueDate} c={c}>
      {(control) => (
        <DatePicker {...control} getPopupContainer={popupRoot} disabled={disabled} format="DD.MM.YYYY"
          status={problems.dueDate ? "error" : undefined}
          value={form.dueDate ? dayjs(form.dueDate) : null}
          disabledDate={(date) => date.isBefore(dayjs(), "day")}
          onChange={(date) => onChange({ dueDate: date ? date.format("YYYY-MM-DD") : "" })} />
      )}
    </Field>
    <Field id="rec-note" label={c("f_note")} hint={c("h_note")} c={c}>
      {(control) => (
        <Input.TextArea {...control} value={form.note} disabled={disabled} autoSize={{ minRows: 2, maxRows: 8 }}
          onChange={(event) => onChange({ note: event.target.value })} />
      )}
    </Field>
  </>;
}
