import { InvitationError, invitationClient, type Invitation, type InvitationClient } from './api';

export interface DraftSnapshot {
  phase: 'editing' | 'submitting' | 'conflict' | 'closed' | 'submitted';
  text: string;
  saveState: 'saved' | 'pending' | 'saving' | 'error';
  saveProblem: string;
  submitProblem: string;
  /** The server's copy, present only while phase is 'conflict'. */
  latestText: string;
  /** A submit request was sent but its outcome was never confirmed. */
  submitUncertain: boolean;
}

const DEBOUNCE_MS = 1_200;
const MAX_WAIT_MS = 10_000;
const RETRY_MS = [5_000, 15_000, 30_000, 60_000];

const SAVE_PROBLEMS: Record<string, string> = {
  invalid: 'This version could not be saved. It may be too long. Shorten it, then try again.',
  busy: 'Saving is paused for a moment. We will try again shortly.',
  unavailable: 'Your latest changes are not saved yet. We will keep trying while this page is open.',
};

const SUBMIT_PROBLEMS: Record<string, string> = {
  invalid: 'The letter was not accepted. It may be too long. Go back, edit it and try again.',
  busy: 'Too many attempts just now. Please wait a minute, then submit again.',
  conflict: 'The letter could not be submitted because its saved version changed. Please try again.',
  unavailable: 'We could not confirm that your letter was submitted. Check your connection and try again.',
};

const kindOf = (error: unknown) =>
  error instanceof InvitationError ? error.kind : 'unavailable';

/**
 * Owns the letter text. Requests are strictly serialised, because each save
 * must carry the version returned by the one before it.
 */
export class LetterDraft {
  private snapshot: DraftSnapshot;
  private version: number;
  private savedText: string;
  private latest: Invitation | null = null;
  /** Texts sent without a confirmed reply; the server may already hold one. */
  private unconfirmed = new Set<string>();
  private inFlight: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private dirtySince: number | null = null;
  private failures = 0;
  private disposed = false;
  private listeners = new Set<() => void>();

  constructor(
    private readonly token: string,
    invitation: Invitation,
    private readonly client: InvitationClient = invitationClient,
  ) {
    this.version = invitation.version;
    this.savedText = invitation.text;
    this.snapshot = {
      phase: 'editing',
      text: invitation.text,
      saveState: 'saved',
      saveProblem: '',
      submitProblem: '',
      latestText: '',
      submitUncertain: false,
    };
  }

  getSnapshot = () => this.snapshot;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  hasUnsavedText = () =>
    !['closed', 'submitted'].includes(this.snapshot.phase) && this.snapshot.text !== this.savedText;

  setText = (text: string) => {
    if (this.snapshot.phase !== 'editing') return;
    const saved = text === this.savedText && !this.inFlight && this.unconfirmed.size === 0;
    this.update({ text, saveState: saved ? 'saved' : 'pending', saveProblem: '', submitProblem: '' });
    if (saved) {
      this.dirtySince = null;
      clearTimeout(this.timer);
    } else {
      this.scheduleAutosave();
    }
  };

