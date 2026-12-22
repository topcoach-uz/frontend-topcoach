import { useState } from "react";
import { Dropdown, Input, Modal, Select, message } from "antd";
import dayjs from "dayjs";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, MoreHorizontal, Plus, Search } from "lucide-react";
import {
  useDeleteScholarshipApplicationMutation,
  useGetScholarshipApplicationsQuery,
  useUpdateScholarshipApplicationMutation,
} from "src/app/services/student-hub/applicationTrackingApi";
import type { ScholarshipApplication } from "src/app/services/student-hub/types";
import { QueryState, displayDate } from "./ApplicantPage";
import ScholarshipForm, {
  scholarshipLabel,
  scholarshipStatuses,
  scholarshipTypes,
} from "./ScholarshipForm";
import { parseApplicantDate } from "./applicantDate";
import { Pill, type PillTone } from "../my-programs/fsParts";
import { AppsCard, AppsColumns } from "./applications/applicationsKit";
import { deadlineCountdown } from "./ApplicationSummaryCard";
import "./applications/list.scss";

const NEW_SCHOLARSHIP = "/student-hub/applications/scholarships/new";

const scholarshipTone: Record<ScholarshipApplication["status"], PillTone> = {
  researching: "neutral",
  eligible: "info",
  applying: "brand",
  submitted: "ok",
  under_review: "info",
  awarded: "ok",
  rejected: "neutral",
  expired: "neutral",
};

const amountLabel = (amount: number, currency = "USD") =>
  `${new Intl.NumberFormat().format(amount)} ${currency}`;

/**
 * Scholarships tab of the Applications page (`?tab=scholarships`). The page
 * renders the shell and tabs; this renders the list and the funding summary.
 */
