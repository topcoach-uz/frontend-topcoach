import { usesSchoolAliases } from 'src/lib/schoolDisplay';
import { BookOpenText, TriangleAlert } from 'lucide-react';
import {
  type GetStudentProgramsArgs,
  type StudentIeltsDetail,
  useGetStudentIeltsDetailQuery,
} from 'src/app/services/counselorConsoleApi';
import {
  ProgramCard,
  ProgramMessage,
  ProgramRetry,
  ProgramTab,
} from './programChrome';
import { LoaderBlock } from 'src/components/loader';

const skills = {
  reading: 'Reading',
  listening: 'Listening',
  writing: 'Writing',
  speaking: 'Speaking',
};

const stateLabels = {
  scored: 'Scored',
  saved: 'Submitted',
  processing: 'Awaiting feedback',
  failed: 'Feedback unavailable',
  assessed: 'Feedback ready',
};

const band = (value: number | null) => value == null ? '—' : value.toFixed(1);
const date = (time: string | null) =>
  time ? new Date(time).toLocaleDateString('en-US', { dateStyle: 'medium' }) : '—';

function testName({ testType, book, test }: StudentIeltsDetail['recent'][number]) {
  if (!testType || !book || !test) return '—';
  const title = book === 'eg' ? 'Exam Essentials' : book === 'og' ? 'Official Guide' : `Book ${book}`;
  const type = testType === 'academic' ? 'Academic' : 'General Training';
  return `${type} · ${title}, test ${test}`;
}

export default function IeltsPrepTab({ orgId, userId, showDemoLabel }: GetStudentProgramsArgs & { showDemoLabel?: boolean }) {
  const { currentData: data, isError, isFetching, refetch } =
    useGetStudentIeltsDetailQuery({ orgId, userId }, { refetchOnMountOrArgChange: 60 });

  if (isError) {
    return (
      <ProgramMessage
        icon={<TriangleAlert size={20} />}
        title="Couldn’t load IELTS progress"
        text="Try loading the student’s practice results again."
        tone="danger"
        action={<ProgramRetry onClick={refetch} />}
      />
    );
  }
  if (!data) return <LoaderBlock minHeight={240} />;
  if (!data.recent.length) {
    return (
      <ProgramMessage
        icon={<BookOpenText size={20} />}
        title="No IELTS submissions yet"
        text="Reading, listening, writing and speaking practice appears here after the student submits a response."
      />
    );
  }
  return (
    <ProgramTab program="IELTS" busy={isFetching}>
      <ProgramCard
        eyebrow="IELTS"
        title="Practice by skill"
        sub={showDemoLabel
          ? usesSchoolAliases(userId) ? 'Fictional sample results.' : 'Fictional sample results for this demo student.'
          : 'Bands are practice estimates. Writing is scored per task. Speaking receives feedback only.'}
        flush
      >
        <div className="cc-ptab-scroll">
          <table className="cc-ptab-table" aria-label="IELTS practice by skill">
            <thead>
              <tr>
                <th>Skill</th>
                <th>Attempts</th>
                <th>Latest band</th>
                <th>Best band</th>
                <th>Last activity</th>
              </tr>
            </thead>
            <tbody>
              {data.skills.map((row) => (
                <tr key={row.skill}>
                  <th scope="row">{skills[row.skill]}</th>
                  <td>{row.attempts}</td>
                  <td>{band(row.latestBand)}</td>
                  <td>{band(row.bestBand)}</td>
                  <td>{date(row.lastActivity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ProgramCard>
      <ProgramCard
        eyebrow="IELTS"
        title="Recent submissions"
        sub="Up to five recent submissions per skill. Reading and listening tests have 40 questions each."
        flush
      >
        <div className="cc-ptab-scroll cc-ptab-scroll--tall">
          <table className="cc-ptab-table" aria-label="Recent IELTS submissions">
            <thead>
              <tr>
                <th>Date</th>
                <th>Skill</th>
                <th>Test</th>
                <th>Result</th>
                <th>Band</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((row) => (
                <tr key={row.id}>
                  <td>{date(row.createdAt)}</td>
                  <th scope="row">{skills[row.skill]}</th>
                  <td>{testName(row)}</td>
                  <td>
                    {row.correct != null
                      ? `${row.correct} correct · ${row.answered} answered`
                      : stateLabels[row.state]}
                  </td>
                  <td>{band(row.band)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ProgramCard>
    </ProgramTab>
  );
}
