import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Invitation } from './api';
import { ConflictPage } from './ConflictPage';
import type { DraftSnapshot, LetterDraft } from './draft';
import { ReviewStep } from './ReviewStep';
import { ClosedPage, FocusHeading, StatusPage } from './StatusPage';
import { StudentAnswers } from './StudentAnswers';

const SAVE_LABELS: Record<DraftSnapshot['saveState'], string> = {
  saved: 'Saved',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Not saved',
};

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function LetterEditor({ invitation, draft }: { invitation: Invitation; draft: LetterDraft }) {
  const snapshot = useSyncExternalStore(draft.subscribe, draft.getSnapshot);
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!draft.hasUnsavedText()) return;
      event.preventDefault();
      event.returnValue = '';
    };
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') void draft.flush();
    };
    const saveNow = () => void draft.flush();
    window.addEventListener('beforeunload', warn);
    window.addEventListener('online', saveNow);
    document.addEventListener('visibilitychange', saveWhenHidden);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('online', saveNow);
      document.removeEventListener('visibilitychange', saveWhenHidden);
    };
  }, [draft]);

  if (snapshot.phase === 'submitted') {
    return (
      <StatusPage title="Thank you. Your letter is submitted.">
        <p>
          {invitation.studentName || 'The student'} cannot see its contents. This link is now
          closed, and there is nothing more you need to do.
        </p>
      </StatusPage>
    );
  }
  if (snapshot.phase === 'closed') {
    return <ClosedPage text={snapshot.text} submitUncertain={snapshot.submitUncertain} />;
  }
  if (snapshot.phase === 'conflict') {
    return <ConflictPage draft={draft} mine={snapshot.text} latest={snapshot.latestText} />;
  }
  if (reviewing) {
    return (
      <ReviewStep
        draft={draft}
        snapshot={snapshot}
        studentName={invitation.studentName}
        onBack={() => setReviewing(false)}
      />
    );
  }

  const words = snapshot.text.trim() ? snapshot.text.trim().split(/\s+/).length : 0;
  const details = [
    invitation.subject,
    invitation.grades,
    invitation.dueDate && `Due ${formatDate(invitation.dueDate)}`,
  ].filter(Boolean);

  return (
    <main>
      <header className="intro">
        <FocusHeading>Recommendation for {invitation.studentName || 'your student'}</FocusHeading>
        {details.length > 0 && <p className="details">{details.join(' · ')}</p>}
        <p>
          {invitation.teacherName ? `Hello ${invitation.teacherName}. ` : ''}
          Write your letter below. The student will not see it.
        </p>
        <a className="jump" href="#letter" onClick={(event) => {
          // Keep the fragment free: it is reserved for invitation tokens.
          event.preventDefault();
          document.getElementById('letter')?.focus();
        }}>
          Go to your letter
        </a>
      </header>
      <div className="workspace">
        <StudentAnswers invitation={invitation} />
        <section className="composer" aria-labelledby="letter-title">
          <div className="composer-head">
            <h2 id="letter-title">
              <label htmlFor="letter">Your letter</label>
            </h2>
            <span className={`save-state ${snapshot.saveState}`}>{SAVE_LABELS[snapshot.saveState]}</span>
          </div>
          <textarea
            id="letter"
            rows={20}
            autoComplete="off"
            spellCheck
            value={snapshot.text}
            aria-describedby="letter-help"
            onChange={(event) => draft.setText(event.target.value)}
          />
          <p className="muted" id="letter-help">
            {words} {words === 1 ? 'word' : 'words'}. Changes save automatically. To come back
            later, open the link in your email again.
          </p>
          {snapshot.saveProblem && (
            <div className="problem" role="alert">
              <p>{snapshot.saveProblem}</p>
              <button type="button" className="secondary" onClick={() => void draft.flush()}>
                Try saving now
              </button>
            </div>
          )}
          <div className="actions">
            <button
              type="button"
              disabled={!words}
              onClick={() => {
                void draft.flush();
                setReviewing(true);
              }}
            >
              Review and submit
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
