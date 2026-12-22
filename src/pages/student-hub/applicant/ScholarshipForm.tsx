import { useState } from "react";
import { Checkbox, DatePicker, Form, Input, InputNumber, Select } from "antd";
import type { FormInstance } from "antd";
import type { Dayjs } from "dayjs";
import { CalendarDays, ChevronDown } from "lucide-react";
import type { CreateScholarshipApplicationRequest } from "src/app/services/student-hub/types";
import { useUnsavedApplicationChanges } from "./useUnsavedApplicationChanges";
import { daysFrom } from "./applications/applicationsKit";
import {
  FieldLabel,
  FieldRow,
  FormFooter,
  FormSection,
} from "./applications/formParts";

export const scholarshipStatuses = [
  "researching",
  "eligible",
  "applying",
  "submitted",
  "under_review",
  "awarded",
  "rejected",
  "expired",
];
export const scholarshipTypes = [
  { value: "merit", label: "Merit-based" },
  { value: "need", label: "Need-based" },
  { value: "athletic", label: "Athletic" },
  { value: "academic", label: "Academic" },
  { value: "minority", label: "Diversity" },
  { value: "major", label: "Major-specific" },
  { value: "other", label: "Other" },
];
/** Same words as applications where the meaning is the same. */
const STATUS_LABELS: Record<string, string> = {
  researching: "Saved for later",
  applying: "Preparing",
  rejected: "Not accepted",
};
export const scholarshipLabel = (value: string) =>
  STATUS_LABELS[value] ??
  value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
export type ScholarshipFormValues = Omit<
  CreateScholarshipApplicationRequest,
  "applicationDeadline"
> & { applicationDeadline?: Dayjs | null };
type Values = ScholarshipFormValues;

const caret = <ChevronDown size={16} aria-hidden />;

function deadlineHint(deadline?: Dayjs | null) {
  const rel = deadline ? daysFrom(deadline.toISOString()) : null;
  if (!rel) return undefined;
  if (rel.days < 0)
    return (
      <span className="apx-hint--warn">This date has passed ({rel.label}).</span>
    );
  return `Due ${rel.label}. Confirm it with the organization.`;
}

export default function ScholarshipForm({
  initialValues,
  onSave,
  onCancel,
  onSaved,
  saving,
  editing = false,
  form,
}: {
  initialValues?: Values;
  onSave: (data: CreateScholarshipApplicationRequest) => Promise<void>;
  onCancel: () => void;
  onSaved?: () => void;
  saving: boolean;
  editing?: boolean;
  /** Optional: lets a page watch values (e.g. for a live preview). */
  form?: FormInstance<Values>;
}) {
  const [ownForm] = Form.useForm<Values>();
  const formInstance = form ?? ownForm;
  const [dirty, setDirty] = useState(false);
  const { canLeave, markSaved } = useUnsavedApplicationChanges(dirty);
  const deadline = Form.useWatch("applicationDeadline", formInstance);
  return (
    <Form<Values>
      form={formInstance}
      className="apx-form"
      layout="vertical"
      requiredMark={false}
      initialValues={{
        status: "researching",
        currency: "USD",
        ...initialValues,
      }}
      onValuesChange={() => setDirty(true)}
      onFinish={async (values) => {
        try {
          await onSave({
            ...values,
            scholarshipName: values.scholarshipName?.trim(),
            organization: values.organization?.trim(),
            currency: values.currency?.toUpperCase(),
            scholarshipType: values.scholarshipType ?? null,
            eligibility: values.eligibility?.trim() || "",
            essayPrompt: values.essayPrompt?.trim() || "",
            essayRequired: values.essayRequired ?? false,
            amount: values.amount ?? null,
            applicationDeadline:
              values.applicationDeadline?.format("YYYY-MM-DD") ?? null,
          });
          markSaved();
          setDirty(false);
          onSaved?.();
        } catch {
          /* The caller displays the failure; keep the form and its dirty state. */
        }
      }}
    >
      <FormSection title="Scholarship">
        <FieldRow>
          <Form.Item
            name="scholarshipName"
            label="Scholarship name"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Enter the scholarship name.",
              },
            ]}
          >
            <Input maxLength={255} placeholder="e.g. Global Scholars Award" />
          </Form.Item>
          <Form.Item
            name="organization"
            label="Organization"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Enter the organization offering it.",
              },
            ]}
          >
            <Input
              maxLength={255}
              placeholder="e.g. a university or foundation"
            />
          </Form.Item>
        </FieldRow>
        <FieldRow>
          <Form.Item
            name="scholarshipType"
            label={<FieldLabel optional>Type</FieldLabel>}
          >
            <Select
              allowClear
              suffixIcon={caret}
              placeholder="Choose a type"
              options={scholarshipTypes}
            />
          </Form.Item>
          <Form.Item name="status" label="Status" rules={[{ required: true }]}>
            <Select
              suffixIcon={caret}
              options={scholarshipStatuses.map((value) => ({
                value,
                label: scholarshipLabel(value),
              }))}
            />
          </Form.Item>
        </FieldRow>
      </FormSection>
      <FormSection title="Funding and deadline">
        <FieldRow>
          <Form.Item
            name="amount"
            label={<FieldLabel optional>Amount</FieldLabel>}
          >
            <InputNumber
              min={0}
              max={9999999999.99}
              precision={2}
              style={{ width: "100%" }}
              placeholder="e.g. 5000"
            />
          </Form.Item>
          <Form.Item
            name="currency"
            label="Currency"
            rules={[
              {
                required: true,
                pattern: /^[A-Za-z]{3}$/,
                message:
                  "Enter a three-letter currency code, such as USD or EUR.",
              },
            ]}
          >
            <Input
              maxLength={3}
              placeholder="e.g. USD, EUR, GBP"
              style={{ textTransform: "uppercase" }}
            />
          </Form.Item>
        </FieldRow>
        <Form.Item
          name="applicationDeadline"
          label={<FieldLabel optional>Application deadline</FieldLabel>}
          extra={deadlineHint(deadline)}
        >
          <DatePicker
            format="ddd D MMM YYYY"
            suffixIcon={<CalendarDays size={16} aria-hidden />}
          />
        </Form.Item>
      </FormSection>
      <FormSection title="Requirements and notes">
        <Form.Item name="essayRequired" valuePropName="checked">
          <Checkbox>Essay required</Checkbox>
        </Form.Item>
        <Form.Item
          name="eligibility"
          label={<FieldLabel optional>Eligibility</FieldLabel>}
        >
          <Input.TextArea rows={3} maxLength={10000} />
        </Form.Item>
        <Form.Item
          name="essayPrompt"
          label={
            <FieldLabel optional>
              Application requirements or essay prompt
            </FieldLabel>
          }
        >
          <Input.TextArea rows={3} maxLength={10000} />
        </Form.Item>
        <Form.Item
          name="notes"
          label={<FieldLabel optional>Private notes</FieldLabel>}
        >
          <Input.TextArea rows={3} maxLength={10000} />
        </Form.Item>
      </FormSection>
      <FormFooter
        cancelDisabled={saving}
        onCancel={() => {
          if (canLeave()) onCancel();
        }}
        submitting={saving}
        submitLabel={editing ? "Save scholarship" : "Add scholarship"}
      />
    </Form>
  );
}
