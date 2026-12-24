import { useState, type ReactNode } from 'react';
import { Alert, Button, message } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Award, ChevronRight, Download, FileText, GraduationCap } from 'lucide-react';
import {
  useGetStudentJourneyCollegeApplicationsQuery,
  useGetStudentJourneyDocumentsQuery,
  useGetStudentJourneyEssaysQuery,
  useGetStudentJourneyScholarshipApplicationsQuery,
  type CollegeApplication,
} from 'src/app/services/student-hub/studentJourneyReadonlyApi';
import type { StudentDocument } from 'src/app/services/student-hub/types';
import { SchoolDocumentReviewPanel } from './SchoolDocumentReviewPanel';
import { useGetSchoolDocumentReviewsQuery } from 'src/app/services/schoolDocumentReviewsApi';
import { useGetSchoolEssayReviewsQuery } from 'src/app/services/schoolEssayReviewsApi';
import { CounselorEssayReview, EssayReviewStatus } from './CounselorEssayReview';
import { StudentRecommendations } from './StudentRecommendations';
import { baseUrl } from 'src/app/services/api/const';
import { isCssProfile } from 'src/lib/studentDocumentCategory';
import { ACCESS_TOKEN } from 'src/constants/storage';
import { CcEmpty } from '../components/CcEmpty';
import { CcPill } from '../components/CcPill';
import { LoaderBlock } from 'src/components/loader';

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
      : query.isLoading ? <LoaderBlock minHeight={140} size={40} /> : children}
  </section>;
}

function awardValue(amount?: string | number | null, currency?: string) {
  const code = currency?.trim().toUpperCase();
  if (!code || !/^[A-Z]{3}$/.test(code) || amount == null || String(amount).trim() === '') return null;
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency: code, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(value);
}

function Deadline({ value }: { value?: string | null }) {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return <time dateTime={value}>Due {date(value)}</time>;
}

function ScholarshipList({ userId }: { userId: string }) {
  const scholarships = useGetStudentJourneyScholarshipApplicationsQuery(userId);
  const rows = scholarships.currentData?.data ?? [];
  return <MaterialCard title="Scholarship applications" query={scholarships}>
    {!rows.length && <CcEmpty title="No scholarships saved yet" icon={<Award size={20} />} />}
    {rows.map(row => {
      const details = [row.organization?.trim(), awardValue(row.amount, row.currency)].filter(Boolean).join(' · ');
      return <div key={row.id} className="cc-detail-row">
        <Award size={20} />
        <div className="cc-detail-copy">
          <strong>{row.scholarshipName?.trim() || 'Scholarship name unavailable'}</strong>
          {details && <span>{details}</span>}
        </div>
        <Deadline value={row.applicationDeadline} />
        {row.status && <CcPill variant={row.status === 'awarded' ? 'success' : 'neutral'}>{label(row.status)}</CcPill>}
      </div>;
    })}
  </MaterialCard>;
}

