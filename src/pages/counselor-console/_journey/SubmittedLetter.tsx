import { useEffect, useRef, useState } from 'react';
import { Alert, Button } from 'antd';
import { LockKeyhole } from 'lucide-react';
import { fetchFinalLetter, type FinalLetter } from 'src/app/services/recommendationsApi';
import { LoaderBlock } from 'src/components/loader';
import { isDenied, letterDate, privateSection } from './recommendationReview';

type Props = { orgId: string; id: string; teacherName: string };
type View =
  | { state: 'closed' | 'loading' }
  | { state: 'error'; denied: boolean }
  | { state: 'ready'; letter: FinalLetter };

/** Loads the private letter only on request. The server limits it to the assigned counselor. */
export function SubmittedLetter(props: Props) {
  // A different letter gets a fresh panel, so the previous text can never carry over.
  return <LetterPanel key={JSON.stringify([props.orgId, props.id])} {...props} />;
}

function LetterPanel({ orgId, id, teacherName }: Props) {
  // The text lives only in this state, and is dropped on hide or unmount.
  const [view, setView] = useState<View>({ state: 'closed' });
  const request = useRef<AbortController | null>(null);
  const open = view.state !== 'closed';

  useEffect(() => () => request.current?.abort(), []);

  const hide = () => {
    request.current?.abort();
    request.current = null;
    setView({ state: 'closed' });
  };

  const read = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setView({ state: 'loading' });
    try {
      const letter = await fetchFinalLetter({ orgId, id }, controller.signal);
      if (!controller.signal.aborted) setView({ state: 'ready', letter });
    } catch (cause: unknown) {
      if (!controller.signal.aborted) setView({ state: 'error', denied: isDenied(cause) });
    }
  };

  return <section {...privateSection('cc-er-history cc-rec-letter')} aria-label="Submitted letter">
    <div className="cc-er-line">
      <h3><LockKeyhole size={16} aria-hidden /> Letter from {teacherName}</h3>
      <Button aria-expanded={open} onClick={() => open ? hide() : void read()}>
        {open ? 'Hide letter' : 'Read letter'}
      </Button>
    </div>
    <p className="cc-er-meta">Confidential. The student can’t see this letter, so please don’t share or quote it.</p>
    {view.state === 'loading' && <LoaderBlock minHeight={140} size={40} />}
    {view.state === 'error' && <Alert type="error" role="alert"
      message={view.denied ? 'You no longer have access to this letter.' : 'Couldn’t load the letter'}
      action={!view.denied && <Button onClick={() => void read()}>Try again</Button>} />}
    {view.state === 'ready' && <article>
      <p className="cc-er-paragraph">{view.letter.text}</p>
      <p className="cc-er-meta">Submitted {letterDate(view.letter.submittedAt)}</p>
    </article>}
  </section>;
}
