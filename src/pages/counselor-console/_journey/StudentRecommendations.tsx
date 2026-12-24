import { Alert, Button } from 'antd';
import { ArrowLeft, Mail } from 'lucide-react';
import { useCounselorLettersQuery } from 'src/app/services/recommendationsApi';
import { LoaderBlock } from 'src/components/loader';
import { CcEmpty } from '../components/CcEmpty';
import { CcPill } from '../components/CcPill';
// Keep the extension: recommendationReview.ts would win on case-insensitive disks.
import { RecommendationReview } from './RecommendationReview.tsx';
import { isDenied, isOverdue, letterDate, letterQueue, letterStatus, privateSection } from './recommendationReview';

export function StudentRecommendations({ orgId, userId, selectedId, onSelect }: {
  orgId: string;
  userId: string;
  selectedId: string | null;
  onSelect: (id?: string) => void;
}) {
  const query = useCounselorLettersQuery({ orgId, studentId: userId }, {
    refetchOnMountOrArgChange: true, pollingInterval: selectedId ? 30_000 : 0,
  });
  const denied = query.isError && isDenied(query.error);
  // A failed background refresh must not discard feedback that is being written.
  const letters = denied ? undefined : query.currentData?.filter(l => l.studentId === userId && l.status !== 'draft');
  const retry = <Button onClick={() => query.refetch()}>Try again</Button>;
  const failure = denied ? <CcEmpty tone="danger" title="You don’t have access to these requests" />
    : <CcEmpty tone="danger" title="Couldn’t load recommendation requests" action={retry} />;
  const warning = query.isError && letters && <Alert type="warning"
    message="Couldn’t refresh recommendation requests" action={retry} />;

  if (selectedId) {
    const selected = letters?.find(l => l.id === selectedId);
    return <>
      <button type="button" className="cc-detail-link" onClick={() => onSelect()}>
        <ArrowLeft size={15} /> All essays and letters
      </button>
      {warning}
      {selected ? <RecommendationReview key={selected.id} letter={selected} orgId={orgId}
        refreshing={query.isFetching} refresh={() => { void query.refetch(); }} />
        : letters ? <CcEmpty title="This request is unavailable"
          text="The student may have withdrawn it, or it’s assigned to another counselor." />
        : query.isError ? failure : <LoaderBlock minHeight={160} />}
    </>;
  }

  return <section {...privateSection('cc-profile-card cc-rec-list')} aria-label="Recommendation requests">
    <div className="cc-profile-card-head"><h2 className="cc-profile-card-title">Recommendation requests</h2></div>
    {warning}
    {!letters ? query.isError ? failure : <LoaderBlock minHeight={140} size={40} />
      : !letters.length ? <CcEmpty icon={<Mail size={20} />} title="No recommendation requests for you"
        text="Requests this student sends you for review will appear here." />
      : letters.map(letter => {
        const action = letterQueue(letter.status) === 'review' ? 'Review' : 'View';
        return <div key={letter.id} className="cc-detail-row">
          <Mail size={18} />
          <div className="cc-detail-copy">
            <strong>{letter.teacherName}</strong>
            <span>{[letter.subject, letter.dueDate ? 'Due ' + letterDate(letter.dueDate) : 'No due date']
              .filter(Boolean).join(' · ')}</span>
          </div>
          {isOverdue(letter) && <CcPill variant="danger">Overdue</CcPill>}
          <CcPill variant={letterStatus[letter.status].variant}>{letterStatus[letter.status].label}</CcPill>
          <Button aria-label={action + ' request to ' + letter.teacherName}
            onClick={() => onSelect(letter.id)}>{action}</Button>
        </div>;
      })}
  </section>;
}
