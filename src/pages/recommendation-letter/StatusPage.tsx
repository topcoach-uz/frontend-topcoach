import { useEffect, useRef, type ReactNode } from 'react';

/** Heading that takes focus when a view replaces another, so the change is announced. */
export function FocusHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}

export function StatusPage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="status-page">
      <FocusHeading>{title}</FocusHeading>
      {children}
    </main>
  );
}

export function ClosedPage({ text, submitUncertain }: { text?: string; submitUncertain?: boolean }) {
  return (
    <StatusPage title={submitUncertain ? 'This link is now closed' : 'This link is no longer available'}>
      {submitUncertain ? (
        <p>
          Your letter was probably received, but we could not confirm it. Please check with the
          student’s counselor.
        </p>
      ) : (
        <p>
          It may have expired, been replaced by a newer email, or already been used to submit a
          letter. Try the link in your most recent email, or ask the student’s counselor for a new
          one.
        </p>
      )}
      {text?.trim() && (
        <div className="copy-block">
          <label htmlFor="closed-text">
            Your text from this page. Copy it now if you want to keep it.
          </label>
          <textarea id="closed-text" readOnly rows={12} value={text} />
        </div>
      )}
    </StatusPage>
  );
}
