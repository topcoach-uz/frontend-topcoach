import { useEffect, useState } from "react";
import { Alert, Button, Select, message } from "antd";
import {
  useGetApplicationMentorsQuery,
  useUpdateCollegeApplicationMutation,
} from "src/app/services/student-hub/applicationTrackingApi";
import type { CollegeApplication } from "src/app/services/student-hub/types";
import { Avatar } from "../my-programs/fsParts";
import { AppsCard } from "./applications/applicationsKit";

/** Select value for "remove the assigned mentor". */
const NONE = "";

export default function ApplicationMentor({
  application,
}: {
  application: CollegeApplication;
}) {
  const mentors = useGetApplicationMentorsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [update, { isLoading: saving }] = useUpdateCollegeApplicationMutation();
  const assignedId = application.mentorId || null;
  const [selected, setSelected] = useState<string | null>(assignedId);
  useEffect(() => {
    setSelected(assignedId);
  }, [application.id, assignedId]);
  const [editing, setEditing] = useState(false);
  const options = mentors.data?.data || [];
  const knownName = assignedId
    ? options.find((mentor) => mentor.id === assignedId)?.name ||
      application.mentorName
    : undefined;
  const loaded = !mentors.isFetching && !mentors.isError;
  const unavailable = assignedId && !options.some((m) => m.id === assignedId);

  // Nobody assigned and nobody to choose: there is nothing to do here.
  if (!assignedId && !options.length && !mentors.isError) return null;

  const save = async () => {
    try {
      await update({
        id: application.id,
        data: { mentorId: selected },
      }).unwrap();
      setEditing(false);
      message.success(
        selected ? "Application mentor assigned." : "Application mentor removed.",
      );
    } catch (error: any) {
      message.error(
        error?.data?.message || "Could not update the application mentor.",
      );
    }
  };

  return (
    <AppsCard
      title={assignedId ? "Your mentor" : "Mentor"}
      className="apx-ws-mentor"
      labelledBy="apx-ws-mentor-title"
      action={
        (assignedId || options.length > 0) && (
          <button
            type="button"
            className="satx-link apx-ws-edit"
            aria-expanded={editing}
            disabled={saving}
            onClick={() => {
              setSelected(assignedId);
              setEditing((value) => !value);
            }}
          >
            {editing ? "Cancel" : assignedId ? "Change" : "Choose mentor"}
          </button>
        )
      }
    >
      {assignedId && (
        <div className="apx-mentor__who">
          <Avatar name={knownName} size="md" />
          <strong>{knownName || "Assigned mentor"}</strong>
        </div>
      )}
      {(editing || !assignedId) && !mentors.isError && (
        <p className="apx-ws-muted">
          The mentor you choose can update this application’s details, checklist
          and shared notes.
        </p>
      )}
      {mentors.isError && (
        <Alert
          type="error"
          message="Mentors could not be loaded."
          action={<Button onClick={() => void mentors.refetch()}>Retry</Button>}
        />
      )}
      {editing && unavailable && loaded && (
        <Alert
          type="warning"
          message={
            options.length
              ? "This mentor no longer supports your applications. Choose another, or select “No mentor”."
              : "This mentor no longer supports your applications. You have no other mentors to choose from yet."
          }
        />
      )}
      {editing && (
        <div className="apx-mentor__edit">
          <Select
            aria-label="Select application mentor"
            placeholder="Select a mentor"
            loading={mentors.isFetching}
            disabled={saving || mentors.isError}
            value={selected ?? (assignedId ? NONE : undefined)}
            onChange={(id) => setSelected(id || null)}
            options={[
              ...(assignedId ? [{ value: NONE, label: "No mentor" }] : []),
              ...options.map((m) => ({ value: m.id, label: m.name })),
              ...(unavailable
                ? [
                    {
                      value: assignedId,
                      label: application.mentorName || "Previous mentor",
                      disabled: true,
                    },
                  ]
                : []),
            ]}
          />
          <button
            type="button"
            className="satx-btn satx-btn--primary satx-btn--sm"
            aria-busy={saving}
            disabled={saving || selected === assignedId || !loaded}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save mentor"}
          </button>
        </div>
      )}
    </AppsCard>
  );
}
