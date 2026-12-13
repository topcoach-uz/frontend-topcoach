import { useMemo, useState } from "react";
import { Search } from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  Grid,
  Input,
  Spin,
  Table,
  Tabs,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";

import { useNavigate, useSearchParams } from "react-router-dom";
import ReviewsPage from "./ReviewsPage";
import MentorReports from "../components/MentorReports";
import { isAccessDenied } from "../programCapabilities";
import { rosterHoursLabel } from "../rosterDisplay";
import { useReviewCounts } from "../components/reviews/reviewCounts";
import {
  useGetMentorRosterQuery,
  useGetMentorTasksQuery,
  type MentorRosterProgram,
} from "src/app/services/fullSupportApi";
import {
  programNames,
  roleNames,
} from "src/pages/student-hub/my-programs/programModel";
import type { ProgramKey } from "src/app/services/studentProgramsApi";
import { McPill } from "../components/McPill";
import { useMentorBookings, useMentorMentees } from "../sessionSources";
import { avatarStyleForId, formatDateTime, initialsFromName } from "../utils";

const { Text } = Typography;

/** Row model unifying Full Support roster students and 1:1 platform mentees. */
type ConsoleStudent = {
  id: string;
  name: string;
  initials: string;
  used: number;
  allocated: number;
  scheduledHours?: number;
  sessionsCount: number;
  isProgramStudent: boolean;
  completedSessionsCount?: number;
  allocationKnown?: boolean;
  usageKnown?: boolean;
  /** What the mentor is assigned for: program + roles (empty for 1:1 mentees). */
  programs: MentorRosterProgram[];
  hasLegacyFullSupport: boolean;
};

const programLabel = (program: string) =>
  programNames[program as ProgramKey] ?? program;
const roleLabel = (role: string) => roleNames[role] ?? role;

