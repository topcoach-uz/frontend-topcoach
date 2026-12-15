import type { MeetingSlot, OrgMeeting } from 'src/app/services/orgMeetingsApi';

export function safeMeetingLink(value?: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      (url.hostname === 'meet.google.com' ||
        url.hostname === 'zoom.us' ||
        url.hostname.endsWith('.zoom.us'))
      ? url.href
      : null;
  } catch {
    return null;
  }
}

// datetime-local inputs represent wall time in the browser's timezone.
// Reject times that silently roll forward during a daylight saving change.
export function proposalTimes(values: string[], durationMin: number, now = Date.now()) {
  if (values.length < 2 || values.length > 3) return { error: 'Offer two or three times.' };
  const starts = values.map((v) => new Date(v));
  if (starts.some((d, index) => {
    if (!Number.isFinite(d.getTime())) return true;
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 16) !== values[index];
  })) return { error: 'Enter a valid date and time for each option.' };
  starts.sort((a, b) => a.getTime() - b.getTime());
  if (starts[0].getTime() <= now) return { error: 'All options must start in the future.' };
  if (starts.some((d, i) => i > 0 && d.getTime() - starts[i - 1].getTime() < durationMin * 60_000)) {
    return { error: 'Choose different times that do not overlap.' };
  }
  return { slots: starts.map((d) => d.toISOString()) };
}

export const meetingTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const startFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const endFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export function slotLabel(slot: MeetingSlot) {
  const start = new Date(slot.startsAt);
  const end = new Date(slot.endsAt);
  const endLabel = start.toDateString() === end.toDateString() ? endFormat.format(end) : startFormat.format(end);
  return `${startFormat.format(start)} – ${endLabel}`;
}

export function confirmedSlot(meeting: OrgMeeting) {
  return meeting.slots.find((s) => s.id === meeting.confirmedSlotId);
}

export function meetingState(meeting: OrgMeeting, now = Date.now()) {
  if (meeting.status === 'scheduled') {
    const slot = confirmedSlot(meeting);
    if (slot && Date.parse(slot.endsAt) <= now) return 'past';
  }
  if (meeting.status === 'proposed' && !meeting.slots.some((s) => Date.parse(s.startsAt) > now)) return 'expired';
  return meeting.status;
}

export const meetingLabels = {
  proposed: 'Awaiting reply',
  scheduled: 'Confirmed',
  declined: 'Declined',
  expired: 'Expired',
  cancelled: 'Cancelled',
  past: 'Past',
};

export function splitMeetings(meetings: OrgMeeting[], now = Date.now()) {
  const pending: OrgMeeting[] = [];
  const upcoming: OrgMeeting[] = [];
  const history: OrgMeeting[] = [];
  for (const meeting of meetings) {
    const state = meetingState(meeting, now);
    if (state === 'proposed') pending.push(meeting);
    else if (state === 'scheduled') upcoming.push(meeting);
    else history.push(meeting);
  }
  const start = (meeting: OrgMeeting) => Date.parse(confirmedSlot(meeting)?.startsAt ?? meeting.createdAt);
  upcoming.sort((a, b) => start(a) - start(b));
  history.sort((a, b) => start(b) - start(a));
  return { pending, upcoming, history };
}
