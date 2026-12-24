import type { Invitation } from './api';

const QUESTIONS: [key: string, label: string][] = [
  ['whyTeacher', 'Why they asked you'],
  ['proudWork', 'Work they are proud of'],
  ['challenge', 'A challenge they worked through'],
  ['contribution', 'How they contributed in class'],
  ['activities', 'Activities'],
  ['awards', 'Awards'],
  ['goals', 'Goals'],
  ['traits', 'Qualities they hope you noticed'],
  ['context', 'Helpful context'],
  ['emphasis', 'What they would like you to emphasise'],
];

export function StudentAnswers({ invitation }: { invitation: Invitation }) {
  const answered = QUESTIONS.filter(([key]) => invitation.answers[key]?.trim());
  return (
    <section className="answers" aria-labelledby="answers-title">
      <h2 id="answers-title">Notes from {invitation.studentName || 'your student'}</h2>
      <p className="muted">For reference. Use whatever helps, in your own words.</p>
      {answered.length ? (
        <dl>
          {answered.map(([key, label]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{invitation.answers[key]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>No notes were included.</p>
      )}
    </section>
  );
}
