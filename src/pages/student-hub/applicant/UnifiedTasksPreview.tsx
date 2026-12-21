import { useState } from "react";
import {
  Button,
  Checkbox,
  DatePicker,
  Drawer,
  Form,
  Input,
  Select,
  Upload,
} from "antd";
import type { UploadFile } from "antd";
import type { Scenario } from "./TaskStatesPreview";
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  FileText,
  Paperclip,
  Plus,
  Search,
} from "lucide-react";
import dayjs from "dayjs";
import { ViewTabs } from "src/components/student-hub/ui";
import { ApplicantPage } from "./ApplicantPageShell";
import { QueryState } from "./ApplicationQueryState";
import "./taskWorkspace.scss";
import "./unifiedTasksPreview.scss";

type Stage = "To do" | "In review" | "Completed";
type Task = {
  id: string;
  title: string;
  stage: Stage;
  from?: string;
  due?: string;
  priority?: string;
  application?: string;
  notes?: string;
  feedback?: string;
  text?: string;
  submitted?: string;
  editable?: boolean;
  previous?: { text: string; submitted: string; files?: string[] };
  files?: UploadFile[];
  extension?: boolean;
};
const today = dayjs().startOf("day");
const date = (days: number) => today.add(days, "day").format("YYYY-MM-DD");
const sample: Task[] = [
  {
    id: "revision",
    title: "Revise your activities list",
    from: "Alex Morgan",
    stage: "To do",
    due: date(-2),
    feedback: "Add the impact of each activity, with specific examples.",
    notes:
      "Describe your extracurricular activities and the role you played in each.",
    previous: {
      text: "I led our school debate club and organized weekly practice sessions.",
      submitted: date(-6),
      files: ["activities-list.pdf"],
    },
  },
  {
    id: "letter",
    title: "Request a recommendation letter",
    stage: "To do",
    due: date(2),
    priority: "High",
    application: "University of Toronto",
    notes: "Ask your math teacher.",
  },
  {
    id: "outline",
    title: "Outline your personal statement",
    from: "Alex Morgan",
    stage: "To do",
    due: date(5),
    notes: "Describe a meaningful experience and what you learned.",
  },
  {
    id: "test",
    title: "Book an IELTS test date",
    stage: "To do",
    due: date(8),
    priority: "Medium",
  },
  {
    id: "review",
    title: "Share your university shortlist",
    stage: "In review",
    from: "Alex Morgan",
    submitted: date(-1),
    due: date(10),
    editable: true,
    text: "I selected these universities based on research opportunities, financial aid and the flexibility of their undergraduate programs.\n\nI would like feedback on the balance between ambitious choices and universities where my academic profile is a closer match.",
  },
  {
    id: "goals",
    title: "Complete your goals worksheet",
    stage: "Completed",
    from: "Alex Morgan",
    submitted: date(-4),
    text: "I want to study computer science and mentor younger students.",
    feedback:
      "Your goals are clear. Keep these examples in mind when writing your statement.",
  },
];
const blank: Task = { id: "", title: "", stage: "To do", priority: "Medium" };
const late = (t: Task) =>
  t.stage === "To do" && t.due && dayjs(t.due).isBefore(today);
const revision = (t: Task) => t.stage === "To do" && !!t.feedback;
const pretty = (s: string) => dayjs(s).format("D MMM YYYY");
function Meta({ task: t, paired }: { task: Task; paired: boolean }) {
  const who = t.from || (paired ? "Personal" : t.application);
  if (!who && !(t.stage === "To do" && t.due)) return null;
  return (
    <small>
      {who}
      {t.stage === "To do" && t.due && (
        <>
          {who && " · "}
          <span className={late(t) ? "ut-late" : ""}>
            {late(t) ? "Overdue · " : "Due "}
            {pretty(t.due)}
          </span>
        </>
      )}
      {t.submitted && " · Submitted " + pretty(t.submitted)}
      {t.editable && t.due && " · Editable until " + pretty(t.due)}
      {t.extension && " · Extension requested"}
    </small>
  );
}
const drawerTasks: Partial<Record<Scenario, string>> = {
  edit: "letter",
  submit: "outline",
  revision: "revision",
  "short-submission": "review",
  "long-submission": "review",
  approved: "goals",
};