export default function ScholarshipManagement() {
  const query = useGetScholarshipApplicationsQuery(
    { page: 1, limit: 100 },
    { pollingInterval: 10000 },
  );
  // `?edit=<id>` opens a scholarship straight from Deadlines or Coming up.
  const [params, setParams] = useSearchParams();
  const editId = params.get("edit");
  const editing = editId
    ? query.data?.data.find((item) => item.id === editId)
    : undefined;
  const setEditing = (item?: ScholarshipApplication) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (item) next.set("edit", item.id);
        else next.delete("edit");
        return next;
      },
      { replace: true },
    );
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("deadline");
  const [update, updateState] = useUpdateScholarshipApplicationMutation();
  const [remove] = useDeleteScholarshipApplicationMutation();
  const all = query.data?.data ?? [];
  const entries = all
    .filter(
      (item) =>
        (status === "all" || item.status === status) &&
        [item.scholarshipName, item.organization].some((value) =>
          value?.toLowerCase().includes(search.trim().toLowerCase()),
        ),
    )
    .sort((a, b) =>
      sort === "name"
        ? (a.scholarshipName ?? "").localeCompare(b.scholarshipName ?? "")
        : (a.applicationDeadline
            ? parseApplicantDate(a.applicationDeadline).getTime()
            : Infinity) -
          (b.applicationDeadline
            ? parseApplicantDate(b.applicationDeadline).getTime()
            : Infinity),
    );

  // Only amounts the student recorded, grouped by currency.
  const sumByCurrency = (items: ScholarshipApplication[]) => {
    const totals = new Map<string, number>();
    for (const item of items) {
      if (item.amount == null) continue;
      const currency = item.currency || "USD";
      totals.set(currency, (totals.get(currency) ?? 0) + Number(item.amount));
    }
    return [...totals].map(([currency, amount]) => amountLabel(amount, currency));
  };
  const funding = [
    { label: "Awarded", amounts: sumByCurrency(all.filter((s) => s.status === "awarded")) },
    {
      label: "Not decided yet",
      amounts: sumByCurrency(
        all.filter((s) => !["awarded", "rejected", "expired"].includes(s.status)),
      ),
    },
  ].filter((row) => row.amounts.length);

  const list = (
    <AppsCard className="apl-list-card">
      {all.length > 0 && (
        <div className="apl-toolbar" role="search" aria-label="Filter scholarships">
          <Input
            className="apl-search"
            prefix={<Search size={16} aria-hidden="true" />}
            aria-label="Search scholarships"
            placeholder="Search"
            allowClear
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Select
            className="apl-select"
            popupMatchSelectWidth={false}
            suffixIcon={<ChevronDown size={15} aria-hidden />}
            aria-label="Scholarship status"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "All statuses" },
              ...scholarshipStatuses.map((value) => ({
                value,
                label: scholarshipLabel(value),
              })),
            ]}
          />
          <Select
            className="apl-select"
            popupMatchSelectWidth={false}
            suffixIcon={<ChevronDown size={15} aria-hidden />}
            aria-label="Sort scholarships"
            value={sort}
            onChange={setSort}
            options={[
              { value: "deadline", label: "Deadline" },
              { value: "name", label: "Name" },
            ]}
          />
        </div>
      )}
      <QueryState
        hasData={query.data !== undefined}
        loading={query.isLoading}
        error={query.isError}
        retry={query.refetch}
      >
        {!all.length ? (
          <div className="apl-empty">
            <h3>No scholarships yet</h3>
            <p className="satx-muted">
              Add one you’ve found to track its amount, requirements and
              deadline.
            </p>
            <Link className="satx-btn satx-btn--primary" to={NEW_SCHOLARSHIP}>
              <Plus size={16} aria-hidden /> Add scholarship
            </Link>
          </div>
        ) : !entries.length ? (
          <div className="apl-empty">
            <h3>No matching scholarships</h3>
            <button
              type="button"
              className="satx-btn satx-btn--outline satx-btn--sm"
              onClick={() => {
                setSearch("");
                setStatus("all");
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="apl-rows">
            {entries.map((scholarship) => {
              const countdown = ["submitted", "under_review", "awarded"].includes(
                scholarship.status,
              )
                ? null
                : deadlineCountdown(scholarship.applicationDeadline);
              const hot = !!countdown && countdown.days <= 30;
              const type = scholarship.scholarshipType
                ? (scholarshipTypes.find(
                    (item) => item.value === scholarship.scholarshipType,
                  )?.label ?? scholarship.scholarshipType)
                : undefined;
              return (
                <li key={scholarship.id}>
                  <section
                    className="apl-sch"
                    aria-label={scholarship.scholarshipName}
                  >
                    <div className="apl-sch__top">
                      <div className="apl-row__main">
                        <div className="apl-row__name">
                          <h3 className="apl-sch__title">
                            {scholarship.scholarshipName || "Scholarship"}
                          </h3>
                          <Pill tone={scholarshipTone[scholarship.status]}>
                            {scholarshipLabel(scholarship.status)}
                          </Pill>
                        </div>
                        <p className="apl-row__meta">
                          {[scholarship.organization, type]
                            .filter(Boolean)
                            .join(" · ") || "Organization not set"}
                        </p>
                      </div>
                      <div className="apl-sch__facts">
                        <b>
                          {scholarship.amount != null
                            ? amountLabel(Number(scholarship.amount), scholarship.currency)
                            : "Amount not set"}
                        </b>
                        <small className={hot ? "is-hot" : undefined}>
                          {scholarship.applicationDeadline
                            ? `Due ${displayDate(scholarship.applicationDeadline)}`
                            : "No deadline set"}
                          {countdown ? ` · ${countdown.label}` : ""}
                        </small>
                      </div>
                      <div className="apl-row__actions apl-sch__actions">
                        <button
                          type="button"
                          className="satx-btn satx-btn--outline satx-btn--sm"
                          aria-label={`Edit ${scholarship.scholarshipName || "scholarship"}`}
                          onClick={() => setEditing(scholarship)}
                        >
                          Edit
                        </button>
                        <Dropdown
                          trigger={["click"]}
                          placement="bottomRight"
                          menu={{
                            items: [
                              {
                                key: "delete",
                                label: "Delete scholarship",
                                danger: true,
                              },
                            ],
                            onClick: () =>
                              Modal.confirm({
                                title: "Delete this scholarship?",
                                content: `Remove ${scholarship.scholarshipName || "this scholarship"} and its deadline from your tracker?`,
                                okText: "Delete scholarship",
                                okButtonProps: { danger: true },
                                onOk: async () => {
                                  try {
                                    await remove(scholarship.id).unwrap();
                                    message.success("Scholarship deleted.");
                                  } catch {
                                    message.error(
                                      "Could not delete this scholarship.",
                                    );
                                    throw new Error("Delete failed");
                                  }
                                },
                              }),
                          }}
                        >
                          <button
                            type="button"
                            className="apl-icon-btn"
                            aria-label={`More actions for ${scholarship.scholarshipName || "scholarship"}`}
                          >
                            <MoreHorizontal size={18} aria-hidden />
                          </button>
                        </Dropdown>
                      </div>
                    </div>
                    {(scholarship.notes ||
                      scholarship.eligibility ||
                      scholarship.essayPrompt) && (
                      <details className="apl-sch__details">
                        <summary>
                          Requirements & notes{" "}
                          <ChevronDown size={14} aria-hidden />
                        </summary>
                        {scholarship.eligibility && (
                          <p>
                            <strong>Eligibility:</strong>{" "}
                            {scholarship.eligibility}
                          </p>
                        )}
                        {scholarship.essayPrompt && (
                          <p>
                            <strong>Application requirements:</strong>{" "}
                            {scholarship.essayPrompt}
                          </p>
                        )}
                        {scholarship.notes && <p>{scholarship.notes}</p>}
                      </details>
                    )}
                  </section>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
    </AppsCard>
  );

  const side = funding.length ? (
    <AppsCard className="apl-side-card" title="Funding">
      <dl className="apl-funding">
        {funding.map(({ label, amounts }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{amounts.join(" + ")}</dd>
          </div>
        ))}
      </dl>
      <p className="satx-muted apl-side-empty">
        Totals from the amounts you entered.
      </p>
    </AppsCard>
  ) : undefined;

  return (
    <>
      <AppsColumns main={list} side={side} />
      <Modal
        title="Edit scholarship"
        open={!!editing}
        footer={null}
        closable={false}
        maskClosable={false}
        keyboard={false}
        destroyOnClose
        width={680}
        rootClassName="applicant-modal"
      >
        {editing && (
          <div className="applicant-page">
            <ScholarshipForm
              key={editing.id}
              editing
              saving={updateState.isLoading}
              onSaved={() => setEditing(undefined)}
              initialValues={{
                ...editing,
                amount:
                  editing.amount == null ? undefined : Number(editing.amount),
                applicationDeadline: editing.applicationDeadline
                  ? dayjs(editing.applicationDeadline)
                  : null,
              }}
              onCancel={() => setEditing(undefined)}
              onSave={async (data) => {
                try {
                  await update({ id: editing.id, data }).unwrap();
                  message.success("Scholarship updated.");
                } catch (error) {
                  message.error(
                    "Could not save this scholarship. Your changes remain here.",
                  );
                  throw error;
                }
              }}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
