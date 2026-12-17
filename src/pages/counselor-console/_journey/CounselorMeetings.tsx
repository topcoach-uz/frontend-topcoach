import { useState } from 'react';
import { Alert, App, Button, Form, Input, Modal, Popconfirm, Segmented, Select } from 'antd';
import { CalendarPlus, MapPin, Plus, Video, X } from 'lucide-react';
import {
  useCancelCounselorMeetingMutation,
  useGetCounselorMeetingsQuery,
  useProposeCounselorMeetingMutation,
  type MeetingProposal,
  type MeetingScope,
  type OrgMeeting,
} from 'src/app/services/orgMeetingsApi';
import {
  confirmedSlot,
  meetingLabels,
  meetingState,
  meetingTimeZone,
  proposalTimes,
  safeMeetingLink,
  slotLabel,
  splitMeetings,
} from 'src/lib/orgMeetings';
import { CcPill } from '../components/CcPill';
import './CounselorMeetings.scss';
import { LoaderBlock } from 'src/components/loader';

type Props = MeetingScope & { studentName: string };

export function ScheduleSessionButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        className="cc-profile-action-btn"
        type="primary"
        icon={<CalendarPlus size={16} aria-hidden />}
        onClick={() => setOpen(true)}
      >
        Schedule a session
      </Button>
      {open && (
        <ScheduleDialog key={`${props.orgId}:${props.userId}`} {...props} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function ScheduleDialog({ orgId, userId, studentName, onClose }: Props & { onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<MeetingProposal>();
  const mode = Form.useWatch('mode', form) ?? 'online';
  const [send, { isLoading }] = useProposeCounselorMeetingMutation();
  const [error, setError] = useState('');

  async function submit(values: MeetingProposal) {
    if (isLoading) return;
    const times = proposalTimes(values.slots, values.durationMin);
    if (!times.slots) {
      setError(times.error);
      return;
    }
    const proposal: MeetingProposal = {
      title: values.title.trim(),
      agenda: values.agenda?.trim() || undefined,
      durationMin: values.durationMin,
      mode: values.mode,
      ...(values.mode === 'online'
        ? { meetingUrl: values.meetingUrl?.trim() }
        : { location: values.location?.trim() }),
      slots: times.slots,
    };
    try {
      await send({ orgId, userId, proposal }).unwrap();
      message.success(`Invitation sent to ${studentName}. They can confirm a time in My sessions.`);
      onClose();
    } catch (cause) {
      const status = (cause as { status?: number })?.status;
      setError(status === 409
        ? 'A time conflicts with another session. Choose different times.'
        : status === 403
          ? 'You no longer have access to schedule a session for this student.'
          : 'Could not verify the invitation. Check your sessions before sending again.');
    }
  }

  return (
    <Modal
      open
      centered
      width={540}
      className="cc-meeting-dialog"
      title="Schedule a session"
      okText="Send invitation"
      confirmLoading={isLoading}
      onOk={() => form.submit()}
      onCancel={onClose}
      closable={!isLoading}
      maskClosable={!isLoading}
      keyboard={!isLoading}
      cancelButtonProps={{ disabled: isLoading }}
    >
      <p>Offer two or three times. {studentName} can choose one to confirm the session.</p>
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        disabled={isLoading}
        initialValues={{ mode: 'online', durationMin: 30, slots: ['', ''] }}
        onFinish={submit}
        onValuesChange={() => setError('')}
      >
        <Form.Item name="title" label="Session title" rules={[{ required: true, whitespace: true, message: 'Enter a title.' }]}>
          <Input placeholder="Profile review" maxLength={120} />
        </Form.Item>
        <div className="cc-meeting-options">
          <Form.Item name="mode" label="Format">
            <Segmented block options={[
              { label: 'Online', value: 'online', icon: <Video size={14} aria-hidden /> },
              { label: 'Offline', value: 'offline', icon: <MapPin size={14} aria-hidden /> },
            ]} />
          </Form.Item>
          <Form.Item name="durationMin" label="Duration">
            <Select options={[15, 30, 45, 60, 90, 120].map(value => ({ value, label: `${value} min` }))} />
          </Form.Item>
        </div>
        {mode === 'online' ? (
          <Form.Item
            name="meetingUrl"
            key="online"
            label="Google Meet or Zoom link"
            rules={[{ validator: (_, value) => safeMeetingLink(value)
              ? Promise.resolve()
              : Promise.reject(new Error('Enter an HTTPS link to Google Meet or Zoom.')) }]}
          >
            <Input type="url" maxLength={2048} placeholder="https://meet.google.com/…" />
          </Form.Item>
        ) : (
          <Form.Item
            name="location"
            key="offline"
            label="Meeting location"
            rules={[{ required: true, whitespace: true, message: 'Enter a location.' }]}
          >
            <Input maxLength={300} placeholder="School office, room 204" />
          </Form.Item>
        )}
        <fieldset>
          <legend>Proposed times · {meetingTimeZone}</legend>
          <Form.List name="slots">
            {(fields, { add, remove }) => (
              <>
                {fields.map(({ name, key }) => (
                  <div className="cc-meeting-slot" key={key}>
                    <Form.Item name={name} rules={[{ required: true, message: 'Choose a date and time.' }]}>
                      <Input type="datetime-local" aria-label={`Option ${name + 1}`} />
                    </Form.Item>
                    {name === 2 && (
                      <Button type="text" aria-label="Remove third time" icon={<X size={16} />} onClick={() => remove(name)} />
                    )}
                  </div>
                ))}
                {fields.length === 2 && (
                  <Button type="link" icon={<Plus size={14} aria-hidden />} onClick={() => add('')}>Add a third time</Button>
                )}
              </>
            )}
          </Form.List>
        </fieldset>
        <Form.Item name="agenda" label="Note for the student (optional)">
          <Input.TextArea maxLength={1000} rows={2} placeholder="What should they prepare?" />
        </Form.Item>
        {error && <Alert type="error" message={error} role="alert" />}
      </Form>
    </Modal>
  );
}

function MeetingRow({ meeting }: { meeting: OrgMeeting }) {
  const { message } = App.useApp();
  const [cancel, { isLoading }] = useCancelCounselorMeetingMutation();
  const slot = confirmedSlot(meeting);
  const status = meetingState(meeting);
  const link = safeMeetingLink(meeting.meetingUrl);
  const canCancel = status === 'proposed' || (status === 'scheduled' && slot && Date.parse(slot.startsAt) > Date.now());

  async function cancelMeeting() {
    try {
      await cancel({ orgId: meeting.orgId, userId: meeting.studentUserId, meetingId: meeting.id }).unwrap();
      message.success('Session cancelled.');
    } catch {
      message.error('Could not confirm cancellation. Check the session status before trying again.');
    }
  }

  return (
    <article className="cc-meeting-row">
      <div>
        <h4>{meeting.title}</h4>
        <p>{meeting.durationMin} min · {meeting.mode === 'online' ? 'Online' : `Offline · ${meeting.location}`}</p>
        {(slot ? [slot] : meeting.slots).map((s) => (
          <time key={s.id} dateTime={s.startsAt}>{slotLabel(s)}</time>
        ))}
        {meeting.agenda && <p>{meeting.agenda}</p>}
        {status === 'scheduled' && link && <a href={link} target="_blank" rel="noreferrer">Join meeting</a>}
      </div>
      <CcPill variant={status === 'scheduled' ? 'success' : status === 'proposed' ? 'warning' : 'neutral'}>
        {meetingLabels[status]}
      </CcPill>
      {canCancel && (
        <Popconfirm
          title={status === 'scheduled' ? 'Cancel this session?' : 'Withdraw this invitation?'}
          description="The student will see this session as cancelled."
          okText="Yes, cancel"
          cancelText="Keep session"
          onConfirm={cancelMeeting}
          okButtonProps={{ danger: true }}
        >
          <Button loading={isLoading}>Cancel</Button>
        </Popconfirm>
      )}
    </article>
  );
}

export function CounselorMeetings({ orgId, userId, studentName }: Props) {
  const query = useGetCounselorMeetingsQuery({ orgId, userId }, {
    refetchOnMountOrArgChange: true,
    pollingInterval: 60_000,
  });
  const { pending, upcoming, history } = splitMeetings(query.currentData ?? []);
  return (
    <section className="cc-meetings" aria-label="Counselor sessions">
      <h3>Your sessions with {studentName}</h3>
      {query.isError ? (
        <Alert type="error" message="Could not load counselor sessions." action={<Button onClick={query.refetch}>Retry</Button>} />
      ) : !query.currentData ? (
        <LoaderBlock minHeight={100} size={40} />
      ) : !query.currentData.length ? (
        <p>No invitations yet. Use “Schedule a session” to offer a meeting.</p>
      ) : (
        <>
          <p>Times shown in {meetingTimeZone}</p>
          {[...pending, ...upcoming].map((meeting) => <MeetingRow key={meeting.id} meeting={meeting} />)}
          {history.length > 0 && (
            <details>
              <summary>Session history ({history.length})</summary>
              {history.map((meeting) => <MeetingRow key={meeting.id} meeting={meeting} />)}
            </details>
          )}
        </>
      )}
    </section>
  );
}
