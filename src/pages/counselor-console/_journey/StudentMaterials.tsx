import { useState, type ReactNode } from 'react';
import { Button, Modal, Skeleton, message } from 'antd';
import { ChevronRight, Download, FileText, GraduationCap } from 'lucide-react';
import {
  useGetStudentJourneyCollegeApplicationsQuery,
  useGetStudentJourneyDocumentsQuery,
  useGetStudentJourneyEssaysQuery,
  type CollegeApplication,
} from 'src/app/services/student-hub/studentJourneyReadonlyApi';
import type { StudentDocument, StudentEssay } from 'src/app/services/student-hub/types';
import { baseUrl } from 'src/app/services/api/const';
import { isCssProfile } from 'src/lib/studentDocumentCategory';
import { ACCESS_TOKEN } from 'src/constants/storage';
import { CcEmpty } from '../components/CcEmpty';
import { CcPill } from '../components/CcPill';

const label = (s: string) => s.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase());
const date = (value: string) => new Date(value).toLocaleDateString('en', { dateStyle: 'medium' });

function schoolName(row: CollegeApplication) {
  const name = row.university?.name;
  if (row.universityName?.trim()) return row.universityName;
  const names = typeof name === 'string' ? [name] : [name?.en, name?.uz, name?.ru, name?.kk];
  return names.find(n => n && n !== 'empty') || 'University name unavailable';
}

function MaterialCard({ title, children, query }: {
  title: string;
  query: { isError: boolean; isLoading: boolean; refetch: () => unknown };
  children: ReactNode;
}) {
  return <section className="cc-profile-card">
    <div className="cc-profile-card-head"><h2 className="cc-profile-card-title">{title}</h2></div>
    {query.isError ? <CcEmpty title="Couldn’t load this section" tone="danger"
      action={<Button onClick={() => query.refetch()}>Try again</Button>} />
      : query.isLoading ? <Skeleton active paragraph={{ rows: 3 }} /> : children}
  </section>;
}

export function CollegeList({ userId }: { userId: string }) {
  const colleges = useGetStudentJourneyCollegeApplicationsQuery(userId);
  const applications = colleges.currentData?.data ?? [];
  return <MaterialCard title="College list" query={colleges}>
    {applications.length === 0 && <CcEmpty title="No universities saved yet" icon={<GraduationCap size={20} />} />}
    {applications.map(row => (
      <div key={row.id} className="cc-detail-row">
        <GraduationCap size={20} />
        <div className="cc-detail-copy">
          <strong>{schoolName(row)}</strong>
          <span>{[row.program?.programName || row.major, row.category && label(row.category),
            row.applicationType && label(row.applicationType)].filter(Boolean).join(' · ')}</span>
        </div>
        {row.deadline && <time dateTime={row.deadline}>Due {date(row.deadline)}</time>}
        <CcPill variant={row.status === 'accepted' ? 'success' : 'neutral'}>{label(row.status)}</CcPill>
      </div>
    ))}
  </MaterialCard>;
}

function DownloadFile({ userId, id, kind, name }: {
  userId: string; id: string; kind: 'essays' | 'documents'; name: string;
}) {
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const token = localStorage.getItem(ACCESS_TOKEN);
      const response = await fetch(
        `${baseUrl}/student-journey/${encodeURIComponent(userId)}/${kind}/${encodeURIComponent(id)}/download`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!response.ok) throw new Error('Download failed');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      message.error('Could not download this file. Check your access and try again.');
    } finally {
      setBusy(false);
    }
  }
  return <Button icon={<Download size={15} />} loading={busy} aria-label={`Download ${name}`} onClick={download}>
    Download
  </Button>;
}

function documentLabel(file: StudentDocument) {
  if (file.documentType === 'resume') return 'CV / résumé';
  if (file.documentType === 'recommendation') return 'Recommendation letter';
  if (isCssProfile(file)) return 'CSS Profile';
  return label(file.documentType);
}

function FileRows({ userId, files }: { userId: string; files: StudentDocument[] }) {
  return <>{files.map(file => (
    <div className="cc-detail-row" key={file.id}>
      <FileText size={18} />
      <div className="cc-detail-copy">
        <strong>{file.fileName}</strong>
        <span>{documentLabel(file)} · {date(file.createdAt)}</span>
      </div>
      <DownloadFile userId={userId} id={file.id} kind="documents" name={file.fileName} />
    </div>
  ))}</>;
}

export function Documents({ userId }: { userId: string }) {
  const docs = useGetStudentJourneyDocumentsQuery(userId);
  const files = docs.currentData?.data ?? [];
  return <MaterialCard title="Uploaded documents" query={docs}>
    {files.length === 0 ? <CcEmpty title="No documents uploaded" icon={<FileText size={20} />}
      text="The student’s CV, certificates, CSS Profile and other files will appear here." />
      : <FileRows userId={userId} files={files} />}
  </MaterialCard>;
}

export function Essays({ userId }: { userId: string }) {
  const essays = useGetStudentJourneyEssaysQuery(userId);
  const docs = useGetStudentJourneyDocumentsQuery(userId);
  const [selected, setSelected] = useState<StudentEssay | null>(null);
  const all = essays.currentData?.data.essays ?? [];
  const letters = docs.currentData?.data.filter(d => d.documentType === 'recommendation') ?? [];
  const groups = [
    { name: 'Personal statement', rows: all.filter(e => e.essayType === 'personal_statement') },
    { name: 'Supplemental essays', rows: all.filter(e => e.essayType !== 'personal_statement' && e.essayType !== 'scholarship' && e.essayType !== 'other') },
    { name: 'Other essays', rows: all.filter(e => e.essayType === 'scholarship' || e.essayType === 'other') },
  ];
  return <>
    <MaterialCard title="Essays" query={essays}>
      {groups.filter(g => g.name !== 'Other essays' || g.rows.length).map(({ name, rows }) => (
        <details className="cc-essay-group" key={name} open={rows.length > 0}>
          <summary>{name} <CcPill>{rows.length}</CcPill></summary>
          {!rows.length && <p>No drafts in this category.</p>}
          {rows.map(essay => (
            <button key={essay.id} type="button" className="cc-detail-row" onClick={() => setSelected(essay)}>
              <FileText size={18} />
              <span className="cc-detail-copy">
                <strong>{essay.title || name}</strong>
                <span>{essay.wordCount} words · Updated {date(essay.updatedAt)}</span>
              </span>
              <CcPill variant={['final','submitted'].includes(essay.status) ? 'success' : 'neutral'}>{label(essay.status)}</CcPill>
              <ChevronRight size={16} />
            </button>
          ))}
        </details>
      ))}
    </MaterialCard>
    <MaterialCard title="Recommendation letters" query={docs}>
      {letters.length ? <FileRows userId={userId} files={letters} /> :
        <CcEmpty title="No letters uploaded" icon={<FileText size={20} />} />}
    </MaterialCard>
    <Modal open={!!selected} title={selected?.title || 'Essay'} width={720} onCancel={() => setSelected(null)}
      footer={null} className="cc-essay-modal">
      {selected && <>
        {selected.prompt && <blockquote>{selected.prompt}</blockquote>}
        <p>{selected.content || (!selected.fileName && 'No draft text yet.')}</p>
        {selected.fileName && <DownloadFile userId={userId} kind="essays" name={selected.fileName} id={selected.id} />}
      </>}
    </Modal>
  </>;
}
