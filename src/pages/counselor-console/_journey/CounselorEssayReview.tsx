import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Button } from 'antd';
import dayjs from 'dayjs';
import { CheckCircle2, MessageSquareText } from 'lucide-react';
import type { StudentEssay } from 'src/app/services/student-hub/types';
import { studentSchoolLabel } from '../studentSchoolLabel';
import {
  essayParagraphs,
  useSendSchoolEssayReviewMutation,
  type SchoolEssayReview,
} from 'src/app/services/schoolEssayReviewsApi';
import { CcPill } from '../components/CcPill';
import './CounselorEssayReview.scss';
import { LoaderBlock } from 'src/components/loader';

type Decision = Exclude<SchoolEssayReview['status'], 'returned'>;
type Props = {
  orgId: string;
  userId: string;
  studentName: string;
  essay: StudentEssay;
  reviews: SchoolEssayReview[];
  reviewAvailable: boolean;
  refreshing: boolean;
  refresh: () => void;
  college?: string;
  deadline?: string;
  download?: ReactNode;
};

const labels: Record<SchoolEssayReview['status'], string> = {
  revision_requested: 'Revision requested',
  feedback_sent: 'Feedback sent',
  ready: 'Marked ready',
  returned: 'Revision received',
};

function readOnlyReason(essay: StudentEssay) {
  if (!essay.content?.trim()) return 'Written feedback is available once the student saves text in the editor.';
  if (essay.status === 'submitted' || essay.status === 'archived') return 'This essay is ' + essay.status + ' and can only be viewed.';
}

export function EssayReviewStatus({ essay, latest }: { essay: StudentEssay; latest?: SchoolEssayReview }) {
  if (readOnlyReason(essay)) return <CcPill>Read only</CcPill>;
  if (!latest) return <CcPill variant="accent">Review draft</CcPill>;
  if (latest.status === 'revision_requested') return <CcPill variant="warning">{labels[latest.status]}</CcPill>;
  if (latest.status === 'returned') return <CcPill variant="info">{labels[latest.status]}</CcPill>;
  if (latest.snapshotContent !== essay.content) return <CcPill variant="info">Updated draft</CcPill>;
  return <CcPill variant={latest.status === 'ready' ? 'success' : 'neutral'}>{labels[latest.status]}</CcPill>;
}

function date(value: string) {
  return dayjs(value).format('D MMM YYYY');
}

function excerpt(text: string) {
  return text.length > 180 ? text.slice(0, 180).trimEnd() + '…' : text;
}

function History({ review }: { review: SchoolEssayReview }) {
  const displayLabel = studentSchoolLabel(review.studentUserId);
  const reviewer = displayLabel(review.counselorName);
  const before = essayParagraphs(review.snapshotContent);
  const after = review.returnedContent && essayParagraphs(review.returnedContent);
  // Compare the actual returned snapshot to the reviewed text, never to a later autosave.
  return <article className="cc-er-round">
    <div className="cc-er-line">
      <strong>Review {review.snapshotVersion} · {labels[review.status]}</strong>
      <time dateTime={review.createdAt}>{date(review.createdAt)}</time>
    </div>
    <div className="cc-er-meta">
      {reviewer === review.counselorName ? reviewer + ' · ' : ''}School counselor · {displayLabel(review.schoolName)}
      {review.dueDate && ' · Due ' + date(review.dueDate)}
    </div>
    {review.paragraphIndex != null && before[review.paragraphIndex] &&
      <blockquote>Paragraph {review.paragraphIndex + 1} · {excerpt(before[review.paragraphIndex])}</blockquote>}
    {review.feedback && <p className="cc-er-feedback">{review.feedback}</p>}
    <details>
      <summary>{after ? 'Compare reviewed and returned drafts' : 'View reviewed draft'}</summary>
      <div className="cc-er-meta">{review.snapshotTitle} · {review.snapshotWordCount} words</div>
      {review.snapshotPrompt && <p>{review.snapshotPrompt}</p>}
      <div className="cc-er-compare">
        <div>
          <strong>Reviewed {date(review.createdAt)}</strong>
          {before.map((p, i) => <p key={i} className={after && !after.includes(p) ? 'cc-er-before' : undefined}>{p}</p>)}
        </div>
        {after && <div>
          <strong>Returned {review.returnedAt && date(review.returnedAt)}</strong>
          {after.map((p, i) => <p key={i} className={!before.includes(p) ? 'cc-er-after' : undefined}>{p}</p>)}
        </div>}
      </div>
    </details>
  </article>;
}

