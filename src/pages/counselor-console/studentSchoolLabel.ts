import { schoolLabel, usesSchoolAliases } from 'src/lib/schoolDisplay';

const unchanged = (name: string) => name;

/** Limit school and staff display names to the current student record. */
export function studentSchoolLabel(userId?: string) {
  return usesSchoolAliases(userId) ? schoolLabel : unchanged;
}
