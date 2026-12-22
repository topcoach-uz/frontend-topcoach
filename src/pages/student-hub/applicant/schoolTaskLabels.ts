import { withoutDemoPrefix } from 'src/lib/walkthroughLabels';
import { schoolLabel, usesSchoolAliases } from 'src/lib/schoolDisplay';

const unchanged = (text: string) => text;

export function schoolLabelFor(studentUserId?: string | null) {
  return usesSchoolAliases(studentUserId) ? schoolLabel : unchanged;
}

// Keep older school task snapshots readable without changing their contents.
export function schoolTaskLabels(userId: string, school: string, name: string) {
  const label = schoolLabelFor(userId);
  const exampleCounselor = usesSchoolAliases(userId) && label(school) === 'TopCoach School' && name === 'Demo Counselor';
  return {
    school: label(school),
    name: label(name),
    text: (value: string) => exampleCounselor ? withoutDemoPrefix(value) : value,
  };
}
