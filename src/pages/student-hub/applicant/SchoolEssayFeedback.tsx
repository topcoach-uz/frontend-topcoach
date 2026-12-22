import { useRef, useState } from "react";
import { Alert, Button, Modal, message } from "antd";
import { MessageSquareText } from "lucide-react";
import { Link } from "react-router-dom";
import {
  essayParagraphs,
  useReturnSchoolEssayRevisionMutation,
  type SchoolEssayReview,
  type SchoolEssaySummary,
} from "src/app/services/schoolEssayReviewsApi";
import { useSchoolReviewList, useSchoolReviews } from "./useSchoolReviews";
import { displayApplicantDate as date } from "./applicantDate";
import { countWords } from "./essayWriting";
import { schoolTaskLabels } from "./schoolTaskLabels";
import "./schoolEssayFeedback.scss";
import { LoaderBlock } from 'src/components/loader';

type Review = SchoolEssayReview;

const labels: Record<Review["status"], string> = {
  revision_requested: "Revision requested",
  feedback_sent: "Feedback received",
  ready: "Ready for application",
  returned: "Revision returned",
};

function due(review: SchoolEssaySummary) {
  return review.status === "revision_requested" && review.dueDate ? " · Due " + date(review.dueDate) : "";
}

export function CounselorReviewBadge({ reviews }: { reviews: SchoolEssaySummary[] }) {
  const review = reviews.find(row => row.status === "revision_requested") ?? reviews[0];
  if (!review) return null;
  return <span className="applicant-feedback-badge">
    <MessageSquareText aria-hidden size={15} />
    <span>School counselor · {labels[review.status]}{due(review)}</span>
  </span>;
}

// A revision is already a work item in the school review history.
// Link the student straight to it instead of creating a second mentor task.
export function SchoolEssayTasks() {
  const { byEssay, isError, refetch } = useSchoolReviewList();
  if (isError) return <Alert type="warning" message="Couldn’t load school essay revisions"
    action={<Button onClick={refetch}>Retry</Button>} />;
  const open = Array.from(byEssay.values()).flat()
    .filter(row => row.status === "revision_requested" && !["submitted", "archived"].includes(row.essayStatus))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  if (!open.length) return null;
  return <section className="task-card" aria-label="School essay revisions">
    <header className="task-card__head"><h2>Essay revisions <span className="task-count">{open.length}</span></h2></header>
    {open.map(row => {
      const labels = schoolTaskLabels(row.studentUserId, row.schoolName, row.counselorName);
      return <Link key={row.id} className="school-essay-task"
        to={"/student-hub/essays/" + row.essayId + "?feedback=counselor&reviewId=" + row.id}>
        <span><strong>{labels.text(row.snapshotTitle || "") || "Essay"}</strong>
          <small>{labels.name} · {labels.school}{due(row)}</small></span>
        <span>Revise draft</span>
      </Link>;
    })}
  </section>;
}

function canReturn(content: string, review: Review) {
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
  return review.status === "revision_requested" && !["submitted", "archived"].includes(review.essayStatus) && !!content.trim() &&
    normalize(review.snapshotContent) !== normalize(content);
}

interface FeedbackProps {
  reviews: ReturnType<typeof useSchoolReviews>;
  essayId: string;
  selectedReview: string | null;
  content: string;
  save: () => Promise<boolean>;
  saving: boolean;
  locked?: boolean;
  onFind: (index: number, quote: string) => boolean;
  openEditor?: () => void;
}

