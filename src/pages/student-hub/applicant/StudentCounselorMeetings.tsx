import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, App, Button, Popconfirm, Radio } from 'antd';
import { ArrowUpRight } from 'lucide-react';
import {
  useGetMyCounselorMeetingsQuery,
  useRespondToCounselorMeetingMutation,
  type OrgMeeting,
} from 'src/app/services/orgMeetingsApi';
import {
  confirmedSlot,
  meetingLabels,
  meetingState,
  meetingTimeZone,
  safeMeetingLink,
  slotLabel,
  splitMeetings,
} from 'src/lib/orgMeetings';
import './studentSessionCards.scss';
import { LoaderBlock } from 'src/components/loader';
import { schoolLabelFor } from './schoolTaskLabels';

function StudentMeeting({ meeting }: { meeting: OrgMeeting }) {
  const label = schoolLabelFor(meeting.studentUserId);
  const { message } = App.useApp();
  const [slotId, selectSlot] = useState('');
  const [reply, { isLoading, isSuccess }] = useRespondToCounselorMeetingMutation();
  const [error, setError] = useState('');
  const status = meetingState(meeting);
  const slot = confirmedSlot(meeting);
  const pending = status === 'proposed';
  const scheduled = status === 'scheduled';
  const active = pending || scheduled;
  const link = safeMeetingLink(meeting.meetingUrl);
  const available = meeting.slots.filter((s) => Date.parse(s.startsAt) > Date.now());
  const selected = available.find((s) => s.id === slotId);
  const locked = isLoading || isSuccess;

  async function respond(action: 'confirm' | 'decline') {
    if (locked) return;
    const ids = { userId: meeting.studentUserId, meetingId: meeting.id };
    if (action === 'confirm' && (!selected || Date.parse(selected.startsAt) <= Date.now())) {
      setError('That time has passed. Choose another option.');
      return;
    }
    setError('');
    try {
      await reply(action === 'confirm' ? { ...ids, action, slotId } : { ...ids, action }).unwrap();
      message.success(action === 'confirm' ? 'Session confirmed.' : 'Invitation declined.');
    } catch (cause) {
      setError((cause as { status?: number })?.status === 409
        ? 'That option is no longer available. Check the session and choose another time.'
        : 'Could not confirm your response. Check the session before trying again.');
      selectSlot('');
    }
  }

  return (
    <article className={`st-scard st-counselor-session st-scard--${active ? 'live' : 'plain'}`}>
      <div className="st-scard-top">
        <h3>{meeting.title}</h3>
        <span className={`st-pill st-pill--${pending ? 'warning' : scheduled ? 'success' : 'neutral'}`}>
          {pending ? 'Invitation' : meetingLabels[status]}
        </span>
      </div>
      <p>{label(meeting.counselorName)} · {label(meeting.organizationName)}</p>
      <p>{meeting.durationMin} min · {meeting.mode === 'online' ? 'Online' : `Offline · ${meeting.location}`}</p>
      {slot && <time dateTime={slot.startsAt}>{slotLabel(slot)}</time>}
      {meeting.agenda && <div className="st-scard-note">{meeting.agenda}</div>}
      {pending && (
        <>
          <fieldset>
            <legend>Choose a time</legend>
            <Radio.Group
              name={`session-${meeting.id}`}
              value={selected?.id}
              disabled={locked}
              onChange={(event) => { selectSlot(event.target.value); setError(''); }}
            >
              {available.map((option) => (
                <Radio key={option.id} value={option.id}>
                  <time dateTime={option.startsAt}>{slotLabel(option)}</time>
                </Radio>
              ))}
            </Radio.Group>
          </fieldset>
          {error && <Alert type="error" message={error} role="alert" />}
          <div className="st-scard-actions">
            <Button type="primary" onClick={() => respond('confirm')} disabled={!selected || locked}>
              Confirm time
            </Button>
            <Popconfirm
              title="Decline this invitation?"
              description="Your counselor will see that none of the times work."
              okText="Decline"
              cancelText="Go back"
              onConfirm={() => respond('decline')}
            >
              <Button disabled={locked}>Decline</Button>
            </Popconfirm>
          </div>
        </>
      )}
      {scheduled && link && (
        <a className="st-scard-meet" href={link} target="_blank" rel="noreferrer">
          Join meeting <ArrowUpRight size={14} aria-hidden />
          <span className="applicant-sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </article>
  );
}

export function StudentCounselorMeetings({ userId }: { userId: string }) {
  const [search] = useSearchParams();
  const target = search.get('meeting');
  const query = useGetMyCounselorMeetingsQuery(userId, { refetchOnMountOrArgChange: true, pollingInterval: 60_000 });
  if (query.isError) {
    return (
      <Alert type="error" message="Could not load counselor sessions." action={<Button onClick={query.refetch}>Retry</Button>} />
    );
  }
  if (!query.currentData) return <LoaderBlock minHeight={64} size={32} />;
  const selected = query.currentData.find((meeting) => meeting.id === target);
  const { pending, upcoming, history } = splitMeetings(query.currentData.filter((m) => m !== selected));
  const visible = [...(selected ? [selected] : []), ...pending, ...upcoming];
  if (!query.currentData.length && !target) return null;

  return (
    <section className="st-sessions st-counselor" aria-labelledby="sessions-counselor">
      <h2 id="sessions-counselor">School counselor sessions</h2>
      {target && !selected && <p className="st-empty">This invitation is no longer available.</p>}
      {!!query.currentData.length && <p>Times shown in {meetingTimeZone}</p>}
      <div className="st-sched-grid">
        {visible.map((meeting) => <StudentMeeting key={meeting.id} meeting={meeting} />)}
      </div>
      {history.length > 0 && (
        <details>
          <summary>Session history ({history.length})</summary>
          <div className="st-sched-grid">
            {history.map((meeting) => <StudentMeeting key={meeting.id} meeting={meeting} />)}
          </div>
        </details>
      )}
    </section>
  );
}