export function CollegeList({ userId, action }: {
  userId: string;
  action?: (row: CollegeApplication, school: string) => ReactNode;
}) {
  const colleges = useGetStudentJourneyCollegeApplicationsQuery(userId);
  const applications = colleges.currentData?.data ?? [];
  return <>
    <MaterialCard title="College list" query={colleges}>
      {applications.length === 0 && <CcEmpty title="No universities saved yet" icon={<GraduationCap size={20} />} />}
      {applications.map(row => (
        <div key={row.id} className="cc-detail-row">
          <GraduationCap size={20} />
          <div className="cc-detail-copy">
            <strong>{schoolName(row)}</strong>
            <span>{[row.program?.programName || row.major,
              row.degreeLevel === 'bachelor' ? 'Bachelor’s' : row.degreeLevel === 'master' ? 'Master’s' : null,
              row.intake?.trim(), row.category && label(row.category),
              row.applicationType && label(row.applicationType)].filter(Boolean).join(' · ')}</span>
          </div>
          <Deadline value={row.deadline} />
          <CcPill variant={row.status === 'accepted' ? 'success' : 'neutral'}>{label(row.status)}</CcPill>
          {action?.(row, schoolName(row))}
        </div>
      ))}
    </MaterialCard>
    <ScholarshipList userId={userId} />
  </>;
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

function FileRows({ userId, files, action }: { userId: string; files: StudentDocument[]; action?: (file: StudentDocument) => ReactNode }) {
  return <>{files.map(file => (
    <div className="cc-detail-row" key={file.id}>
      <FileText size={18} />
      <div className="cc-detail-copy">
        <strong>{file.fileName}</strong>
        <span>{documentLabel(file)} · {date(file.createdAt)}</span>
      </div>
      <div className="cc-document-actions">
        <DownloadFile userId={userId} id={file.id} kind="documents" name={file.fileName} />
        {file.documentType !== 'recommendation' && action?.(file)}
      </div>
    </div>
  ))}</>;
}

export function Documents({ userId, orgId, studentName }: { userId: string; orgId: string; studentName: string }) {
  const [params, setParams] = useSearchParams();
  const docs = useGetStudentJourneyDocumentsQuery(userId, { refetchOnMountOrArgChange: true });
  const reviews = useGetSchoolDocumentReviewsQuery({ orgId, userId });
  const files = docs.currentData?.data ?? [];
  const selected = files.find(f => f.id === params.get('documentId') && f.documentType !== 'recommendation');
  function select(id?: string) {
    const next = new URLSearchParams(params);
    if (id) next.set('documentId', id);
    else next.delete('documentId');
    setParams(next, { replace: true, preventScrollReset: true });
  }
  return <MaterialCard title="Uploaded documents" query={docs}>
    {reviews.isError && <Alert type="error" message="Couldn’t load school reviews"
      action={<Button onClick={() => reviews.refetch()}>Retry</Button>} />}
    {files.length === 0 ? <CcEmpty title="No documents uploaded" icon={<FileText size={20} />}
      text="The student’s CV, certificates, CSS Profile and other files will appear here." />
      : <FileRows userId={userId} files={files} action={file => {
        const current = reviews.currentData?.find(r => r.documentId === file.id && r.isCurrent);
        return <Button onClick={() => select(file.id)} disabled={!reviews.currentData || reviews.isError || docs.isFetching}>
          {current ? current.status === 'approved' ? 'Approved' : 'Revision requested' : 'Review'}
        </Button>;
      }} />}
    {selected && reviews.currentData && !reviews.isError && !docs.isFetching &&
      <SchoolDocumentReviewPanel key={selected.id + selected.updatedAt}
        file={selected} orgId={orgId} userId={userId} studentName={studentName}
        onClose={() => select()} reload={() => { docs.refetch(); reviews.refetch(); }}
        reviewHistory={reviews.currentData.filter(r => r.documentId === selected.id)}
        download={<DownloadFile userId={userId} id={selected.id} kind="documents" name={selected.fileName} />} />}
  </MaterialCard>;
}

export function Essays({ userId, orgId, studentName }: {
  userId: string;
  orgId: string;
  studentName: string;
}) {
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('essayId');
  const options = { refetchOnMountOrArgChange: true, pollingInterval: selectedId ? 30_000 : 0 };
  const essays = useGetStudentJourneyEssaysQuery(userId, options);
  const reviews = useGetSchoolEssayReviewsQuery({ orgId, userId }, options);
  const docs = useGetStudentJourneyDocumentsQuery(userId, { skip: !!selectedId });
  const history = reviews.isError ? [] : reviews.currentData ?? [];
  const all = essays.currentData?.data.essays ?? [];
  const selected = all.find(essay => essay.id === selectedId);
  const collegeId = selected?.collegeApplicationId;
  const colleges = useGetStudentJourneyCollegeApplicationsQuery(userId, { skip: !collegeId });
  const college = colleges.currentData?.data.find(row => row.id === collegeId);

  function openEssay(id?: string) {
    const next = new URLSearchParams(params);
    next.set('tab', 'essays');
    if (id) next.set('essayId', id);
    else next.delete('essayId');
    setParams(next, { preventScrollReset: true });
  }

  function refresh() {
    void essays.refetch();
    void reviews.refetch();
  }

  const requestId = params.get('recommendationId');
  const requests = <StudentRecommendations orgId={orgId} userId={userId} selectedId={requestId} onSelect={id => {
    const next = new URLSearchParams(params);
    next.set('tab', 'essays');
    next.delete('essayId');
    if (id) next.set('recommendationId', id);
    else next.delete('recommendationId');
    setParams(next, { preventScrollReset: true });
  }} />;
  if (requestId) return requests;

  const warning = reviews.isError && <Alert type="warning"
    message="Couldn’t load school review history. Feedback is temporarily unavailable."
    action={<Button size="small" onClick={refresh}>Try again</Button>} />;

  if (selectedId) return <>
    <button type="button" className="cc-detail-link" onClick={() => openEssay()}>
      <ArrowLeft size={15} /> All essays
    </button>
    {warning}
    {essays.isError ? <CcEmpty tone="danger" title="Couldn’t load this essay"
      action={<Button onClick={refresh}>Try again</Button>} />
      : !essays.currentData ? <LoaderBlock minHeight={160} />
      : !selected ? <CcEmpty title="This essay is unavailable" />
      : <CounselorEssayReview key={selected.id} orgId={orgId} userId={userId} studentName={studentName}
          essay={selected} reviews={history.filter(review => review.essayId === selected.id)}
          reviewAvailable={!!reviews.currentData && !reviews.isError}
          refreshing={reviews.isFetching || essays.isFetching} refresh={refresh}
          college={college && [schoolName(college), college.major || college.program?.programName].filter(Boolean).join(' · ')}
          deadline={college?.deadline}
          download={selected.fileName && <DownloadFile userId={userId} kind="essays" name={selected.fileName} id={selected.id} />} />}
  </>;

  const letters = docs.currentData?.data.filter(d => d.documentType === 'recommendation') ?? [];
  const groups = [
    { name: 'Personal statement', rows: all.filter(e => e.essayType === 'personal_statement') },
    { name: 'Supplemental essays', rows: all.filter(e => e.essayType !== 'personal_statement' && e.essayType !== 'scholarship' && e.essayType !== 'other') },
    { name: 'Other essays', rows: all.filter(e => e.essayType === 'scholarship' || e.essayType === 'other') },
  ];
  return <>
    {warning}
    <MaterialCard title="Essays" query={essays}>
      {groups.filter(g => g.name !== 'Other essays' || g.rows.length).map(({ name, rows }) => (
        <details className="cc-essay-group" key={name} open={rows.length > 0}>
          <summary>{name} <CcPill>{rows.length}</CcPill></summary>
          {!rows.length && <p>No drafts in this category.</p>}
          {rows.map(essay => (
            <button key={essay.id} type="button" className="cc-detail-row" onClick={() => openEssay(essay.id)}>
              <FileText size={18} />
              <span className="cc-detail-copy">
                <strong>{essay.title || name}</strong>
                <span>{label(essay.status)} · {essay.wordCount} words · Updated {date(essay.updatedAt)}</span>
              </span>
              {reviews.currentData && !reviews.isError && <EssayReviewStatus essay={essay}
                latest={history.find(review => review.essayId === essay.id)} />}
              <ChevronRight size={16} />
            </button>
          ))}
        </details>
      ))}
    </MaterialCard>
    {requests}
    <MaterialCard title="Uploaded recommendation letters" query={docs}>
      {letters.length ? <FileRows userId={userId} files={letters} /> :
        <CcEmpty title="No letters uploaded" icon={<FileText size={20} />} />}
    </MaterialCard>
  </>;
}
