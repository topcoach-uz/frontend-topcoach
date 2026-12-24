import type { LetterDraft } from './draft';
import { StatusPage } from './StatusPage';

export function ConflictPage({ draft, mine, latest }: { draft: LetterDraft; mine: string; latest: string }) {
  return (
    <StatusPage title="This letter was changed somewhere else">
      <p>
        A different version was saved, perhaps in another tab or on another device. Choose the one
        to continue with. The other will not be kept.
      </p>
      <div className="versions">
        <section aria-labelledby="mine-title">
          <h2 id="mine-title">On this screen</h2>
          <div className="letter-preview" tabIndex={0} role="region" aria-labelledby="mine-title">
            {mine || 'Empty'}
          </div>
          <button type="button" className="secondary" onClick={draft.keepMine}>
            Continue with this version
          </button>
        </section>
        <section aria-labelledby="latest-title">
          <h2 id="latest-title">Last saved</h2>
          <div className="letter-preview" tabIndex={0} role="region" aria-labelledby="latest-title">
            {latest || 'Empty'}
          </div>
          <button type="button" className="secondary" onClick={draft.useLatest}>
            Continue with the saved version
          </button>
        </section>
      </div>
    </StatusPage>
  );
}
