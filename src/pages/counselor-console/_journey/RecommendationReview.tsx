import { useEffect, useRef, useState } from 'react';
import { Alert, Button } from 'antd';
import { CheckCircle2, MessageSquareText, Send } from 'lucide-react';
import {
  useCounselorLetterActionMutation, type CounselorLetterAction, type Feedback, type Letter,
} from 'src/app/services/recommendationsApi';
import { CcPill } from '../components/CcPill';
import { SubmittedLetter } from './SubmittedLetter';
import {
  buildFeedback, errorStatus, isOverdue, letterDate, letterStatus, privateSection, questions,
  type AnswerKey, type Note, type Notes,
} from './recommendationReview';
// The essay review's layout and surfaces, shared so both reviews stay identical.
import './CounselorEssayReview.scss';
import './RecommendationReview.scss';

type Action = CounselorLetterAction['action'];

const panelTitle: Record<Exclude<Letter['status'], 'in_review'>, string> = {
  draft: 'Not submitted yet',
  revision: 'Waiting for a revision',
  approved: 'Ready to send',
  with_teacher: 'Waiting for the letter',
  submitted: 'Letter received',
  cancelled: 'Request cancelled',
};

const excerpt = (text: string) => text.length > 180 ? text.slice(0, 180).trimEnd() + '…' : text;

/** Grades are free text: label bare numbers ("10–11"), but not "Grade 10" or "11th grade". */
function gradesLabel(grades: Letter['grades']) {
  const text = grades?.trim() ?? '';
  const bare = /^\d/.test(text) && !/^[\d\s–-]+(st|nd|rd|th|grade)/i.test(text);
  return bare ? 'Grades ' + text : text;
}

function PreviousFeedback({ items }: { items: Feedback[] }) {
  return <>{items.map((item, i) => <blockquote key={i}>
    <strong>Last feedback</strong>
    {item.comment && <p className="cc-er-feedback">{item.comment}</p>}
    {item.suggestion && <>
      <div className="cc-er-meta">Suggested replacement</div>
      <p className="cc-er-feedback">{item.suggestion}</p>
    </>}
  </blockquote>)}</>;
}

