import { baseUrl } from 'src/app/services/api/const';

export interface Invitation {
  studentName: string;
  teacherName: string;
  subject: string;
  grades: string;
  dueDate: string;
  answers: Record<string, string | undefined>;
  text: string;
  version: number;
  status: string;
}

export type InvitationErrorKind = 'closed' | 'conflict' | 'invalid' | 'busy' | 'unavailable';

export class InvitationError extends Error {
  readonly kind: InvitationErrorKind;

  constructor(kind: InvitationErrorKind) {
    super(`Recommendation invitation: ${kind}`);
    this.name = 'InvitationError';
    this.kind = kind;
  }
}

const REQUEST_TIMEOUT_MS = 20_000;

function kindForStatus(status: number): InvitationErrorKind {
  if (status === 409) return 'conflict';
  if ([401, 403, 404, 410].includes(status)) return 'closed';
  if ([400, 413, 422].includes(status)) return 'invalid';
  if (status === 429) return 'busy';
  return 'unavailable';
}

async function post(action: 'open' | 'save' | 'submit', body: object): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    // Plain fetch on purpose: the app's clients attach sessions and telemetry.
    const response = await fetch(`${baseUrl}/recommendation-invitations/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!response.ok) throw new InvitationError(kindForStatus(response.status));
    return await response.json();
  } catch (error) {
    throw error instanceof InvitationError ? error : new InvitationError('unavailable');
  } finally {
    clearTimeout(timeout);
  }
}

function toInvitation(value: unknown): Invitation {
  const data = value as Partial<Invitation> | null;
  if (!data || typeof data.version !== 'number') throw new InvitationError('unavailable');
  return {
    studentName: data.studentName ?? '',
    teacherName: data.teacherName ?? '',
    subject: data.subject ?? '',
    grades: data.grades ?? '',
    dueDate: data.dueDate ?? '',
    answers: data.answers ?? {},
    text: data.text ?? '',
    version: data.version,
    status: data.status ?? '',
  };
}

export const invitationClient = {
  async open(token: string): Promise<Invitation> {
    return toInvitation(await post('open', { token }));
  },
  async save(token: string, version: number, text: string): Promise<Invitation> {
    return toInvitation(await post('save', { token, version, text }));
  },
  async submit(token: string, version: number, text: string): Promise<void> {
    const result = (await post('submit', { token, version, text, attested: true })) as {
      submitted?: boolean;
    } | null;
    if (result?.submitted !== true) throw new InvitationError('unavailable');
  },
};

export type InvitationClient = typeof invitationClient;
