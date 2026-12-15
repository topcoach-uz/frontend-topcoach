import type { ReactElement } from 'react';
import type { CreateIeltsAttempt, CreateIeltsSubmission, IeltsSubmission } from 'src/app/services/ieltsPracticeApi';
export interface IeltsWorkspaceProps {
  path: string;
  navigate: (path: string) => void;
  href: (path: string) => string;
  profile: { name: string; email: string };
  storagePrefix: string;
  onStorageError?: () => void;
  onRecordAttempt?: (attempt: CreateIeltsAttempt) => void;
  /** GET ielts-content/catalog; undefined while loading/unavailable (shows everything). */
  catalog?: { types: Record<string, Record<string, Record<string, string[]>>> };
  speakingLibrary?: { data?: any; loading: boolean; error: boolean; retry: () => unknown };
  writingLibrary?: { data?: any; loading: boolean; error: boolean; retry: () => unknown };
  readingLibrary?: { data?: any; loading: boolean; error: boolean; retry: () => unknown };
  listeningLibrary?: { data?: any; loading: boolean; error: boolean; retry: () => unknown };
  assessmentApi?: { list: (key: string) => Promise<IeltsSubmission[]>; create: (body: CreateIeltsSubmission) => Promise<IeltsSubmission>;
    upload: (id: string, question: number, blob: Blob) => Promise<{ id: string }>; assess: (id: string) => Promise<IeltsSubmission>; audio: (id: string) => Promise<Blob> };
}
/** Preserved JSX fixture renderer, mounted by the typed TopCoach adapter. */
export default function IeltsWorkspace(props: IeltsWorkspaceProps): ReactElement;
