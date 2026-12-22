import { walkthroughSchoolName } from './walkthroughLabels';

/** Display names only. School membership, routing and author IDs stay unchanged. */
export function usesSchoolAliases(userId?: string | null): boolean {
  return !!userId && userId === import.meta.env.VITE_SCHOOL_ALIAS_STUDENT_ID;
}

export function schoolLabel(text: string): string {
  switch (text) {
    case 'Demo Counselor': return 'Counselor';
    case 'Demo School': return 'School';
    default: return walkthroughSchoolName(text);
  }
}
