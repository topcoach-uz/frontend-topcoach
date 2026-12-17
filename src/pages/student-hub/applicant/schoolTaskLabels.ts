import { walkthroughSchoolName, withoutDemoPrefix } from 'src/lib/walkthroughLabels';

// Use the short names on student cards, keeping the original records for
// review history, editing, and routing messages.
export function schoolTaskLabels(school: string, name: string) {
  const exampleSchool = school === 'TopCoach Demo School';
  const exampleCounselor = exampleSchool && name === 'Demo Counselor';
  return {
    school: walkthroughSchoolName(school),
    name: exampleCounselor ? 'Counselor' : name,
    text: (value: string) => exampleCounselor ? withoutDemoPrefix(value) : value,
  };
}
