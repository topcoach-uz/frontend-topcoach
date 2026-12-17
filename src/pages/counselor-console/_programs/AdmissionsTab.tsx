import dayjs from 'dayjs';
import { AlertTriangle, BookOpenCheck, ChevronDown, Clock, GraduationCap, TrendingUp } from 'lucide-react';
import {
  type AdmissionsLesson,
  type StudentAdmissionsDetail,
  useGetStudentAdmissionsDetailQuery,
} from 'src/app/services/studentProgramDetailsApi';
import { useGetStudentJourneyDashboardQuery } from 'src/app/services/student-hub/studentJourneyReadonlyApi';
import { GOAL_OPTIONS, INTEREST_OPTIONS, TARGET_UNIVERSITY_OPTIONS, type Option } from 'src/pages/placement-test/profile/_vocab';
import { CollegeList } from '../_journey/StudentMaterials';
import { CcStat } from '../components/CcStat';
import { CcPill } from '../components/CcPill';
import {
  ProgramCard,
  ProgramMessage,
  ProgramRetry,
  ProgramSkeletonCard,
  ProgramSkeletonTiles,
  ProgramTab,
} from './programChrome';
import './AdmissionsTab.scss';

function watchTime(seconds: number) {
  if (seconds < 60) return seconds > 0 ? `${seconds}s` : '0m';
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(' ');
}

function date(value: string) {
  return dayjs(value).format('D MMM YYYY');
}

const types: Record<string, string> = {
  video: 'Video', text: 'Reading', pdf: 'PDF', live_session: 'Live session',
};

function LessonRow({ lesson }: { lesson: AdmissionsLesson }) {
  const { status, quiz, completedAt, lastWatchedAt, timeWatched } = lesson;
  const details = [
    types[lesson.type] ?? lesson.type,
    lesson.submodule,
    timeWatched > 0 && `${watchTime(timeWatched)} watched`,
    completedAt && `Completed ${date(completedAt)}`,
    lastWatchedAt && (!completedAt || date(lastWatchedAt) !== date(completedAt)) &&
      `Last watched ${date(lastWatchedAt)}`,
  ].filter(Boolean);
  return (
    <li className="cc-ptab-row cc-adm-lesson">
      <div>
        <strong>{lesson.title}</strong>
        <div className="cc-adm-meta">{details.join(' · ')}</div>
        {quiz && quiz.total > 0 && (
          <div className="cc-adm-quiz">
            {quiz.answered === 0
              ? `Quiz · ${quiz.total} ${quiz.total === 1 ? 'question' : 'questions'} · Not attempted`
              : <>
                Quiz · {quiz.answered}/{quiz.total} answered · {quiz.correct} correct · {Math.round(quiz.percentage)}% ·{' '}
                {quiz.passed ? 'Passed' : quiz.answered < quiz.total ? 'In progress' : 'Not passed'}
              </>}
          </div>
        )}
      </div>
      {status === 'completed' ? <CcPill variant="success">Completed</CcPill>
        : status === 'in_progress' ? <CcPill variant="accent">In progress · {Math.round(lesson.progress)}%</CcPill>
        : <CcPill>Not started</CcPill>}
    </li>
  );
}

