import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Button, Pagination } from 'antd';
import { ChevronRight, Inbox } from 'lucide-react';
import dayjs from 'dayjs';
import {
  useGetSchoolReviewInboxQuery, type InboxItem, type MaterialKind, type ReviewQueue,
} from 'src/app/services/schoolReviewInboxApi';
import { useCounselorLettersQuery } from 'src/app/services/recommendationsApi';
import { letterQueue } from '../_journey/recommendationReview';
import { InboxRecommendations } from './InboxRecommendations';
import { useCounselorConsole } from '../CounselorConsoleContext';
import { CcPageHead } from '../components/CcPageHead';
import { CcEmpty } from '../components/CcEmpty';
import { CcPill } from '../components/CcPill';
import './ReviewInboxPage.scss';
import { LoaderBlock } from 'src/components/loader';

const tabs = [
  ['review', 'Needs review'], ['available', 'Available drafts & files'],
  ['waiting', 'Waiting'], ['done', 'Reviewed'],
] as const;
const kinds = { all: 'All work', essay: 'Essays', document: 'Documents', task: 'Tasks' } as const;
const status: Record<string, string> = {
  submitted: 'Submitted', approved: 'Approved', assigned: 'Assigned', returned: 'Revision returned',
  feedback_sent: 'Feedback sent', ready: 'Marked ready', review: 'Ready for review',
  revision_requested: 'Revision requested', draft: 'Draft', uploaded: 'Uploaded', updated: 'Updated',
};
const tabsFor = { essay: 'essays', task: 'tasks', document: 'documents' };

function inboxLink(orgId: string, row: InboxItem) {
  const params = new URLSearchParams({ org: orgId, tab: tabsFor[row.kind], [row.kind + 'Id']: row.id, from: 'reviews' });
  return '/counselor-console/students/' + encodeURIComponent(row.userId) + '?' + params;
}

export default function ReviewInboxPage() {
  const { orgId, org, branchId } = useCounselorConsole();
  return orgId ? <SchoolInbox key={orgId + branchId} orgId={orgId} school={org?.name} branchId={branchId} />
    : <CcEmpty title="Choose a school to see your review inbox" />;
}

