import { useGetMySchoolDocumentReviewsQuery } from "src/app/services/schoolDocumentReviewsApi";
import { useSchoolSupportOnly } from "src/hooks/useSchoolSupport";
import { useTypedSelector } from "src/app/store";
import { schoolLabelFor } from "./schoolTaskLabels";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Form, Input, Modal, Popconfirm, Upload, message } from "antd";
import type { UploadFile } from "antd";
import { Download, FileText, UploadCloud } from "lucide-react";
import { LoaderBlock } from "src/components/loader";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import "src/pages/learning/components/pdfWorker";
import {
  useDownloadDocumentMutation,
  useDownloadDocumentVersionMutation,
  useGetDocumentQuery,
  useGetDocumentReviewQuery,
  useGetDocumentVersionsQuery,
  useUpdateDocumentAccessMutation,
  useUploadDocumentVersionMutation,
  useReviewDocumentWithAiMutation,
} from "src/app/services/student-hub/documentManagementApi";
import { ApplicantPage, Breadcrumb, QueryState, displayDate } from "./ApplicantPage";
import { DocumentReviewDecision } from "./DocumentReviewDecision";
import { useGetEligibleEssayMentorsQuery } from "src/app/services/student-hub/essayReviewApi";
import { useSegmentThumb, SegmentThumb } from 'src/components/student-hub/ui/SegmentThumb';

type PreviewKind = "pdf" | "image" | "docx" | "doc" | "none";
const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif"];
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Stored MIME types are not always reliable (some uploads arrive as
// application/octet-stream), so fall back to the file extension.
const getPreviewKind = (mimeType = "", fileName = ""): PreviewKind => {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (mimeType === "application/pdf" || extension === "pdf") return "pdf";
  if (mimeType.startsWith("image/") || IMAGE_EXTENSIONS.includes(extension)) return "image";
  if (mimeType === DOCX_MIME || extension === "docx") return "docx";
  if (mimeType === "application/msword" || extension === "doc") return "doc";
  return "none";
};

const saveBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
};

