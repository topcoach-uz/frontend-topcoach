import { Alert, Button } from 'antd';
import dayjs from 'dayjs';
import type { GetStudentProgramsArgs } from 'src/app/services/counselorConsoleApi';
import {
  useGetStudentAcademicDetailQuery,
  useGetStudentCommunityDetailQuery,
} from 'src/app/services/studentProgramDetailsApi';
import { ProgramCard, ProgramTab } from './programChrome';
import { LoaderBlock } from 'src/components/loader';

const date = (value: string | null) => value ? dayjs(value).format('D MMM YYYY') : '—';
const label = (value: string) => value.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

function Facts({ items }: { items: [string, string | number][] }) {
  return <dl className="cc-program-facts">
    {items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl>;
}

function Retry({ retry }: { retry: () => void }) {
  return <Alert type="error" message="Couldn’t load program details"
    action={<Button onClick={retry}>Try again</Button>} />;
}

export function CommunityDetails(scope: GetStudentProgramsArgs) {
  const { currentData: data, isError, refetch } = useGetStudentCommunityDetailQuery(scope);
  if (isError) return <Retry retry={refetch} />;
  if (!data) return <LoaderBlock minHeight={160} />;

  return <ProgramTab program="Community">
    <ProgramCard eyebrow="Community" title="Participation">
      <Facts items={[
        ['Posts', data.posts], ['Comments', data.comments], ['Likes received', data.likesReceived],
        ['Last contribution', data.lastContributionAt ? date(data.lastContributionAt) : 'No posts or comments yet'],
      ]} />
    </ProgramCard>
    <ProgramCard eyebrow="School" title="Membership and activity">
      <Facts items={[
        ['School membership', data.active ? 'Active' : 'Inactive'], ['Joined school', date(data.joinedAt)],
        ['Pairing expires', data.pairingExpiresAt ? date(data.pairingExpiresAt) : 'No end date'],
        ['Active days on TopCoach', data.activeDays30 + ' in the last 30 days'],
        ['Last active on TopCoach', date(data.lastActiveDate)],
      ]} />
    </ProgramCard>
  </ProgramTab>;
}

type Props = GetStudentProgramsArgs & { program: string; summaryOnly: boolean };

export function AcademicDetails({ summaryOnly, ...scope }: Props) {
  const { currentData: data, isError, refetch } = useGetStudentAcademicDetailQuery(scope);
  if (isError) return <Retry retry={refetch} />;
  if (!data) return <LoaderBlock minHeight={160} />;
  const facts: [string, string | number][] = [['Start date', date(data.startsAt)]];
  if (data.teachingEndsAt) facts.push(['Teaching ends', date(data.teachingEndsAt)]);
  if (data.accessEndsAt) facts.push(['Access ends', date(data.accessEndsAt)]);
  if (data.allocatedMinutes != null) facts.push(['Mentoring allowance', data.allocatedMinutes + ' min']);
  if (data.mentors.length) facts.push(['Mentors', data.mentors.map(m =>
    m.role === 'legacy' ? m.name : m.name + ' (' + label(m.role) + ')').join(', ')]);

  const groups = [
    { summary: true, title: data.mentors.length ? 'Mentor progress' : 'Program progress', items: data.progress.map(p => ({
      id: p.key, name: label(p.key), status: Math.round(p.percent) + '%',
    })) },
    { title: 'Sessions', items: data.lessons.map(s => ({
      id: s.id, name: dayjs(s.dateTime).format('D MMM YYYY, HH:mm'),
      status: [label(s.outcome), label(s.attendance), s.durationMinutes == null ? '' : s.durationMinutes + ' min'].filter(Boolean).join(' · '),
    })) },
    { title: 'Tasks', items: data.tasks.map(t => ({
      id: t.id, name: t.title, status: label(t.status) + (t.deadline ? ' · Due ' + date(t.deadline) : ''),
    })) },
    { title: 'Milestones', items: data.milestones.map(m => ({
      id: m.id, name: m.label, status: (m.done ? 'Complete' : 'Open') + (m.date ? ' · ' + date(m.date) : ''),
    })) },
  ];

  return <section className="cc-profile-card">
    <div className="cc-profile-card-head"><h3 className="cc-profile-card-title">Enrollment</h3></div>
    <Facts items={facts} />
    {groups.map(({ title, items, summary }) => (!summaryOnly || summary) && items.length > 0 &&
      <details key={title} className="cc-program-history" open={items.length <= 4}>
        <summary>{title} ({items.length})</summary>
        {items.map(item => <div key={item.id}>
          <strong>{item.name}</strong><span>{item.status}</span>
        </div>)}
      </details>)}
    {!summaryOnly && groups.every(g => !g.items.length) && !['admissions', 'research', 'research_prep'].includes(scope.program) &&
      <p>No sessions, tasks or milestones have been recorded for this enrollment yet.</p>}
  </section>;
}