function SchoolInbox({ orgId, school, branchId }: { orgId: string; school?: string; branchId: string }) {
  const [params, set] = useSearchParams();
  const queue: ReviewQueue = tabs.find(([key]) => key === params.get('queue'))?.[0] ?? 'review';
  const type = params.get('kind');
  const kind: MaterialKind | 'all' = type === 'document' || type === 'task' || type === 'essay' ? type : 'all';
  const lettersOnly = type === 'letter';
  const requested = params.get('page') ?? '';
  const page = /^[1-9]\d{0,5}$/.test(requested) ? Number(requested) : 1;
  function navigate(name: string, value: string) {
    const next = new URLSearchParams(params);
    next.set('org', orgId);
    next.delete('page');
    next.set(name, value);
    set(next);
  }
  const { currentData: data, isFetching, isError, refetch } = useGetSchoolReviewInboxQuery(
    { orgId, branchId, queue, kind, page },
    { refetchOnMountOrArgChange: true, pollingInterval: 60_000, skip: lettersOnly },
  );
  const showLetters = kind === 'all';
  const letters = useCounselorLettersQuery({ orgId }, {
    refetchOnMountOrArgChange: true, pollingInterval: 60_000, skip: !showLetters,
  });
  const allLetters = showLetters && !letters.isError ? letters.currentData : undefined;
  const lettersPending = showLetters && !letters.isError && !allLetters;
  // Letters aren't paginated by the inbox API, so they lead the first page.
  const letterRows = lettersOnly || page === 1
    ? (allLetters ?? []).filter(l => letterQueue(l.status) === queue).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    : [];
  const lettersFailed = showLetters && letters.isError;
  function count(key: ReviewQueue) {
    if (lettersPending || (lettersOnly ? lettersFailed : isError || !data)) return null;
    return (lettersOnly ? 0 : data?.counts[key] ?? 0)
      + (allLetters?.filter(l => letterQueue(l.status) === key).length ?? 0);
  }
  const total = data?.counts[queue] ?? 0;
  const hint = queue === 'available' ? 'You can start a review from a saved draft or uploaded file.'
    : queue === 'waiting' ? 'Track assignments, revision requests and letters with teachers by due date.'
    : queue === 'done' ? 'Open an item to see your most recent review.'
    : 'Review students’ returned essays, drafts marked ready, task submissions and recommendation requests.';
  return <div className="cc-inbox">
    <CcPageHead eyebrow="Students" title="Review inbox" orgName={school} lead={hint} />
    <div className="cc-inbox-tools">
      <nav aria-label="Review status">
        {tabs.map(([key, title]) => <button key={key} type="button"
          aria-current={queue === key ? 'page' : undefined} onClick={() => navigate('queue', key)}>
          {title} {count(key) != null && <span>{count(key)}</span>}
        </button>)}
      </nav>
      <select aria-label="Filter by work type" value={lettersOnly ? 'letter' : kind} onChange={e => navigate('kind', e.currentTarget.value)}>
        {Object.entries(kinds).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
        <option value="letter">Recommendation letters</option>
      </select>
    </div>
    {lettersFailed && <Alert type="error" message="Couldn’t load recommendation letters"
      action={<Button onClick={() => letters.refetch()}>Try again</Button>} />}
    {letterRows.length > 0 && <InboxRecommendations orgId={orgId} letters={letterRows} allBranches={branchId === 'all'} />}
    {lettersOnly ? lettersPending ? <LoaderBlock minHeight={240} />
      : !lettersFailed && !letterRows.length && <CcEmpty icon={<Inbox size={22} />} title="No recommendation letters here" />
      : isError ? <Alert type="error" message="Couldn’t load reviews"
      action={<Button onClick={() => refetch()}>Try again</Button>} />
      : !data || (!data.items.length && lettersPending) ? <LoaderBlock minHeight={240} />
      : !data.items.length ? (letterRows.length > 0 || (lettersFailed && page === 1)) ? null :
        <CcEmpty icon={<Inbox size={22} />} title={page > 1 ? 'No more items on this page' : queue === 'review' ? 'No work waiting for review' : 'No matching work'}
          action={page > 1 ? <Button onClick={() => navigate('page', '1')}>First page</Button> :
            queue === 'review' && data.counts.available > 0 ? <Button onClick={() => navigate('queue', 'available')}>Browse drafts and files</Button> : undefined} />
      : <>
        <ul className="cc-inbox-list" aria-busy={isFetching}>
          {data.items.map(row => <li key={row.kind + row.id}>
            <Link to={inboxLink(orgId, row)}>
              <div className="cc-inbox-copy">
                <strong>{row.title || 'Untitled essay'}</strong>
                <span>{row.studentName} · {kinds[row.kind]}</span>
              </div>
              <div className="cc-inbox-state">
                <CcPill variant={row.overdue ? 'danger' : queue === 'review' ? 'accent' : queue === 'done' ? 'success' : 'neutral'}>
                  {row.overdue ? 'Overdue' : status[row.status] ?? row.status}
                </CcPill>
                <span>{queue === 'waiting' && row.dueDate ? 'Due ' + dayjs(row.dueDate).format('D MMM YYYY')
                  : 'Updated ' + dayjs(row.updatedAt).format('D MMM YYYY')}</span>
              </div>
              <ChevronRight size={16} aria-hidden />
            </Link>
          </li>)}
        </ul>
        {total > data.pageSize && <Pagination current={page} pageSize={data.pageSize} total={total}
          showSizeChanger={false} onChange={p => navigate('page', String(p))} />}
      </>}
  </div>;
}
