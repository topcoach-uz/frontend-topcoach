import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { Letter } from 'src/app/services/recommendationsApi';
import { CcPill } from '../components/CcPill';
import { isOverdue, letterDate, letterStatus, privateSection } from '../_journey/recommendationReview';

function letterLink(orgId: string, letter: Letter) {
  const params = new URLSearchParams({ org: orgId, tab: 'essays', recommendationId: letter.id, from: 'reviews' });
  return '/counselor-console/students/' + encodeURIComponent(letter.studentId) + '?' + params;
}

export function InboxRecommendations({ orgId, letters, allBranches }: {
  orgId: string;
  letters: Letter[];
  allBranches: boolean;
}) {
  return <section {...privateSection()} aria-label="Recommendation letters">
    <p className="cc-inbox-note">
      Recommendation letters assigned to you{allBranches ? '' : ', from all branches'}
    </p>
    <ul className="cc-inbox-list">
      {letters.map(letter => <li key={letter.id}>
        <Link to={letterLink(orgId, letter)}>
          <div className="cc-inbox-copy">
            <strong>{letter.teacherName}{letter.subject && ' · ' + letter.subject}</strong>
            <span>{letter.studentName} · Recommendation letter</span>
          </div>
          <div className="cc-inbox-state">
            <CcPill variant={isOverdue(letter) ? 'danger' : letterStatus[letter.status].variant}>
              {isOverdue(letter) && 'Overdue · '}{letterStatus[letter.status].label}
            </CcPill>
            <span>{letter.dueDate ? 'Due ' + letterDate(letter.dueDate) : 'Updated ' + letterDate(letter.updatedAt)}</span>
          </div>
          <ChevronRight size={16} aria-hidden />
        </Link>
      </li>)}
    </ul>
  </section>;
}