type DraftTarget = { text: string; previousId?: string; index?: number };

export function CounselorEssayReview({
  orgId, userId, studentName, essay, reviews, reviewAvailable, refreshing, refresh, college, deadline, download,
}: Props) {
  const [send, { isLoading: sending }] = useSendSchoolEssayReviewMutation();
  const [feedback, setFeedback] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [target, setTarget] = useState<DraftTarget | null>(null);
  const [confirm, setConfirm] = useState<Decision | null>(null);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [conflict, setConflict] = useState(false);
  const card = useRef<HTMLElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const latest = reviews[0];
  const waiting = latest?.status === 'revision_requested';
  const reason = readOnlyReason(essay);
  const stale = conflict || (target && (target.text !== essay.content || target.previousId !== latest?.id));
  const disabled = !!reason || !reviewAvailable || waiting || !!stale || sending;
  const paragraphs = essayParagraphs(essay.content ?? '');
  const index = target?.index;
  const limit = essay.metadata?.wordLimit;
  const essayDeadline = essay.metadata?.deadline;
  const today = dayjs().format('YYYY-MM-DD');
  const note = feedback.trim();
  const hasOtherDraft = latest?.status === 'returned' && latest.returnedContent !== essay.content;
  const duplicate = (decision: Decision) => latest?.status === decision && latest.snapshotContent === essay.content
    && (latest.feedback ?? '') === note && (latest.paragraphIndex ?? undefined) === index;

  useEffect(() => {
    if (card.current && card.current.getBoundingClientRect().top > window.innerHeight / 2) {
      card.current.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    }
  }, []);

  function draftTarget(paragraphIndex?: number): DraftTarget {
    return { text: essay.content, previousId: latest?.id, index: paragraphIndex };
  }

  function select(index?: number) {
    setTarget(draftTarget(index));
    setConfirm(null);
    setError('');
    setSent('');
    editor.current?.focus();
  }

  function prepare(decision: Decision) {
    setSent('');
    if (decision !== 'ready' && !note) {
      setError('Write feedback before sending a note or requesting a revision.');
      editor.current?.focus();
      return;
    }
    if (decision === 'revision_requested' && (!dueDate || dueDate < today)) {
      setError('Choose a revision due date today or later.');
      return;
    }
    if (duplicate(decision)) {
      setError('This review has already been sent for this draft.');
      return;
    }
    setError('');
    setTarget(target ?? draftTarget());
    setConfirm(decision);
  }

  async function submit() {
    if (!confirm || disabled || refreshing || !target) return;
    try {
      const result = await send({
        orgId, userId, essayId: essay.id, decision: confirm,
        expectedContent: target.text, previousId: target.previousId,
        feedback: note || undefined, paragraphIndex: note ? target.index : undefined,
        dueDate: confirm === 'revision_requested' ? dueDate : undefined,
      }).unwrap();
      setFeedback('');
      setTarget(null);
      setDueDate('');
      setSent(labels[result.status] + ' · Visible to ' + studentName);
    } catch (cause: unknown) {
      const status = cause && typeof cause === 'object' && 'status' in cause ? cause.status : null;
      if (status === 409) {
        setConflict(true);
        refresh();
      } else {
        setError(status === 403 ? 'You no longer have permission to review this essay.' :
          'Couldn’t save the review. Your feedback is still here.');
      }
    } finally {
      setConfirm(null);
    }
  }

  return <section ref={card} className="cc-profile-card cc-er" aria-label="School essay review">
    <header>
      <div className="cc-er-kicker">{studentName} · {essay.essayType.replace(/_/g, ' ')}</div>
      <h2>{essay.title || 'Untitled essay'}</h2>
      <div className="cc-er-line">
        {reviewAvailable && <EssayReviewStatus essay={essay} latest={latest} />}
        <span className="cc-er-meta">
          {essay.wordCount}{typeof limit === 'number' && limit > 0 && ' of ' + limit} words · Saved {date(essay.updatedAt)}
        </span>
        {download}
      </div>
    </header>
    {sent && <Alert type="success" role="status" message={sent} />}
    <div className="cc-er-layout">
      <div className="cc-er-paper">
        {(college || deadline || essayDeadline) && <div className="cc-er-context">
          {college && <strong>{college}</strong>}
          {deadline && <div>Application due {date(deadline)}</div>}
          {typeof essayDeadline === 'string' && dayjs(essayDeadline).isValid() &&
            <div>Essay due {date(essayDeadline)}</div>}
        </div>}
        {essay.prompt && <>
          <div className="cc-er-kicker">Essay prompt</div>
          <p className="cc-er-prompt">{essay.prompt}</p>
        </>}
        {hasOtherDraft && <Alert type="info"
          message="The current draft differs from the returned version. See review history to compare." />}
        {!disabled && <div className="cc-er-meta">Select a paragraph to attach feedback.</div>}
        {paragraphs.length === 0 && <p>No draft text yet.</p>}
        {paragraphs.map((p, i) => disabled ? <p key={i} className="cc-er-paragraph">{p}</p> :
          <button key={i} className="cc-er-paragraph" type="button"
            aria-pressed={index === i} onClick={() => select(index === i ? undefined : i)}>
            <span className="cc-er-number">{i + 1}</span><span>{p}</span>
          </button>)}
      </div>

      <aside className="cc-er-panel">
        <div className="cc-er-kicker">School counselor review</div>
        {reason ? <p>{reason}</p> : !reviewAvailable ? (refreshing ? <LoaderBlock minHeight={140} size={40} /> :
          <p>Reviewing is unavailable.</p>) : waiting ? <>
          <h3>Waiting for a revision</h3>
          {latest.dueDate && <p>Due {date(latest.dueDate)}</p>}
          {latest.feedback && <p className="cc-er-feedback">{latest.feedback}</p>}
          <p className="cc-er-meta">You can review again when the student returns a revised draft.</p>
          <Button onClick={refresh} loading={refreshing}>Check for revision</Button>
        </> : <>
          {stale && <Alert type="warning" message="The draft or review has changed."
            description="Check the latest text before sending. Your note will be kept as general feedback."
            action={<Button disabled={refreshing} onClick={() => {
              setConflict(false);
              select();
            }}>Use latest</Button>} />}
          {!stale && index != null && <blockquote>
            {excerpt(paragraphs[index])}
            <button type="button" className="cc-detail-link" disabled={sending} onClick={() => select()}>Remove link</button>
          </blockquote>}
          <label htmlFor="cc-er-note">{index == null || stale ? 'General feedback' : 'Feedback on paragraph ' + (index + 1)}</label>
          <textarea ref={editor} id="cc-er-note" disabled={sending} rows={5} maxLength={5000}
            placeholder="What’s working? What should the student improve?"
            value={feedback} onChange={event => {
              setTarget(target ?? draftTarget());
              setFeedback(event.target.value);
              setConfirm(null);
              setError('');
              setSent('');
            }} />
          <div className="cc-er-meta cc-er-count">{feedback.length.toLocaleString()} / 5,000</div>
          <label htmlFor="cc-er-date">Revision due</label>
          <input id="cc-er-date" type="date" min={today} disabled={sending} value={dueDate}
            onChange={event => {
              setTarget(target ?? draftTarget());
              setDueDate(event.target.value);
              setConfirm(null);
              setError('');
            }} />
          {error && <Alert type="error" role="alert" message={error} />}
          {confirm && !stale ? <div className="cc-er-confirm">
            <p role="status">{confirm === 'revision_requested'
              ? 'Ask ' + studentName + ' to return a revised draft by ' + date(dueDate) + '?'
              : confirm === 'feedback_sent' ? 'Share this note with ' + studentName + ' without a deadline?'
              : 'Mark this draft ready for ' + studentName + (note ? ' and share your feedback?' : '?')}</p>
            <div className="cc-er-actions">
              <Button disabled={sending} onClick={() => setConfirm(null)}>Cancel</Button>
              <Button type="primary" loading={sending} disabled={disabled || refreshing}
                onClick={submit}>Confirm and send</Button>
            </div>
          </div> : <>
            <Button type="primary" block icon={<MessageSquareText size={16} />} disabled={disabled}
              onClick={() => prepare('revision_requested')}>Request revision</Button>
            <div className="cc-er-actions">
              <Button disabled={disabled} onClick={() => prepare('feedback_sent')}>Send note only</Button>
              <Button disabled={disabled} icon={<CheckCircle2 size={15} />} onClick={() => prepare('ready')}>Mark ready</Button>
            </div>
          </>}
          <p className="cc-er-meta">The student keeps control of editing and submitting the essay.</p>
        </>}
      </aside>
    </div>
    {reviewAvailable && reviews.length > 0 && <section className="cc-er-history" aria-label="Review history">
      <h3>Review history</h3>
      {reviews.map(review => <History key={review.id} review={review} />)}
    </section>}
  </section>;
}