export default function ApplicantDocumentReviewPage() {
  const { documentId = "" } = useParams();
  const [params] = useSearchParams();
  const userId = useTypedSelector(state => state.auth.profile?.id);
  const label = schoolLabelFor(userId);
  const schoolOnly = useSchoolSupportOnly(!!userId);
  const school = useGetMySchoolDocumentReviewsQuery(undefined, { skip: !userId, refetchOnMountOrArgChange: true });
  const decisions = (school.isError ? [] : school.currentData ?? []).filter(row =>
    row.studentUserId === userId && row.documentId === documentId);
  const documentQuery = useGetDocumentQuery(documentId, { skip: !documentId });
  const reviewQuery = useGetDocumentReviewQuery(documentId, { skip: !documentId, pollingInterval: 10000 });
  const versionsQuery = useGetDocumentVersionsQuery(documentId, { skip: !documentId });
  const [download] = useDownloadDocumentMutation();
  const [downloadVersion] = useDownloadDocumentVersionMutation();
  const [uploadVersion, uploadState] = useUploadDocumentVersionMutation();
  const [updateAccess, accessState] = useUpdateDocumentAccessMutation();
  const [reviewWithAi, aiState] = useReviewDocumentWithAiMutation();
  const [reviewText, setReviewText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const { data: eligibleMentors = [], isError: mentorCheckError, refetch: refetchMentors } = useGetEligibleEssayMentorsQuery(undefined, { refetchOnMountOrArgChange: true });
  const hasAssignedMentor = eligibleMentors.some((mentor) => mentor.source === "full_support");
  const [tab, setTab] = useState<"preview" | "feedback" | "versions" | "ai helper">(params.get('feedback') === 'counselor' ? 'feedback' : params.get('helper') === 'ai' ? 'ai helper' : 'preview');
  const tabsThumb = useSegmentThumb<HTMLDivElement>(tab);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [previewError, setPreviewError] = useState(false);
  const [pdfPages, setPdfPages] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfWidth, setPdfWidth] = useState(720);
  const pdfContainerRef = useRef<HTMLDivElement>(null);
  const docxContainerRef = useRef<HTMLDivElement>(null);
  const [docxBlob, setDocxBlob] = useState<Blob>();
  const [modalOpen, setModalOpen] = useState(false);
  const [file, setFile] = useState<File>();
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [form] = Form.useForm<{ changeSummary?: string }>();
  const record = documentQuery.data?.data;
  const previewKind = getPreviewKind(record?.mimeType, record?.fileName);
  const review = reviewQuery.data?.data;
  const reviewerAccess = review?.reviewerAccess ?? record?.reviewerAccess ?? false;
  // Keep previous decisions and comments available when the student's assignment changes.
  const showMentorAccess = !schoolOnly || hasAssignedMentor || reviewerAccess;
  const showDecision = showMentorAccess || review?.status === "approved" || review?.status === "needs_revision";
  const showMentorFeedback = showMentorAccess || !!review?.feedback.length;
  useEffect(() => { setReviewText(''); aiState.reset(); }, [record?.id, record?.updatedAt]);

  const extractText = async () => {
    if (!record) return;
    setExtracting(true);
    try {
      const blob = await download(record.id).unwrap();
      if (blob.size > 10 * 1024 * 1024) throw new Error('File too large');
      if (record.mimeType === 'text/plain') setReviewText((await blob.text()).slice(0, 30000));
      else if (record.mimeType === 'application/pdf') {
        const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
        try {
          const pages: string[] = [];
          for (let page = 1; page <= Math.min(pdf.numPages, 20); page++) {
            const content = await (await pdf.getPage(page)).getTextContent();
            pages.push(content.items.map(item => 'str' in item ? item.str : '').join(' '));
          }
          setReviewText(pages.join('\n').slice(0, 30000));
          message.info('Check the extracted text before review. Up to 20 pages and 30,000 characters are included.');
        } finally { await pdf.destroy(); }
      } else message.info('Paste the text you want reviewed. Automatic extraction supports text PDFs and TXT files.');
    } catch { message.error('Could not extract text. Paste the relevant text instead; scanned PDFs need OCR.'); }
    finally { setExtracting(false); }
  };

  useEffect(() => {
    const container = pdfContainerRef.current;
    if (!container || !previewUrl || previewKind !== "pdf") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setPdfWidth(Math.max(1, Math.floor(entry.contentRect.width)));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [previewUrl, previewKind, tab]);

  useEffect(() => {
    if (!record || tab !== "preview" || !["pdf", "image", "docx"].includes(previewKind)) return;
    let live = true;
    let url: string | undefined;
    setPreviewError(false);
    setPdfPage(1);
    setPdfPages(0);
    download(record.id).unwrap().then(async (blob) => {
      if (!live) return;
      if (!blob.size || (previewKind === "pdf" && !(await blob.slice(0, 5).text()).startsWith("%PDF-"))) {
        throw new Error("The stored file cannot be previewed.");
      }
      if (previewKind === "docx") {
        setDocxBlob(blob);
        return;
      }
      url = URL.createObjectURL(blob);
      setPreviewUrl(url);
    }).catch(() => { if (live) setPreviewError(true); });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
      setPreviewUrl(undefined);
      setDocxBlob(undefined);
    };
  }, [record?.id, record?.updatedAt, previewKind, tab]);

  // docx-preview is loaded on demand so other pages don't pay for it.
  useEffect(() => {
    const container = docxContainerRef.current;
    if (!docxBlob || !container) return;
    let live = true;
    container.innerHTML = "";
    import("docx-preview")
      .then(({ renderAsync }) => renderAsync(docxBlob, container, undefined, {
        className: "applicant-docx",
        inWrapper: true,
        ignoreLastRenderedPageBreak: true,
      }))
      .catch(() => { if (live) setPreviewError(true); });
    return () => {
      live = false;
      container.innerHTML = "";
    };
  }, [docxBlob]);

  const getCurrent = async () => {
    if (!record) return;
    try { saveBlob(await download(record.id).unwrap(), record.fileName); }
    catch { message.error("Could not download this document."); }
  };
  const getVersion = async (id: string, fileName: string) => {
    try { saveBlob(await downloadVersion({ id: documentId, versionId: id }).unwrap(), fileName); }
    catch { message.error("Could not download this version."); }
  };
  const submitVersion = async ({ changeSummary }: { changeSummary?: string }) => {
    if (!file) { message.error("Choose a file for the new version."); return; }
    const body = new FormData();
    body.append("file", file);
    if (changeSummary?.trim()) body.append("changeSummary", changeSummary.trim());
    try {
      await uploadVersion({ id: documentId, body }).unwrap();
      setModalOpen(false);
      setFile(undefined);
      setFileList([]);
      form.resetFields();
      if (userId) void school.refetch();
      setTab("versions");
      message.success("New version uploaded. Previous versions remain available.");
    } catch { message.error("Could not upload the new version. Your file has not been replaced."); }
  };
  const toggleAccess = async () => {
    try {
      await updateAccess({ id: documentId, reviewerAccess: !reviewerAccess }).unwrap();
      message.success(reviewerAccess ? "Reviewer access removed." : "Assigned mentor can now review this document.");
    } catch { message.error("Could not change reviewer access. Check that a mentor is assigned to you."); }
  };

  return <ApplicantPage title={record?.documentType === "essay" ? "Statement review" : "Document review"}
    subtitle={record ? `${record.fileName} · ${reviewerAccess ? "Assigned mentor" : record.metadata?.status === "draft" ? "Private draft" : "Uploaded"}` : undefined}
    actions={<Button onClick={() => setModalOpen(true)} icon={<UploadCloud size={16} />}>Upload new version</Button>}>
    <Breadcrumb><Link to="/student-hub/documents">Documents</Link><span>/</span>{record?.fileName || "Review"}</Breadcrumb>
    <QueryState loading={documentQuery.isLoading} error={documentQuery.isError || (!documentQuery.isLoading && !record)} retry={documentQuery.refetch}>
      {record && <>
        {record.legacyPublic && <Alert type="warning" showIcon message="This older upload uses legacy storage" description="Upload a new private version before sharing this file. Earlier links may still exist until the legacy file is migrated." />}
        <div ref={tabsThumb.ref} data-lens={tabsThumb.lens} className="applicant-tabs" role="tablist" aria-label="Document review">
          <SegmentThumb style={tabsThumb.style} />
          {(["preview", "feedback", "versions", "ai helper"] as const).map((view) => <button key={view} type="button" role="tab" aria-selected={tab === view} className={tab === view ? "is-active" : ""} onClick={() => setTab(view)}>{view[0].toUpperCase() + view.slice(1)}</button>)}
        </div>
        {review && <><p>Current file: version {review.currentVersion}</p>{showDecision && <DocumentReviewDecision status={review.status} />}</>}
        {tab === 'ai helper' && <div className="applicant-panel applicant-document-review">
          <h2>AI document helper</h2>
          <p>Check clarity and completeness. AI suggestions are separate from reviewer feedback and do not verify your file or assess admission eligibility.</p>
          <Button onClick={extractText} loading={extracting}>Extract text from PDF or TXT</Button>
          <Input.TextArea aria-label="Document text for AI review" rows={10} maxLength={30000} showCount value={reviewText} onChange={event => { setReviewText(event.target.value); aiState.reset(); }} placeholder="Check extracted text or paste the relevant text. Remove private identifiers before sending." />
          <Popconfirm title="Send this text for AI review?" description="Only the text above will be sent to our AI provider (OpenAI). The review stays private from reviewers and universities." onConfirm={async () => { try { await reviewWithAi({ id: documentId, text: reviewText.trim() }).unwrap(); } catch { message.error('AI review is unavailable. Try again later.'); } }}>
            <Button type="primary" loading={aiState.isLoading} disabled={reviewText.trim().length < 30 || extracting}>Review document text</Button>
          </Popconfirm>
          {aiState.isError && <Alert type="warning" message="AI review unavailable" description="Your document and review status have not changed." />}
          {aiState.data?.data && <><h3>AI suggestions</h3><ul>{aiState.data.data.strengths?.map((item, index) => <li key={`strength-${index}`}>{item}</li>)}{aiState.data.data.weaknesses?.map((item, index) => <li key={`weakness-${index}`}>{item}</li>)}{aiState.data.data.suggestions?.map((item, index) => <li key={`suggestion-${index}`}>{item.text}</li>)}</ul></>}
        </div>}
        {tab === "preview" && <div className="applicant-panel applicant-document-review">
          <div className="applicant-section-heading"><h2>{record.fileName}</h2><Button onClick={getCurrent} icon={<Download size={16} />}>Download</Button></div>
          {previewError ? <Alert type="error" message="Preview unavailable" description="Try downloading the file." />
            : previewKind === "docx" ? <div className="applicant-document-review__docx">
                {!docxBlob && <LoaderBlock minHeight={320} />}
                <div ref={docxContainerRef} />
              </div>
            : previewUrl && previewKind === "image" ? <img className="applicant-document-review__image" src={previewUrl} alt={`Preview of ${record.fileName}`} onError={() => setPreviewError(true)} />
            : previewUrl && previewKind === "pdf" ? <div className="applicant-document-review__pdf" ref={pdfContainerRef}>
                <Document file={previewUrl} loading={<LoaderBlock minHeight={320} />} error={<Alert type="error" message="Preview unavailable" description="Try downloading the file." />} onLoadSuccess={({ numPages }) => setPdfPages(numPages)}>
                  <Page pageNumber={pdfPage} width={pdfWidth} renderTextLayer={false} renderAnnotationLayer={false} loading={<LoaderBlock minHeight={320} />} />
                </Document>
                {pdfPages > 1 && <div className="applicant-document-review__pager">
                  <Button disabled={pdfPage === 1} onClick={() => setPdfPage((page) => page - 1)}>Previous</Button>
                  <span>Page {pdfPage} of {pdfPages}</span>
                  <Button disabled={pdfPage === pdfPages} onClick={() => setPdfPage((page) => page + 1)}>Next</Button>
                </div>}
              </div>
            : previewKind === "doc" ? <div className="applicant-empty"><FileText size={36} /><p>Older Word (.doc) files can’t be previewed in the browser. Download it, or save it as .docx or PDF and upload a new version.</p></div>
            : previewKind === "none" ? <div className="applicant-empty"><FileText size={36} /><p>Preview is available for PDF, Word (.docx) and image files. Download this file to review it.</p></div>
            : <LoaderBlock minHeight={320} />}
        </div>}
        {tab === "feedback" && <div className="applicant-panel applicant-document-review">
          {school.isError && <Alert type="warning" message="Couldn’t load school feedback"
            action={<Button onClick={() => school.refetch()}>Retry</Button>} />}
          {decisions.length > 0 && <section>
            <h2>School counselor feedback</h2>
            {decisions.map(row => <div key={row.id} className="applicant-document-review__feedback">
              <strong>Version {row.version} · {row.status === 'approved' ? 'Approved by counselor' : 'Revision requested'}{!row.isCurrent && ' · Earlier version'}</strong>
              <small>{label(row.counselorName)} · {label(row.schoolName)} · {displayDate(row.createdAt)}</small>
              {row.feedback && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{row.feedback}</p>}
              {row.status === 'revision_requested' && row.isCurrent && <Button onClick={() => setModalOpen(true)}>Upload revised file</Button>}
            </div>)}
          </section>}
          <QueryState loading={reviewQuery.isLoading} error={reviewQuery.isError} retry={reviewQuery.refetch}>
            {showMentorFeedback && <>
              <h2>Mentor feedback</h2>
              {review?.feedback.length ? review.feedback.map((item) => <div className="applicant-document-review__feedback" key={item.id}><strong>{item.documentVersion ? `Version ${item.documentVersion}` : "Earlier feedback (version not recorded)"}{item.reviewDecision ? ` · ${item.reviewDecision.replaceAll("_", " ")}` : ""}</strong><small>{displayDate(item.createdAt)}{item.isResolved ? " · Resolved" : ""}</small><p>{item.content}</p></div>) : <p>No mentor feedback has been shared yet.</p>}
            </>}
            {!showMentorFeedback && !decisions.length && !school.isError &&
              <p>{school.isLoading ? "Loading feedback…" : "No feedback has been shared yet."}</p>}
          </QueryState>
        </div>}
        {tab === "versions" && <div className="applicant-panel applicant-document-review">
          <QueryState loading={versionsQuery.isLoading} error={versionsQuery.isError} retry={versionsQuery.refetch}>
            <h2>Versions</h2>
            {(versionsQuery.data?.data ?? []).length ? <ol className="applicant-statement-review__versions">{[...(versionsQuery.data?.data ?? [])].sort((a, b) => b.version - a.version).map((version) => <li key={version.id}><FileText size={18} /><div><strong>Version {version.version}{version.isCurrent ? " · Current" : ""}</strong><small>{version.fileName} · {displayDate(version.createdAt)}{version.changeSummary ? ` · ${version.changeSummary}` : ""}</small></div><Button onClick={() => getVersion(version.id, version.fileName)}>Download</Button></li>)}</ol> : <p>No version history is available yet.</p>}
          </QueryState>
        </div>}
        {showMentorAccess && <div className="applicant-panel applicant-document-review__access">
          <div><h2>{record.legacyPublic ? "Legacy file access" : reviewerAccess ? "Shared with assigned mentor" : record.privateStorage ? "Mentor access off" : "Reviewer access"}</h2><p>{record.legacyPublic ? "Upload a new private version before changing reviewer access." : reviewerAccess ? "Your assigned mentor can review this file. You can revoke access at any time." : "This file is not shared with a university or mentor through this workspace."}</p></div>
          {(reviewerAccess || hasAssignedMentor) ? <Popconfirm title={reviewerAccess ? "Remove reviewer access?" : "Share with your assigned mentor?"} description={reviewerAccess ? "Your mentor will no longer be able to open this file." : "Only your current assigned mentor will gain access to this file."} onConfirm={toggleAccess}>
            <Button disabled={record.legacyPublic && !reviewerAccess} loading={accessState.isLoading}>{reviewerAccess ? "Remove access" : "Share with mentor"}</Button>
          </Popconfirm> : mentorCheckError ? <Alert type="warning" message="Could not check mentor access" action={<Button size="small" onClick={() => void refetchMentors()}>Retry</Button>} /> : <span>Sharing is available when a Full Support mentor is assigned.</span>}
        </div>}
      </>}
    </QueryState>
    <Modal rootClassName="applicant-modal" title="Upload new version" open={modalOpen} footer={null} onCancel={() => setModalOpen(false)}>
      <Form form={form} layout="vertical" onFinish={submitVersion}>
        <Form.Item label="File" required><Upload.Dragger fileList={fileList} maxCount={1} beforeUpload={(next) => { setFile(next); setFileList([next]); return false; }} onRemove={() => { setFile(undefined); setFileList([]); }} accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp"><UploadCloud size={28} /><p>Choose a new version of this document</p></Upload.Dragger></Form.Item>
        <Form.Item name="changeSummary" label="What changed? (optional)"><Input.TextArea rows={2} /></Form.Item>
        <p>Uploading a version preserves the earlier file and resets its review decision.</p>
        <div className="applicant-actions applicant-actions--end"><Button onClick={() => setModalOpen(false)}>Cancel</Button><Button type="primary" htmlType="submit" loading={uploadState.isLoading}>Upload version</Button></div>
      </Form>
    </Modal>
  </ApplicantPage>;
}
