import { useState } from "react";
import { DatePicker, Form, Input, InputNumber, Select } from "antd";
import type { FormInstance } from "antd";
import type { Dayjs } from "dayjs";
import type { CreateScholarshipApplicationRequest } from "src/app/services/student-hub/types";
import { useUnsavedApplicationChanges } from "./useUnsavedApplicationChanges";
import { daysFrom } from "./applications/applicationsKit";
import {
  ChoiceGroup,
  FieldLabel,
  FieldRow,
  FormFooter,
  FormSection,
  ToggleChip,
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
export const scholarshipLabel = (value: string) =>
  value.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
export type ScholarshipFormValues = Omit<
  CreateScholarshipApplicationRequest,
  "applicationDeadline"
> & { applicationDeadline?: Dayjs | null };
type Values = ScholarshipFormValues;

function deadlineHint(deadline?: Dayjs | null) {
  const rel = deadline ? daysFrom(deadline.format("YYYY-MM-DD")) : null;
  if (!rel) return "Leave blank if the deadline isn’t confirmed yet.";
  if (rel.days < 0) return `This date has passed (${rel.label}).`;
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
      <FormSection n={1} title="Scholarship">
        <FieldRow>
          <Form.Item
            name="scholarshipName"
            label="Scholarship name"
            rules={[{ required: true, whitespace: true, max: 255 }]}
          >
            <Input maxLength={255} placeholder="e.g. Global Scholars Award" />
          </Form.Item>
          <Form.Item
            name="organization"
            label="Organization"
            rules={[{ required: true, whitespace: true, max: 255 }]}
          >
            <Input
              maxLength={255}
              placeholder="University, foundation or organization"
            />
          </Form.Item>
        </FieldRow>
        <Form.Item
          name="scholarshipType"
          label={<FieldLabel optional>Scholarship type</FieldLabel>}
        >
          <ChoiceGroup
            variant="chips"
            allowClear
            aria-label="Scholarship type"
            options={scholarshipTypes}
          />
        </Form.Item>
        <Form.Item name="status" label="Status" rules={[{ required: true }]}>
          <Select
            options={scholarshipStatuses.map((value) => ({
              value,
              label: scholarshipLabel(value),
            }))}
          />
        </Form.Item>
      </FormSection>
      <FormSection
        n={2}
        title="Funding & deadline"
        hint="You can save this scholarship while the amount or deadline is still unknown."
      >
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
              placeholder="Not confirmed yet"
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
          <DatePicker format="ddd D MMM YYYY" />
        </Form.Item>
      </FormSection>
      <FormSection n={3} title="What it needs">
        <Form.Item
          name="essayRequired"
          valuePropName="checked"
          extra="Tick what applies. Add the details below."
        >
          <ToggleChip>Essay required</ToggleChip>
        </Form.Item>
        <Form.Item
          name="eligibility"
          label={<FieldLabel optional>Eligibility requirements</FieldLabel>}
        >
          <Input.TextArea rows={3} maxLength={10000} />
        </Form.Item>
        <Form.Item
          name="essayPrompt"
          label={
            <FieldLabel optional>
              Application requirements / essay prompt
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
        note="You can change all of this later."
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