function initialTasks(scenario: Scenario, paired: boolean): Task[] {
  if (scenario === "empty") return [];
  const personal = sample.filter((task) => !task.from);
  if (scenario === "completed")
    return personal.map((task) => ({ ...task, stage: "Completed" }));
  if (scenario === "overdue")
    return personal.map((task) =>
      task.id === "letter" ? { ...task, due: date(-3) } : task,
    );
  if (!paired || scenario === "personal") return personal;
  if (scenario === "assigned") return sample.filter((task) => task.from);
  if (scenario === "short-submission" || scenario === "long-submission") {
    return sample.map((task) =>
      task.id !== "review"
        ? task
        : {
            ...task,
            text:
              scenario === "short-submission"
                ? "My initial shortlist is ready for your feedback."
                : [
                    task.text,
                    "I compared course requirements, opportunities to work with local communities and the cost of living near each campus. I also checked which scholarships are available to international students.",
                    "My first priority is finding a program where I can combine computer science with public policy. My next step is to check the deadlines and prepare a separate document with the required essays for each application.",
                  ].join("\n\n"),
          },
    );
  }
  return sample;
}

export default function UnifiedTasksPreview({
  scenario,
  onRetry,
}: {
  scenario: Scenario;
  onRetry: () => void;
}) {
  const paired = [
    "unified",
    "assigned",
    "personal",
    "revision",
    "submit",
    "approved",
    "short-submission",
    "long-submission",
  ].includes(scenario);
  const [tasks, setTasks] = useState(() => initialTasks(scenario, paired));
  const [tab, setTab] = useState(
    scenario === "completed" ? "Completed" : "All",
  );
  const [query, setQuery] = useState(
    scenario === "filtered" ? "Campus visit" : "",
  );
  const [selected, select] = useState<Task | undefined>(() =>
    scenario === "add"
      ? blank
      : tasks.find((task) => task.id === drawerTasks[scenario]),
  );
  const [panelOpen, setPanelOpen] = useState(!!selected);
  const [editing, edit] = useState(false);
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [form] = Form.useForm();
  const t = selected || blank;
  const writing = !!t.from && (editing || t.stage === "To do");
  const stages: Stage[] = paired
    ? ["To do", "In review", "Completed"]
    : ["To do", "Completed"];
  const matches = tasks.filter((x) =>
    [x.title, x.from || "Personal", x.application]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const filtered = matches
    .filter((x) => tab === "All" || x.stage === tab)
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const featured = filtered.find((x) => x.from && x.stage === "To do");
  const overdue = filtered.filter(late).length;
  function open(x: Task) {
    select(x);
    edit(false);
    setFiles(x.files || []);
    setPanelOpen(true);
  }
  function update(x: Task) {
    setTasks((old) => old.map((y) => (y.id === x.id ? x : y)));
  }
  function save() {
    const data = form.getFieldsValue();
    if (!t.from) {
      const personal = {
        ...t,
        ...data,
        title: data.title.trim(),
        due: data.due?.format("YYYY-MM-DD"),
      };
      if (t.id) update(personal);
      else {
        setTasks([...tasks, { ...personal, id: String(Date.now()) }]);
        setQuery("");
        setTab("All");
      }
    } else {
      update({
        ...t,
        stage: "In review",
        submitted: date(0),
        editable: !!t.due && !late(t),
        text: data.text?.trim(),
        files,
        extension: false,
      });
      if (tab === "To do") setTab("In review");
    }
    setPanelOpen(false);
  }
  const add = (
    <Button
      type="primary"
      icon={<Plus size={16} />}
      onClick={() => open(blank)}
    >
      Add task
    </Button>
  );
  return (
    <ApplicantPage
      title="Your tasks"
      className="tasks-workspace-page"
      breadcrumb="Tasks"
      actions={
        tasks.length && scenario !== "loading" && scenario !== "error"
          ? add
          : null
      }
    >
      <QueryState
        loading={scenario === "loading"}
        error={scenario === "error"}
        retry={onRetry}
      >
        <section className="task-card ut-card">
          {!!tasks.length && (
            <div className="ut-toolbar">
              <div className="ut-status-controls">
                <ViewTabs
                  className="ut-tabs"
                  ariaLabel="Task status"
                  value={tab}
                  onChange={setTab}
                  items={["All", ...stages].map((stage) => ({
                    key: stage,
                    label: stage,
                    count:
                      stage === "All"
                        ? matches.length
                        : matches.filter((x) => x.stage === stage).length,
                  }))}
                />
                {!!overdue && (
                  <span role="status" className="ut-late">
                    {overdue} overdue
                  </span>
                )}
              </div>
              <Input
                prefix={<Search size={16} />}
                aria-label="Search tasks"
                placeholder={paired ? "Search tasks or names" : "Search tasks"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                allowClear
              />
            </div>
          )}
          {!tasks.length ? (
            <div className="ut-empty">
              <h2>Plan your next step</h2>
              <p>Add a reminder for a deadline, document or test date.</p>
              {add}
            </div>
          ) : !filtered.length ? (
            <div className="ut-empty">
              <h2>
                {query
                  ? "No matching tasks"
                  : tab === "To do"
                    ? "You’re all caught up"
                    : "No tasks here yet"}
              </h2>
              <Button
                onClick={() => {
                  setQuery("");
                  setTab("All");
                }}
              >
                View all tasks
              </Button>
            </div>
          ) : (
            stages.map((stage) => {
              const rows = filtered.filter((x) => x.stage === stage);
              if (!rows.length) return null;
              return (
                <section key={stage} aria-label={stage} className="ut-section">
                  {tab === "All" && stage !== "To do" && (
                    <div className="ut-section-head">
                      <h2>
                        {stage} <span>{rows.length}</span>
                      </h2>
                    </div>
                  )}
                  {rows.map((x) => (
                    <div key={x.id} className="ut-row">
                      {x.from ? (
                        <FileText size={19} strokeWidth={1.6} aria-hidden />
                      ) : (
                        <Checkbox
                          checked={stage === "Completed"}
                          aria-label={"Complete " + x.title}
                          onChange={(e) =>
                            update({
                              ...x,
                              stage: e.target.checked ? "Completed" : "To do",
                            })
                          }
                        />
                      )}
                      <button className="ut-open" onClick={() => open(x)}>
                        <span className="ut-copy">
                          <span className="ut-title">
                            {x.title}
                            {revision(x) && (
                              <span className="task-status task-status--revision_requested">
                                Revision requested
                              </span>
                            )}
                            {x.from && stage === "Completed" && (
                              <span className="task-status task-status--approved">
                                Approved
                              </span>
                            )}
                          </span>
                          <Meta task={x} paired={paired} />
                          {revision(x) && (
                            <span className="ut-excerpt">
                              <b>What to change</b> · {x.feedback}
                            </span>
                          )}
                        </span>
                        {x.from ? (
                          <span
                            className={
                              featured === x ? "ut-action primary" : "ut-action"
                            }
                          >
                            {stage === "Completed"
                              ? "View feedback"
                              : stage === "In review"
                                ? "View submission"
                                : revision(x)
                                  ? "Revise work"
                                  : "Submit work"}
                            {featured !== x && <ChevronRight size={15} />}
                          </span>
                        ) : stage === "To do" && x.priority ? (
                          <span
                            className={
                              "task-priority task-priority--" +
                              x.priority.toLowerCase()
                            }
                          >
                            {x.priority}
                          </span>
                        ) : null}
                      </button>
                    </div>
                  ))}
                </section>
              );
            })
          )}
        </section>
      </QueryState>
      <Drawer
        rootClassName="ut-drawer"
        width="min(500px, 100vw)"
        title={t.from ? t.stage : t.id ? "Edit task" : "Add task"}
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        destroyOnClose
        footer={
          (!t.from || writing || t.editable) && (
            <div className="ut-footer">
              {t.from && t.stage === "To do" && (
                <Button
                  icon={<CalendarClock size={16} aria-hidden />}
                  disabled={t.extension}
                  className="ut-extension"
                  onClick={() => {
                    const next = { ...t, extension: true };
                    update(next);
                    select(next);
                  }}
                >
                  {t.extension ? "Extension requested" : "Request extension"}
                </Button>
              )}
              {!t.from || writing ? (
                <Button type="primary" onClick={() => form.submit()}>
                  {!t.from
                    ? t.id
                      ? "Save changes"
                      : "Add task"
                    : editing
                      ? "Save changes"
                      : revision(t)
                        ? "Submit revision"
                        : "Send for review"}
                </Button>
              ) : t.editable ? (
                <Button type="primary" onClick={() => edit(true)}>
                  Edit submission
                </Button>
              ) : null}
            </div>
          )
        }
      >
        <Form
          key={t.id}
          layout="vertical"
          form={form}
          initialValues={{
            ...t,
            text: t.text ?? t.previous?.text,
            due: t.due ? dayjs(t.due) : undefined,
          }}
          onFinish={save}
          preserve={false}
        >
          {!t.from ? (
            <>
              <Form.Item
                label="Task title"
                name="title"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: "Enter a task title",
                  },
                ]}
              >
                <Input maxLength={160} />
              </Form.Item>
              <div className="applicant-form-grid">
                <Form.Item label="Due date" name="due">
                  <DatePicker format="D MMM YYYY" />
                </Form.Item>
                <Form.Item label="Priority" name="priority">
                  <Select
                    options={["Low", "Medium", "High", "Urgent"].map(
                      (value) => ({ value }),
                    )}
                  />
                </Form.Item>
              </div>
              <Form.Item label="Related application" name="application">
                <Select
                  allowClear
                  placeholder="Personal reminder"
                  options={[
                    "University of Toronto",
                    "University of Edinburgh",
                  ].map((value) => ({ value }))}
                />
              </Form.Item>
              <Form.Item label="Notes" name="notes">
                <Input.TextArea rows={5} />
              </Form.Item>
            </>
          ) : (
            <>
              <h2>{t.title}</h2>
              <Meta task={t} paired />
              {t.notes && (
                <>
                  <h3>Instructions</h3>
                  <p>{t.notes}</p>
                </>
              )}
              {t.feedback && (
                <>
                  <h3>
                    {revision(t)
                      ? "What to change"
                      : t.stage === "Completed"
                        ? "Feedback"
                        : "Previous feedback"}
                  </h3>
                  <p>{t.feedback}</p>
                </>
              )}
              {writing ? (
                <>
                  <Form.Item
                    name="text"
                    label={revision(t) ? "Your revision" : "Your submission"}
                    rules={[
                      {
                        validator: (_, value) =>
                          value?.trim() || files.length
                            ? Promise.resolve()
                            : Promise.reject(
                                new Error("Write a response or attach a file."),
                              ),
                      },
                    ]}
                  >
                    <Input.TextArea
                      autoSize={{ minRows: 3, maxRows: 7 }}
                      placeholder="Write your response…"
                    />
                  </Form.Item>
                  <Upload
                    fileList={files}
                    beforeUpload={() => false}
                    onChange={(info) => {
                      setFiles(info.fileList);
                      form.setFields([{ name: "text", errors: [] }]);
                    }}
                  >
                    <Button icon={<Paperclip size={15} />}>Attach file</Button>
                  </Upload>
                  <p className="ut-note">
                    Preview only · Files stay on this device.
                  </p>
                </>
              ) : (
                <>
                  <h3>Your submission</h3>
                  <p>{t.text}</p>
                  {t.files?.map((f) => <p key={f.uid}>{f.name}</p>)}
                </>
              )}
              {t.previous && (
                <details className="ut-history">
                  <summary>
                    <FileText size={18} aria-hidden />
                    <span>
                      Previous submission
                      <small>Submitted {pretty(t.previous.submitted)}</small>
                    </span>
                    <ChevronDown size={16} aria-hidden />
                  </summary>
                  <div>
                    <p>{t.previous.text}</p>
                    {t.previous.files?.map((name) => (
                      <span className="ut-history-file" key={name}>
                        <Paperclip size={14} aria-hidden />
                        {name}
                      </span>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </Form>
      </Drawer>
    </ApplicantPage>
  );
}
