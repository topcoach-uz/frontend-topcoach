import { Select } from "antd";
import { Link, useSearchParams } from "react-router-dom";
import UnifiedTasksPreview from "./UnifiedTasksPreview";
import "./taskStatesPreview.scss";

const scenarios = [
  ["unified", "Paired · All"],
  ["populated", "Unpaired · Personal tasks"],
  ["empty", "No tasks"],
  ["personal", "Paired · Personal only"],
  ["assigned", "Assigned only"],
  ["completed", "Completed"],
  ["overdue", "Overdue"],
  ["filtered", "No matches"],
  ["loading", "Loading"],
  ["error", "Error"],
  ["add", "Add task"],
  ["edit", "Edit task"],
  ["submit", "Submit work"],
  ["revision", "Revision requested"],
  ["short-submission", "Short submission"],
  ["long-submission", "Long submission"],
  ["approved", "Approved"],
] as const;
export type Scenario = (typeof scenarios)[number][0];

export default function TaskStatesPreview() {
  const [params, setParams] = useSearchParams();
  const requested = params.get("state");
  const scenario =
    requested === "paired"
      ? "unified"
      : (scenarios.find(([key]) => key === requested)?.[0] ?? "empty");
  const go = (state: Scenario) => setParams({ state });
  return (
    <>
      <div className="ut-preview">
        <span>Design preview · Sample data</span>
        <Select
          aria-label="Preview scenario"
          variant="borderless"
          value={scenario}
          onChange={go}
          options={scenarios.map(([value, label]) => ({ value, label }))}
        />
        <Link to="/student-hub/tasks?source=all">Back to your tasks</Link>
      </div>
      <UnifiedTasksPreview
        key={scenario}
        scenario={scenario}
        onRetry={() => go("populated")}
      />
    </>
  );
}
