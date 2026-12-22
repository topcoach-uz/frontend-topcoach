import { useNavigate } from "react-router-dom";
import { Form, message } from "antd";
import { Flag, Sparkles } from "lucide-react";
import { useCreateScholarshipApplicationMutation } from "src/app/services/student-hub/applicationTrackingApi";
import ScholarshipForm, {
  scholarshipLabel,
  type ScholarshipFormValues,
} from "../applicant/ScholarshipForm";
import {
  AppsColumns,
  AppsPage,
} from "../applicant/applications/applicationsKit";
import { PreviewCard } from "../applicant/applications/formParts";
import { Pill, Tile, type PillTone } from "../my-programs/fsParts";
import type { ScholarshipApplication } from "src/app/services/student-hub/types";

const scholarshipStatusTone: Record<
  ScholarshipApplication["status"],
  PillTone
> = {
  researching: "neutral",
  eligible: "info",
  applying: "brand",
  submitted: "ok",
  under_review: "info",
  awarded: "ok",
  rejected: "neutral",
  expired: "neutral",
};
const scholarshipsPath = "/student-hub/applications?tab=scholarships";

function formatAmount(amount?: number | null, currency?: string) {
  if (amount == null) return undefined;
  const code = currency?.trim().toUpperCase();
  const value = amount.toLocaleString(undefined, { maximumFractionDigits: 2 });
  return /^[A-Z]{3}$/.test(code ?? "") ? `${value} ${code}` : value;
}

export default function NewScholarshipPage() {
  const navigate = useNavigate();
  const [create, { isLoading }] = useCreateScholarshipApplicationMutation();
  const [form] = Form.useForm<ScholarshipFormValues>();
  const name = Form.useWatch("scholarshipName", form);
  const organization = Form.useWatch("organization", form);
  const amount = Form.useWatch("amount", form);
  const currency = Form.useWatch("currency", form);
  const status = Form.useWatch("status", form) ?? "researching";
  const deadline = Form.useWatch("applicationDeadline", form);
  const sub = [organization?.trim(), formatAmount(amount, currency)]
    .filter(Boolean)
    .join(" · ");
  return (
    <AppsPage
      crumbs={[
        { label: "Applications", to: "/student-hub/applications" },
        { label: "Scholarships", to: scholarshipsPath },
        { label: "Add scholarship" },
      ]}
      title="Add a scholarship"
      subtitle="Save a funding opportunity and track what it needs. Missing details can be added later."
    >
      <AppsColumns
        main={
          <section className="satx-card apx-form-card">
            <ScholarshipForm
              form={form}
              saving={isLoading}
              onSaved={() => navigate(scholarshipsPath)}
              onCancel={() => navigate(scholarshipsPath)}
              onSave={async (data) => {
                try {
                  await create(data).unwrap();
                  message.success("Scholarship added.");
                } catch (error) {
                  message.error(
                    "Could not save this scholarship. Your entries are still here.",
                  );
                  throw error;
                }
              }}
            />
          </section>
        }
        side={
          <>
            <PreviewCard
              mark={<Tile icon={Flag} tone="brand" size="lg" />}
              title={name?.trim() || "Scholarship name"}
              sub={sub || "Organization"}
              pill={
                <Pill tone={scholarshipStatusTone[status] ?? "neutral"}>
                  {scholarshipLabel(status)}
                </Pill>
              }
              date={deadline ? `Due ${deadline.format("D MMM")}` : undefined}
            />
            <section className="satx-card apx-side-card apx-benefits-card">
              <Tile icon={Sparkles} tone="brand" />
              <h2>Apply to several</h2>
              <p>
                Scholarships are competitive. Saving a few options you qualify
                for gives you a better chance of funding.
              </p>
            </section>
          </>
        }
      />
    </AppsPage>
  );
}
