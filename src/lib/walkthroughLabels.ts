// Format walkthrough records for display only. Preserve the original values for edits.
export function walkthroughSchoolName(school: string) {
  return school === 'TopCoach Demo School' ? 'TopCoach School' : school;
}

export function withoutDemoPrefix(text: string) {
  return text.replace(/^DEMO\s*·\s*/, '');
}
