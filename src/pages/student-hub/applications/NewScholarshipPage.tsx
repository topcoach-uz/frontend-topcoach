import { useNavigate } from "react-router-dom";
import { Form, message } from "antd";
import { useCreateScholarshipApplicationMutation } from "src/app/services/student-hub/applicationTrackingApi";
import ScholarshipForm, {
  type ScholarshipFormValues,
} from "../applicant/ScholarshipForm";
import { AppsPage } from "../applicant/applications/applicationsKit";

const scholarshipsPath = "/student-hub/applications?tab=scholarships";

export default function NewScholarshipPage() {
  const navigate = useNavigate();
  const [create, { isLoading }] = useCreateScholarshipApplicationMutation();
  const [form] = Form.useForm<ScholarshipFormValues>();
  return (
    <AppsPage
      crumbs={[
        { label: "My applications", to: "/student-hub/applications" },
        { label: "Scholarships", to: scholarshipsPath },
        { label: "Add scholarship" },
      ]}
      title="Add a scholarship"
    >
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
    </AppsPage>
  );
}
