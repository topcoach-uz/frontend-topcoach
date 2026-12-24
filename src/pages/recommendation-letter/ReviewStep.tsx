import { useState } from 'react';
import type { DraftSnapshot, LetterDraft } from './draft';
import { FocusHeading } from './StatusPage';

interface Props {
  draft: LetterDraft;
  snapshot: DraftSnapshot;
  studentName: string;
  onBack: () => void;
}

export function ReviewStep({ draft, snapshot, studentName, onBack }: Props) {
  const [attested, setAttested] = useState(false);
  const submitting = snapshot.phase === 'submitting';
  return (
    <main className="review">
      <FocusHeading>Review your letter</FocusHeading>
      <p>This is exactly what will be submitted for {studentName || 'your student'}.</p>
      <div className="letter-preview full">{snapshot.text}</div>
      <form
        aria-busy={submitting}
        onSubmit={(event) => {
          event.preventDefault();
          if (attested && !submitting) void draft.submit();
        }}
      >
        <label className="attestation">
          <input
            type="checkbox"
            required
            checked={attested}
            disabled={submitting}
            onChange={(event) => setAttested(event.target.checked)}
          />
          <span>I confirm that I wrote or approved this letter and that it reflects my own view.</span>
        </label>
        <p className="final-note" id="final-note">
          <strong>Submitting is final.</strong> You will not be able to edit or reopen the letter,
          and this link will close.
        </p>
        {snapshot.submitProblem && (
          <p className="problem" role="alert">
            {snapshot.submitProblem}
          </p>
        )}
        <div className="actions">
          <button type="button" className="secondary" disabled={submitting} onClick={onBack}>
            Back to editing
          </button>
          <button type="submit" disabled={!attested || submitting} aria-describedby="final-note">
            {submitting ? 'Submitting…' : 'Submit final letter'}
          </button>
        </div>
      </form>
    </main>
  );
}