  /** Saves now. Joins the current request when one is already running. */
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    if (this.inFlight) return this.inFlight;
    const { phase, text } = this.snapshot;
    if (phase !== 'editing') return Promise.resolve();
    if (text === this.savedText && this.unconfirmed.size === 0) return Promise.resolve();
    this.inFlight = this.save(text).finally(() => {
      this.inFlight = null;
      const { phase: nextPhase, saveState } = this.snapshot;
      if (nextPhase === 'editing' && saveState === 'pending') this.scheduleAutosave();
    });
    return this.inFlight;
  };

  submit = async (): Promise<void> => {
    if (this.snapshot.phase !== 'editing' || !this.snapshot.text.trim()) return;
    this.update({ phase: 'submitting', submitProblem: '' });
    if (this.inFlight) await this.inFlight;
    clearTimeout(this.timer);
    if (this.getSnapshot().phase !== 'submitting') return;

    try {
      await this.sendSubmit();
      this.savedText = this.snapshot.text;
      this.update({ phase: 'submitted', text: '' });
    } catch (error) {
      const kind = kindOf(error);
      if (kind === 'closed') {
        this.update({ phase: 'closed' });
        return;
      }
      if (this.getSnapshot().phase === 'conflict') return;
      this.update({
        phase: 'editing',
        submitProblem: SUBMIT_PROBLEMS[kind],
        submitUncertain: this.snapshot.submitUncertain || kind === 'unavailable',
      });
      if (this.hasUnsavedText() && kind !== 'invalid') {
        this.update({ saveState: 'pending' });
        this.schedule(RETRY_MS[0]);
      }
    }
  };

  /** Conflict: overwrite the server's copy with the text on this screen. */
  keepMine = () => {
    if (this.snapshot.phase !== 'conflict' || !this.latest) return;
    this.adopt(this.latest);
    this.update({ phase: 'editing', latestText: '' });
    void this.flush();
  };

  /** Conflict: discard the text on this screen and continue from the server's. */
  useLatest = () => {
    if (this.snapshot.phase !== 'conflict' || !this.latest) return;
    this.update({ phase: 'editing', text: this.latest.text, latestText: '' });
    this.adopt(this.latest);
  };

  dispose = () => {
    if (this.hasUnsavedText()) void this.flush();
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  };

  private async sendSubmit(): Promise<void> {
    try {
      await this.client.submit(this.token, this.version, this.snapshot.text);
    } catch (error) {
      if (kindOf(error) !== 'conflict') throw error;
      // A lost save reply leaves us one version behind. Catch up and send the
      // same confirmed text once more, unless someone else changed the letter.
      if (!(await this.reconcile())) throw error;
      await this.client.submit(this.token, this.version, this.snapshot.text);
    }
  }

  private async save(text: string): Promise<void> {
    this.dirtySince = null;
    this.update({ saveState: 'saving', saveProblem: '' });
    try {
      const saved = await this.client.save(this.token, this.version, text);
      this.adopt({ ...saved, text });
    } catch (error) {
      if (kindOf(error) === 'unavailable') this.unconfirmed.add(text);
      if (kindOf(error) !== 'conflict') {
        this.saveFailed(error);
        return;
      }
      try {
        const resolved = await this.reconcile();
        if (!resolved && this.snapshot.phase !== 'conflict') this.saveFailed(error);
      } catch (reopenError) {
        this.saveFailed(reopenError);
      }
    }
  }

  /**
   * After a 409, fetches the current copy. Returns true when the server holds
   * text we already knew about; otherwise the teacher has to choose.
   */
  private async reconcile(): Promise<boolean> {
    const latest = await this.client.open(this.token);
    if (latest.version === this.version) return false;
    if (
      latest.text === this.savedText ||
      latest.text === this.snapshot.text ||
      this.unconfirmed.has(latest.text)
    ) {
      this.adopt(latest);
      return true;
    }
    this.latest = latest;
    this.update({ phase: 'conflict', latestText: latest.text });
    return false;
  }

  private adopt(current: Invitation) {
    this.version = current.version;
    this.savedText = current.text;
    this.latest = null;
    this.unconfirmed.clear();
    this.failures = 0;
    this.update({
      saveState: this.snapshot.text === current.text ? 'saved' : 'pending',
      saveProblem: '',
    });
  }

  private saveFailed(error: unknown) {
    const kind = kindOf(error);
    if (kind === 'closed') {
      this.update({ phase: 'closed' });
      return;
    }
    this.update({
      saveState: 'error',
      saveProblem: SAVE_PROBLEMS[kind] ?? SAVE_PROBLEMS.unavailable,
    });
    if (kind === 'invalid') return;
    const delay = RETRY_MS[Math.min(this.failures, RETRY_MS.length - 1)];
    this.failures += 1;
    this.schedule(kind === 'busy' ? Math.max(delay, 30_000) : delay);
  }

  /** Debounced, but never later than MAX_WAIT_MS into continuous typing. */
  private scheduleAutosave() {
    const now = Date.now();
    this.dirtySince ??= now;
    this.schedule(Math.max(0, Math.min(DEBOUNCE_MS, this.dirtySince + MAX_WAIT_MS - now)));
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    if (!this.disposed) this.timer = setTimeout(() => void this.flush(), delay);
  }

  private update(change: Partial<DraftSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}