function Course({ detail }: { detail: StudentAdmissionsDetail }) {
  const chapters = detail.modules.filter(chapter => chapter.lessons.length);
  const lessons = chapters.flatMap(chapter => chapter.lessons);
  const included = detail.source === 'included';
  if (!lessons.length) {
    return <ProgramMessage
      icon={<GraduationCap size={20} />}
      title={included ? 'Admissions included' : 'Admissions course'}
      text="No lessons have been published for this course yet."
    />;
  }

  const completed = lessons.filter(l => l.status === 'completed').length;
  const percent = Math.round(100 * completed / lessons.length);
  const watched = lessons.reduce((seconds, l) => seconds + l.timeWatched, 0);
  const latest = Math.max(...lessons.flatMap(l => [l.lastWatchedAt, l.completedAt])
    .map(value => value ? Date.parse(value) || 0 : 0));
  const quizzes = lessons.filter(l => l.quiz && l.quiz.total > 0);
  const passed = quizzes.filter(l => l.quiz?.passed).length;
  const active = lessons.filter(l => l.status === 'in_progress');
  // Prefer resuming a lesson the student has already started, even if an earlier one was skipped.
  const next = active.sort((a, b) => (b.lastWatchedAt ?? '').localeCompare(a.lastWatchedAt ?? ''))[0]
    ?? lessons.find(l => l.status === 'not_started');
  const focus = next ?? lessons[lessons.length - 1];
  const started = completed > 0 || active.length > 0 || watched > 0;
  const enrollment = [
    included ? 'Included access' : 'Admissions course',
    detail.enrolledAt && `Enrolled ${date(detail.enrolledAt)}`,
  ].filter(Boolean).join(' · ');

  return <>
    <div className="cc-stat-grid">
      <CcStat icon={<TrendingUp size={14} />} label="Progress" value={`${percent}%`}
        meta="Lessons completed" tone={!next ? 'good' : 'neutral'} />
      <CcStat icon={<BookOpenCheck size={14} />} label="Lessons" value={`${completed}/${lessons.length}`}
        meta={`${active.length} in progress`} tone="info" />
      <CcStat icon={<Clock size={14} />} label="Time watched" value={watchTime(watched)}
        meta="Total lesson time" />
      <CcStat icon={<GraduationCap size={14} />} label="Last activity"
        value={latest ? dayjs(latest).format('D MMM') : '—'}
        meta={latest ? dayjs(latest).format('YYYY · HH:mm') : 'No activity yet'} />
    </div>
    <ProgramCard eyebrow={enrollment} title="Course progress"
      meta={<CcPill variant={!next ? 'success' : started ? 'accent' : 'neutral'}>
        {!next ? 'Completed' : started ? 'In progress' : 'Not started'}
      </CcPill>}>
      <div className="cc-adm-bar-meta">
        <span>{completed} of {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'} complete</span>
        {quizzes.length > 0 && <span>{passed} of {quizzes.length} {quizzes.length === 1 ? 'quiz' : 'quizzes'} passed</span>}
      </div>
      <div className="cc-ptab-track" role="progressbar" aria-label="Admissions course progress"
        aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span className="cc-ptab-track-fill" style={{ width: `${percent}%` }} />
      </div>
      {next && <div className="cc-ptab-note cc-adm-next">
        <span className="cc-ptab-note-key">Next lesson</span>
        <strong>{next.title}</strong>
        <div>{chapters.find(chapter => chapter.lessons.includes(next))?.title}
          {next.status === 'in_progress' && ` · ${Math.round(next.progress)}% complete`}</div>
      </div>}
    </ProgramCard>

    <ProgramCard eyebrow="Curriculum" title="Modules and lessons" flush
      meta={`${chapters.length} ${chapters.length === 1 ? 'module' : 'modules'}`}>
      {chapters.map((chapter, i) => {
        const done = chapter.lessons.filter(l => l.status === 'completed').length;
        return (
          <details key={chapter.id} className="cc-adm-chapter" open={chapter.lessons.includes(focus)}>
            <summary>
              <span className="cc-adm-index">{i + 1}</span>
              <strong>{chapter.title}</strong>
              <span className="cc-adm-meta">{done}/{chapter.lessons.length} complete</span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <ol className="cc-ptab-list">
              {chapter.lessons.map(lesson => <LessonRow key={lesson.id} lesson={lesson} />)}
            </ol>
          </details>
        );
      })}
    </ProgramCard>
  </>;
}

function labels(values: string[] = [], options: Option[]) {
  return values.map(value => options.find(o => o.id === value)?.label ?? value).join(', ');
}

function ApplicationPlan({ userId }: { userId: string }) {
  const dashboard = useGetStudentJourneyDashboardQuery(userId);
  const data = dashboard.currentData?.data;
  if (dashboard.isError || !data) return null;
  const { profile, admissions, stats } = data;
  const degree = profile?.academicProfile?.targetDegree ?? admissions?.targetDegree;
  const rows = [
    ['Target degree', degree === 'master' ? 'Master’s degree' : degree === 'bachelor' ? 'Bachelor’s degree' : null],
    ['Intended majors', profile?.personalProfile?.intendedMajors?.map(m => m.major).filter(Boolean).join(', ')],
    ['Academic interests', labels(admissions?.academicInterests, INTEREST_OPTIONS)],
    ['Study goals', labels(admissions?.goals, GOAL_OPTIONS)],
    ['Target universities', labels(admissions?.targetUniversities, TARGET_UNIVERSITY_OPTIONS)],
    ['Activities', admissions?.extracurriculars],
  ].filter(([, value]) => value);
  const totals = [
    stats?.totalApplications && `Applications submitted ${stats.submittedApplications}/${stats.totalApplications}`,
    stats?.totalEssays && `Essays finalized ${stats.finalizedEssays}/${stats.totalEssays}`,
  ].filter(Boolean).join(' · ');
  if (!rows.length && !totals) return null;

  return (
    <ProgramCard eyebrow="Admissions" title="Application plan">
      {rows.length > 0 && <dl className="cc-adm-plan">{rows.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}</dl>}
      {totals && <p className="cc-ptab-fine">{totals}</p>}
    </ProgramCard>
  );
}

export default function AdmissionsTab({ orgId, userId }: { orgId: string; userId: string }) {
  const { currentData, isError, refetch } = useGetStudentAdmissionsDetailQuery(
    { orgId, userId }, { skip: !orgId || !userId },
  );
  if (isError) {
    return <ProgramTab program="Admissions" className="cc-adm">
      <ProgramMessage icon={<AlertTriangle size={20} />} tone="danger"
        title="Couldn’t load Admissions" text="The student’s Admissions progress is unavailable."
        action={<ProgramRetry onClick={() => refetch()} />} />
    </ProgramTab>;
  }
  if (!currentData) {
    return <ProgramTab program="Admissions" className="cc-adm" busy>
      <ProgramSkeletonTiles count={4} />
      <ProgramSkeletonCard rows={3} />
    </ProgramTab>;
  }
  if (!currentData.enrolled && currentData.source !== 'included') {
    return <ProgramTab program="Admissions" className="cc-adm">
      <ProgramMessage icon={<GraduationCap size={20} />} title="Admissions course"
        text="There is no active course enrollment for this student." />
    </ProgramTab>;
  }
  return (
    <ProgramTab program="Admissions" className="cc-adm">
      <Course detail={currentData} />
      <ApplicationPlan userId={userId} />
      <CollegeList userId={userId} />
    </ProgramTab>
  );
}