export function RecommendationReview({ letter: listed, orgId, refreshing, refresh }: {
  letter: Letter;
  orgId: string;
  refreshing: boolean;
  refresh: () => void;
}) {
  const [act, { isLoading: saving }] = useCounselorLetterActionMutation();
  const [saved, setSaved] = useState<Letter | null>(null);
  const [notes, setNotes] = useState<Notes>({});
  const [selected, setSelected] = useState<AnswerKey | null>(null);
  const card = useRef<HTMLElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  // The version the counselor was reading when they started, sent with every action.
  const [target, setTarget] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [conflict, setConflict] = useState(false);
  const [reminded, setReminded] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  // Use the action's own result until the refreshed list catches up.
  const letter = saved && saved.version > listed.version ? saved : listed;
  const { status, teacherName, studentName } = letter;
  const reviewing = status === 'in_review';
  const feedback = buildFeedback(notes, letter.answers);
  const stale = conflict || (target != null && target !== letter.version);
  const previous = (field: Feedback['field']) => letter.feedback.filter(item => item.field === field);
  // Blank answers are left out, unless feedback is attached to them.
  const rows = questions.map(([key, title]) => ({
    key, title, answer: letter.answers[key]?.trim() ?? '', old: previous(key),
    noted: feedback.some(item => item.field === key),
  })).filter(row => row.answer || row.old.length || (reviewing && (row.noted || row.key === selected)));
  const current = rows.find(row => row.key === selected);
  const note = current && notes[current.key];

  useEffect(() => {
    if (card.current && card.current.getBoundingClientRect().top > window.innerHeight / 2) {
      card.current.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    }
  }, []);

  useEffect(() => {
    if (selected) editor.current?.focus();
  }, [selected]);

  function select(key: AnswerKey | null) {
    setSelected(key);
    setConfirm(null);
  }

  function edit(field: Feedback['field'], change: Partial<Note>) {
    setNotes(all => ({ ...all, [field]: { comment: '', ...all[field], ...change } }));
    setTarget(target ?? letter.version);
    setConfirm(null);
    setError('');
    setDone('');
  }

  function prepare(action: Action) {
    setDone('');
    if (action === 'return' && !feedback.length) {
      setError('Add at least one comment or suggested replacement before returning this request.');
      return;
    }
    setError('');
    setTarget(target ?? letter.version);
    setConfirm(action);
  }

  function acceptLatest() {
    setConflict(false);
    setTarget(feedback.length ? letter.version : null);
    setConfirm(null);
    setError('');
  }

  async function submit() {
    if (!confirm || saving || stale) return;
    const action = confirm;
    const review = action === 'return' || action === 'approve';
    try {
      const result = await act({
        orgId, id: letter.id, version: target ?? letter.version, action,
        feedback: review && feedback.length ? feedback : undefined,
      }).unwrap();
      setSaved(result);
      setTarget(null);
      if (review) {
        setNotes({});
        setSelected(null);
      }
      if (action === 'remind') setReminded(true);
      setDone({
        return: 'Returned to ' + studentName + ' for revision.',
        approve: 'Approved. Send it to ' + teacherName + ' when you’re ready.',
        send: 'Request sent to ' + teacherName + '.',
        remind: 'Reminder sent to ' + teacherName + '.',
      }[action]);
    } catch (cause: unknown) {
      const code = errorStatus(cause);
      if (code === 409) setConflict(true);
      else if (code === 429 && action === 'remind') {
        setReminded(true);
        setError('A reminder was already sent in the last 24 hours. Try again later.');
      } else if (code === 403 || code === 404) {
        setError('You no longer have access to this request.');
      } else {
        setError(review ? 'Couldn’t save your review. Your feedback is still here.'
          : 'Couldn’t confirm the email was sent. Check the status before trying again.');
      }
      refresh();
    } finally {
      setConfirm(null);
    }
  }

  const prompt: Record<Action, string> = {
    return: 'Return this request to ' + studentName + ' with your feedback?',
    approve: 'Approve these answers' + (feedback.length ? ' and share your feedback with ' + studentName : '')
      + '? Nothing is sent to the teacher yet.',
    send: 'Email ' + teacherName + ' at ' + letter.teacherEmail + ' a private link to these answers?',
    remind: 'Email a reminder to ' + teacherName + ' at ' + letter.teacherEmail + '?',
  };

  const course = [letter.subject, gradesLabel(letter.grades)].filter(Boolean).join(' · ');

  return <section ref={card} {...privateSection('cc-profile-card cc-er cc-rec')} aria-label="Recommendation letter review">
    <header>
      <div className="cc-er-kicker">{studentName} · Recommendation letter</div>
      <h2>{teacherName}</h2>
      <div className="cc-er-line">
        <CcPill variant={letterStatus[status].variant}>{letterStatus[status].label}</CcPill>
        {isOverdue(letter) && <CcPill variant="danger">Overdue</CcPill>}
        <span className="cc-er-meta">
          {letter.dueDate ? 'Due ' + letterDate(letter.dueDate) : 'No due date'} · Updated {letterDate(letter.updatedAt)}
        </span>
      </div>
    </header>

    {status === 'submitted' && <SubmittedLetter orgId={orgId} id={letter.id} teacherName={teacherName} />}

    <div className="cc-er-layout">
      <div className="cc-er-paper">
        {(course || letter.teacherEmail) && <div className="cc-er-context">
          {course && <strong>{course}</strong>}
          {letter.teacherEmail && <div>{letter.teacherEmail}</div>}
        </div>}
        {letter.note && <div className="cc-er-context">
          <div className="cc-er-kicker">Student’s note to you</div>
          <p className="cc-er-prompt">{letter.note}</p>
          <div className="cc-er-meta">Not shared with the teacher</div>
        </div>}
        <h3>Student’s answers</h3>
        {reviewing && rows.length > 0 && <div className="cc-er-meta">Select an answer to attach feedback.</div>}
        {!rows.length && <p>No answers to show.</p>}
        {rows.map(({ key, title, answer, old, noted }, i) => {
          const content = <>
            <span className="cc-er-number">{i + 1}</span>
            <span>
              <strong className="cc-rec-question">{title}</strong>
              {answer || 'Not answered'}
              {reviewing && noted && <small className="cc-rec-noted">Feedback added</small>}
            </span>
          </>;
          return <div key={key} className="cc-rec-answer">
            {reviewing ? <button id={'cc-rec-' + key} type="button" className="cc-er-paragraph" disabled={saving}
              aria-pressed={selected === key} onClick={() => select(selected === key ? null : key)}>{content}</button>
              : <div className="cc-er-paragraph">{content}</div>}
            <PreviousFeedback items={old} />
          </div>;
        })}
      </div>

      <aside className="cc-er-panel">
        <div className="cc-er-kicker">School counselor review</div>
        {!reviewing && <>
          <h3>{panelTitle[status]}</h3>
          {status === 'revision' && <p>Waiting for {studentName} to revise and resubmit.</p>}
          {status === 'approved' && <p>Approved, but not sent. {teacherName} hasn’t been contacted yet.</p>}
          {status === 'with_teacher' && <p>Waiting for {teacherName} to submit the letter. You can send one reminder every 24 hours.</p>}
          {status === 'submitted' && <p>{teacherName} submitted the letter. You can read it above.</p>}
          {status === 'cancelled' && <p>The student cancelled this request.</p>}
        </>}
        <PreviousFeedback items={previous('general')} />
        {reviewing && <>
          {current && <div key={current.key}>
            <blockquote>
              <strong>{current.title}</strong>
              <div>{excerpt(current.answer) || 'Not answered'}</div>
              <button type="button" className="cc-detail-link" disabled={saving} onClick={() => {
                select(null);
                document.getElementById('cc-rec-' + current.key)?.focus();
              }}>Back to answer</button>
            </blockquote>
            <label htmlFor="cc-rec-comment">Comment on “{current.title}”</label>
            <textarea ref={editor} id="cc-rec-comment" rows={3} maxLength={2000} disabled={saving}
              value={note?.comment ?? ''} onChange={e => edit(current.key, { comment: e.target.value })} />
            {note?.suggestion == null
              ? <button type="button" className="cc-detail-link" disabled={saving}
                onClick={() => edit(current.key, { suggestion: current.answer, original: current.answer })}>
                Suggest a replacement
              </button>
              : <>
                <label htmlFor="cc-rec-suggestion">Replacement for “{current.title}”</label>
                <textarea id="cc-rec-suggestion" rows={5} maxLength={5000} disabled={saving}
                  value={note.suggestion} onChange={e => edit(current.key, { suggestion: e.target.value })} />
                <button type="button" className="cc-detail-link" disabled={saving}
                  onClick={() => edit(current.key, { suggestion: undefined, original: undefined })}>
                  Remove replacement
                </button>
              </>}
          </div>}
          <label htmlFor="cc-rec-general">General feedback</label>
          <textarea id="cc-rec-general" rows={4} maxLength={2000} disabled={saving}
            placeholder="What’s working? What should the student improve?"
            value={notes.general?.comment ?? ''} onChange={e => edit('general', { comment: e.target.value })} />
        </>}

        {done && <Alert type="success" role="status" message={done} />}
        {error && <Alert type="error" role="alert" message={error} />}
        {stale ? <Alert type="warning" role="alert" message="This request has changed"
          description={feedback.length ? 'Check the latest answers before continuing. Your feedback is still here.'
            : 'Check the latest details before continuing.'}
          action={<Button loading={refreshing} onClick={acceptLatest}>Use latest</Button>} />
          : confirm ? <div className="cc-er-confirm">
            <p role="status">{prompt[confirm]}</p>
            <div className="cc-er-actions">
              <Button disabled={saving} onClick={() => setConfirm(null)}>Cancel</Button>
              <Button type="primary" loading={saving} onClick={submit}>
                {confirm === 'send' || confirm === 'remind' ? 'Send email' : 'Confirm'}
              </Button>
            </div>
          </div>
          : <>
            {reviewing && <div className="cc-er-actions">
              <Button icon={<MessageSquareText size={15} />} onClick={() => prepare('return')}>Return for revision</Button>
              <Button type="primary" icon={<CheckCircle2 size={15} />} onClick={() => prepare('approve')}>Approve</Button>
            </div>}
            {status === 'approved' && <Button type="primary" block icon={<Send size={15} />}
              onClick={() => prepare('send')}>Send to teacher</Button>}
            {status === 'with_teacher' && <Button block icon={<Send size={15} />} disabled={reminded}
              onClick={() => prepare('remind')}>{reminded ? 'Reminder sent recently' : 'Send reminder'}</Button>}
          </>}
        {reviewing && <p className="cc-er-meta">Approving doesn’t contact the teacher. You send the request separately.</p>}
      </aside>
    </div>
  </section>;
}
