import { useState } from 'react';
import { Alert, Button, message } from 'antd';
import { schoolLabel, usesSchoolAliases } from 'src/lib/schoolDisplay';
import { withoutDemoPrefix } from 'src/lib/walkthroughLabels';
import { Download } from 'lucide-react';
import { useGetStudentIeltsDetailQuery, useGetStudentProgramsQuery } from 'src/app/services/counselorConsoleApi';
import { useGetCounselorMeetingsQuery } from 'src/app/services/orgMeetingsApi';
import { confirmedSlot, splitMeetings } from 'src/lib/orgMeetings';
import {
  useGetStudentLearningActivityQuery,
  useGetStudentJourneyTasksQuery,
  useGetStudentJourneyDashboardQuery,
} from 'src/app/services/student-hub/studentJourneyReadonlyApi';
import { languages, progressReport, type Language, type ReportNotes } from './progressReport';
import './StudentReport.scss';
import { LoaderBlock } from 'src/components/loader';

interface Props {
  orgId: string;
  userId: string;
  school: string;
  studentName: string;
  demoLabels?: 'visible' | 'hidden';
}

export default function StudentReport(props: Props) {
  return <ReportForm key={props.orgId + '/' + props.userId} {...props} />;
}

function ReportForm({ orgId, userId, school, studentName, demoLabels }: Props) {
  const [notes, setNotes] = useState<ReportNotes>({});
  const [lang, setLang] = useState<Language>('en');
  const [saving, setSaving] = useState(false);
  const refresh = { refetchOnMountOrArgChange: 30 };
  const dashboard = useGetStudentJourneyDashboardQuery(userId, refresh);
  const programs = useGetStudentProgramsQuery({ orgId, userId }, refresh);
  const ielts = useGetStudentIeltsDetailQuery({ orgId, userId }, refresh);
  const tasks = useGetStudentJourneyTasksQuery(userId, refresh);
  const activity = useGetStudentLearningActivityQuery(userId, refresh);
  const meetings = useGetCounselorMeetingsQuery({ orgId, userId }, refresh);
  const queries = [dashboard, programs, ielts, tasks, activity];
  const failed = [...queries, meetings].filter(q => q.isError);
  if (failed.length) {
    return <Alert type="error" message="Some progress data could not load. Retry before downloading the report."
      action={<Button onClick={() => failed.forEach(q => q.refetch())}>Try again</Button>} />;
  }

  const data = dashboard.currentData?.data;
  if (queries.some(q => q.isFetching) || !data || !programs.currentData || !tasks.currentData ||
    !activity.currentData || !ielts.currentData || !meetings.currentData) return <LoaderBlock minHeight={360} />;

  // Only counts belong in the family report. A confirmed slot is not attendance.
  const generatedAt = new Date();
  const scoped = meetings.currentData.filter(m =>
    m.orgId === orgId && m.studentUserId === userId && m.counselorUserId);
  const { pending, upcoming } = splitMeetings(scoped, generatedAt.getTime());
  const confirmed = upcoming.filter(m => {
    const slot = confirmedSlot(m);
    return slot && Date.parse(slot.startsAt) > generatedAt.getTime();
  });
  const aliases = usesSchoolAliases(userId);
  const sample = { en: 'Fictional sample data', ru: aliases ? 'Вымышленные данные' : 'Демонстрационные данные', uz: 'Namunaviy ma’lumotlar' };
  const report = progressReport({
    student: demoLabels === 'visible' ? studentName + ' · ' + sample[lang] : studentName,
    school: aliases ? schoolLabel(school) : school,
    generatedAt,
    schoolMeetings: scoped.length ? { confirmed: confirmed.length, pending: pending.length } : undefined,
    scholarships: data.stats.totalScholarships,
    notes,
    profile: data.profile?.completionPercentage ?? null,
    colleges: data.stats.totalApplications,
    submitted: data.stats.submittedApplications,
    essays: data.stats.totalEssays,
    finalized: data.stats.finalizedEssays,
    documents: data.stats.totalDocuments,
    programs: programs.currentData,
    tasks: tasks.currentData.data.map(({ task, status }) => ({
      task: demoLabels === 'hidden' ? withoutDemoPrefix(task) : task,
      status,
    })),
    activity: activity.currentData.data,
    ielts: ielts.currentData.skills,
  }, lang);

  const written = report.notes.fields.filter(field => field.text).length;

  async function download() {
    setSaving(true);
    try {
      const { downloadReport } = await import('./reportPdf');
      await downloadReport(report);
      setNotes({});
    } catch {
      message.error('The PDF could not be created. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="cc-profile-card cc-student-report" lang={lang}>
    <div className="cc-report-toolbar">
      <div>
        <h2 className="cc-profile-card-title">{report.title}</h2>
        <p>{report.student} · {report.date}</p>
      </div>
      <div className="cc-detail-switch" role="group" aria-label={report.languageLabel}>
        {(Object.keys(languages) as Language[]).map(key =>
          <button key={key} lang={key} type="button" disabled={saving} onClick={() => setLang(key)}
            aria-pressed={lang === key}>{languages[key]}</button>)}
      </div>
      <Button className="cc-profile-action-btn" type="primary" icon={<Download size={16} />}
        loading={saving} onClick={download}>{report.download}</Button>
    </div>
    <details className="cc-report-notes">
      <summary>{report.notes.title} · {written ? written + ' / 3' : report.notes.optional}</summary>
      <p id="cc-report-guidance">{report.notes.hint}</p>
      <div>
        {report.notes.fields.map(({ key, label }) => (
          <label key={key}>
            {label}
            <textarea value={notes[key] ?? ''} rows={3} maxLength={800}
              disabled={saving} autoComplete="off" aria-describedby="cc-report-guidance"
              onChange={event => {
                const text = event.currentTarget.value;
                setNotes(previous => ({ ...previous, [key]: text }));
              }} />
          </label>
        ))}
      </div>
    </details>
    {report.tables.map(table => (
      <table key={table.title}>
        <caption>{table.title}</caption>
        <thead><tr>{table.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{table.rows.map(([name, ...values], index) =>
          <tr key={index}><th scope="row">{name}</th>{values.map((value, i) => <td key={i}>{value}</td>)}</tr>
        )}</tbody>
      </table>
    ))}
  </section>;
}
