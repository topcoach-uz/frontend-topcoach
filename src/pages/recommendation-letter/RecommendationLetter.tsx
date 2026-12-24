import { useCallback, useEffect, useState } from 'react';
import { InvitationError, invitationClient, type Invitation } from './api';
import { LetterDraft } from './draft';
import { LetterEditor } from './LetterEditor';
import { ClosedPage, StatusPage } from './StatusPage';

type View =
  | { kind: 'loading' | 'closed' | 'failed' }
  | { kind: 'ready'; invitation: Invitation; draft: LetterDraft };

export function RecommendationLetter({ token }: { token: string }) {
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    if (!token) return;
    let active = true;
    let draft: LetterDraft | undefined;
    setView({ kind: 'loading' });
    invitationClient
      .open(token)
      .then((invitation) => {
        if (!active) return;
        if (invitation.status === 'submitted' || invitation.status === 'cancelled') {
          setView({ kind: 'closed' });
          return;
        }
        draft = new LetterDraft(token, invitation);
        setView({ kind: 'ready', invitation, draft });
      })
      .catch((error: unknown) => {
        if (!active) return;
        const closed =
          error instanceof InvitationError && (error.kind === 'closed' || error.kind === 'invalid');
        setView({ kind: closed ? 'closed' : 'failed' });
      });
    return () => {
      active = false;
      draft?.dispose();
    };
  }, [token, attempt]);

  return (
    <div className="page">
      <div className="brand">TopCoach</div>
      {!token ? (
        <StatusPage title="Open the link from your email">
          <p>
            For privacy, this page does not remember your link. Open it from your email again to
            continue. Your saved text will be there.
          </p>
        </StatusPage>
      ) : view.kind === 'ready' ? (
        <LetterEditor invitation={view.invitation} draft={view.draft} />
      ) : view.kind === 'closed' ? (
        <ClosedPage />
      ) : view.kind === 'failed' ? (
        <StatusPage title="We could not open the letter">
          <p>Check your connection and try again. Your link may still be valid.</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </StatusPage>
      ) : (
        <main className="status-page">
          <p role="status">Opening your letter…</p>
        </main>
      )}
    </div>
  );
}