export default function MentorConsoleStudentsPage() {
  const navigate = useNavigate();
  const compact = !Grid.useBreakpoint().lg;
  const [params, setParams] = useSearchParams();
  const activeTab = ["reviews", "reports"].includes(params.get("tab") ?? "")
    ? params.get("tab")!
    : "students";
  const { total: pendingReviews } = useReviewCounts();
  const [q, setQ] = useState("");

  const { currentData: data, error: rosterError, isLoading, isError } = useGetMentorRosterQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const { mentees, isLoading: menteesLoading } = useMentorMentees();

  // Full Support roster first (richer record); then 1:1 mentees the mentor
  // isn't formally assigned to, deduped against the roster.
  const rows = useMemo<ConsoleStudent[]>(() => {
    const fs: ConsoleStudent[] = (isAccessDenied(rosterError) ? [] : data?.data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      initials: r.initials,
      used: r.used,
      scheduledHours: r.scheduledHours,
      allocated: r.allocated,
      sessionsCount: r.sessionsCount,
      isProgramStudent: true,
      completedSessionsCount: r.completedSessionsCount,
      allocationKnown: r.allocationKnown,
      usageKnown: r.usageKnown,
      programs: r.programs ?? [],
      hasLegacyFullSupport:
        r.hasLegacyFullSupport ?? !r.programs?.length,
    }));
    const fsIds = new Set(fs.map((r) => r.id));
    const oneOnOne: ConsoleStudent[] = mentees
      .filter((m) => !fsIds.has(m.id))
      .map((m) => ({
        id: m.id,
        name: m.name,
        initials: initialsFromName(m.name),
        used: 0,
        allocated: 0,
        sessionsCount: m.sessionsCount,
        isProgramStudent: false,
        programs: [],
        hasLegacyFullSupport: false,
      }));
    return [...fs, ...oneOnOne];
  }, [data?.data, mentees, rosterError]);

  // Answer "who needs me?" from the list itself — next session + attention.
  const { bookings } = useMentorBookings(null, { includeFullSupport: true });
  const { data: tasksRes } = useGetMentorTasksQuery();

  const nextSessionByStudent = useMemo(() => {
    const map = new Map<string, string>();
    bookings
      .filter((b) => b.status === "upcoming" && b.studentUserId)
      .sort(
        (a, b) =>
          new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime(),
      )
      .forEach((b) => {
        if (!map.has(b.studentUserId!)) map.set(b.studentUserId!, b.dateTime);
      });
    return map;
  }, [bookings]);

  const reportsDueByStudent = useMemo(() => {
    const map = new Map<string, number>();
    bookings.forEach((b) => {
      if (b.status === "report-due" && b.studentUserId) {
        map.set(b.studentUserId, (map.get(b.studentUserId) ?? 0) + 1);
      }
    });
    return map;
  }, [bookings]);

  const awaitingReviewByStudent = useMemo(() => {
    const map = new Map<string, number>();
    (tasksRes?.data ?? []).forEach((t) => {
      const awaiting =
        !t.hasFeedback &&
        (t.submissionText || (t.submissionFileUrls?.length ?? 0) > 0);
      if (awaiting && t.studentUserId) {
        map.set(t.studentUserId, (map.get(t.studentUserId) ?? 0) + 1);
      }
    });
    return map;
  }, [tasksRes?.data]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(s));
  }, [q, rows]);

  const student = (row: ConsoleStudent) => (
    <div className="mc-user-cell">
      <div className="mc-avatar" style={avatarStyleForId(row.id)}>
        {initialsFromName(row.name)}
      </div>
      <div className="mc-user-cell-text">
        <div className="mc-user-cell-name">{row.name}</div>
        {!compact && <div className="mc-user-cell-email">{row.initials}</div>}
      </div>
    </div>
  );

  const assignment = (row: ConsoleStudent) => {
    if (!row.isProgramStudent)
      return <McPill variant="info">1:1 mentee</McPill>;
    return (
      <div className="mc-assignment">
        {row.programs.map((p) => {
          const program = p.name || programLabel(p.program);
          // Skip a role that only repeats the program ("Research · Research").
          const roles = p.roles.map(roleLabel).filter((r) => r !== program);
          return (
            <div key={p.enrollmentId} className="mc-assignment-item">
              <McPill variant="accent">{program}</McPill>
              {roles.length > 0 && (
                <span className="mc-assignment-roles">
                  {roles.join(" · ")}
                </span>
              )}
            </div>
          );
        })}
        {row.hasLegacyFullSupport && (
          <div className="mc-assignment-item">
            <McPill variant="accent">Full Support</McPill>
            <span className="mc-assignment-roles">All areas</span>
          </div>
        )}
      </div>
    );
  };

  const openButton = (row: ConsoleStudent) => (
    <Button
      size="small"
      type="primary"
      ghost
      onClick={() => navigate(`/mentor/students/${row.id}`)}
      style={{
        borderColor: "var(--mc-accent)",
        color: "var(--mc-accent)",
      }}
    >
      Open
    </Button>
  );

  // The same table handles filtering and pagination in both orientations.
  const compactColumns: ColumnsType<ConsoleStudent> = [{
    key: "student",
    render: (_, row) => (
      <div className="mc-roster-entry">
        <div className="mc-roster-entry-head">
          {student(row)}
          {openButton(row)}
        </div>
        {assignment(row)}
        <dl className="mc-roster-entry-details">
          {row.isProgramStudent && (
            <div>
              <dt>Lesson hours</dt>
              <dd>{rosterHoursLabel(row)}</dd>
            </div>
          )}
          <div>
            <dt>Sessions</dt>
            <dd>
              {row.sessionsCount} total
              {row.completedSessionsCount != null && ` · ${row.completedSessionsCount} completed`}
            </dd>
          </div>
        </dl>
      </div>
    ),
  }];

  const columns: ColumnsType<ConsoleStudent> = [
    {
      title: "Student",
      key: "name",
      render: (_, row) => student(row),
    },
    {
      title: "Assigned for",
      key: "type",
      width: 240,
      render: (_, row) => assignment(row),
    },
    {
      title: "Next session",
      key: "next",
      width: 170,
      responsive: ["xl"],
      render: (_, row) => {
        const next = nextSessionByStudent.get(row.id);
        return next ? (
          <Text style={{ color: "var(--mc-text)", fontSize: 13 }}>
            {formatDateTime(next)}
          </Text>
        ) : (
          <Text style={{ color: "var(--mc-text-muted)", fontSize: 13 }}>—</Text>
        );
      },
    },
    {
      title: "Lesson hours",
      key: "hours",
      width: 180,
      render: (_, row) =>
        row.isProgramStudent ? (
          <div
            aria-label={rosterHoursLabel(row)}
            style={{ wordBreak: "normal" }}
          >
            <div>
              {row.usageKnown === false
                ? row.used > 0
                  ? `${row.used}h+ recorded`
                  : "Time not recorded"
                : `${row.used}h used`}
            </div>
            <Text
              style={{ color: "var(--mc-text-muted)", wordBreak: "normal" }}
            >
              {row.allocationKnown === false
                ? "Allocation unknown"
                : `${row.allocated}h allocated`}
            </Text>
          </div>
        ) : (
          <Text style={{ color: "var(--mc-text-muted)" }}>—</Text>
        ),
    },
    {
      title: "Sessions",
      dataIndex: "sessionsCount",
      key: "sessionsCount",
      width: 100,
      render: (_, row) => (
        <div>
          {row.sessionsCount} total
          {row.completedSessionsCount != null && (
            <div style={{ color: "var(--mc-text-muted)" }}>
              {row.completedSessionsCount} completed
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Attention",
      key: "attention",
      width: 150,
      responsive: ["xl"],
      render: (_, row) => {
        const due = reportsDueByStudent.get(row.id) ?? 0;
        const review = awaitingReviewByStudent.get(row.id) ?? 0;
        if (due > 0) {
          return (
            <McPill variant="danger">
              {due} report{due === 1 ? "" : "s"} due
            </McPill>
          );
        }
        if (review > 0) {
          return <McPill variant="warning">{review} to review</McPill>;
        }
        return <McPill variant="success">Caught up</McPill>;
      },
    },
    {
      title: "",
      key: "actions",
      width: 80,
      fixed: "right",
      render: (_, row) => openButton(row),
    },
  ];

  return (
    <div>
      <div className="mc-page-head mc-page-head--ruled">
        <div className="mc-page-eyebrow">
          Mentor <span className="mc-page-eyebrow-accent">· Mentorship</span>
        </div>
        <h1 className="mc-page-title">Students</h1>
        <p className="mc-page-lead">
          Your assigned students across mentorship programs. Open a workspace to
          view sessions, historical reports, tasks and messages.
        </p>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={(tab) =>
          setParams((current) => {
            if (tab === "reviews" || tab === "reports") current.set("tab", tab);
            else {
              current.delete("tab");
              current.delete("type");
            }
            return current;
          })
        }
        items={[
          { key: "students", label: "All students" },
          {
            key: "reviews",
            label:
              pendingReviews > 0 ? `Reviews (${pendingReviews})` : "Reviews",
          },
          { key: "reports", label: "Reports" },
        ]}
      />
      {activeTab === "reviews" ? (
        <ReviewsPage embedded />
      ) : activeTab === "reports" ? (
        <MentorReports />
      ) : (
        <Card bordered={false} className="mc-panel">
          <div style={{ marginBottom: 12 }}>
            <Input
              size="large"
              allowClear
              prefix={<Search size={16} aria-hidden className="tc-search-icon" />}
              placeholder="Search by name"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              style={{ maxWidth: 360 }}
            />
          </div>

          {isError && (
            <Alert
              type="error"
              showIcon
              message="Failed to load your roster"
              description="Retry shortly."
              style={{ marginBottom: 12 }}
            />
          )}

          {isLoading || menteesLoading ? (
            <div
              style={{ display: "flex", justifyContent: "center", padding: 40 }}
            >
              <Spin size="large" />
            </div>
          ) : filtered.length === 0 ? (
            <Alert
              type="info"
              showIcon
              message="No students yet"
              description={
                rows.length === 0
                  ? "Students appear here once you have a 1:1 session booked or an admin assigns you Full Support students."
                  : "Try clearing the search."
              }
            />
          ) : (
            <Table<ConsoleStudent>
              rowKey="id"
              className="mc-student-roster"
              columns={compact ? compactColumns : columns}
              showHeader={!compact}
              tableLayout={compact ? "fixed" : undefined}
              dataSource={filtered}
              pagination={{ pageSize: 20, simple: compact, hideOnSinglePage: compact }}
              size="middle"
            />
          )}
        </Card>
      )}
    </div>
  );
}