export function SchoolEssayFeedback({
  reviews, essayId, selectedReview, content, save, saving, locked, onFind, openEditor,
}: FeedbackProps) {
  const [send] = useReturnSchoolEssayRevisionMutation();
  const [confirmId, setConfirmId] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const records = reviews.currentData;
  if (reviews.isError) return <Alert type="warning" message="Couldn’t load school feedback"
    action={<Button onClick={reviews.refetch}>Retry</Button>} />;
  if (!records) return <LoaderBlock minHeight={100} size={40} />;
  if (!records.length) return <p>No school counselor feedback for this draft yet.</p>;

  const selected = records.find(r => r.id === selectedReview);
  const first = selected ?? records.find(r => r.status === "revision_requested") ?? records[0];
  const ordered = [first, ...records.filter(r => r !== first)];
  const current = records.find(r => r.id === confirmId && r.essayId === essayId);

  async function returnDraft(review: Review) {
    if (locked || submitting.current || saving || !canReturn(content, review)) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      if (!(await save())) {
        setError("Your latest changes haven’t been saved. Check your draft and try again.");
        return;
      }
      await send({ id: review.id, expectedContent: content }).unwrap();
      setConfirmId(undefined);
      message.success("Revision returned to " + review.counselorName + ".");
    } catch (cause) {
      const status = (cause as { status?: number })?.status;
      if (status === 409 || status === 403 || status === 404) {
        void reviews.refetch();
        setError("The saved draft or review has changed. Check the latest version before trying again.");
      } else {
        setError("Couldn’t return this revision. Your draft is still saved.");
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <section className="school-essay-feedback" aria-label="School counselor feedback">
    {selectedReview && !selected && <p>That review is unavailable. Other reviews for this essay are shown below.</p>}
    {ordered.map(row => {
      const index = row.paragraphIndex;
      const quote = index == null ? undefined : essayParagraphs(row.snapshotContent)[index];
      const revise = row.status === "revision_requested";
      const unavailable = locked || ["submitted", "archived"].includes(row.essayStatus);
      return <details key={row.id} open={row === first || revise}>
        <summary>
          <strong>{labels[row.status]}{due(row)}</strong>
          <span>{row.counselorName} · {row.schoolName}</span>
          <small>Review {row.snapshotVersion} · {date(row.createdAt)}</small>
        </summary>
        {quote && index != null && <blockquote>
          <strong>Paragraph {index + 1}</strong>
          <div>{quote}</div>
          {!openEditor && <Button type="link" size="small" onClick={() => {
            if (!onFind(index, quote)) message.info("This passage has changed since the review.");
          }}>Find in draft</Button>}
        </blockquote>}
        {row.feedback && <p>{row.feedback}</p>}
        <details className="school-essay-snapshot">
          <summary>View reviewed draft · {row.snapshotWordCount} words</summary>
          <strong>{row.snapshotTitle}</strong>
          {row.snapshotPrompt && <p>{row.snapshotPrompt}</p>}
          <p>{row.snapshotContent}</p>
        </details>
        {row.returnedContent && <details className="school-essay-snapshot">
          <summary>View revision returned {date(row.returnedAt)}</summary>
          <p>{row.returnedContent}</p>
        </details>}
        {row.status === "ready" && <small>This decision applies to the reviewed draft. You decide when to submit.</small>}
        {revise && unavailable && <small>This draft is already submitted or archived.</small>}
        {revise && !unavailable && (openEditor ? <Button type="primary" onClick={openEditor}>Revise in editor</Button> : <>
          {!canReturn(content, row) && <small>Edit your draft before returning a revision.</small>}
          <Button type="primary" disabled={!canReturn(content, row) || busy} onClick={() => {
            setConfirmId(row.id);
            setError("");
          }}>Return revised draft</Button>
        </>)}
      </details>;
    })}
    {current && !locked && <Modal open title="Return this revised draft?" okText="Return to counselor"
      onCancel={() => setConfirmId(undefined)} onOk={() => void returnDraft(current)}
      confirmLoading={busy} closable={!busy} maskClosable={!busy} keyboard={!busy}
      cancelButtonProps={{ disabled: busy }} okButtonProps={{ disabled: saving || !canReturn(content, current) }}>
      <p>Your draft will be saved and a copy sent to <strong>{current.counselorName}</strong> at {current.schoolName}. You can keep editing it.</p>
      <details className="school-essay-snapshot">
        <summary>Preview revision · {countWords(content)} words</summary>
        <p>{content}</p>
      </details>
      {!canReturn(content, current) && <Alert type="warning" message="This revision is no longer available to send." />}
      {error && <Alert type="error" role="alert" message={error} />}
    </Modal>}
  </section>;
}
