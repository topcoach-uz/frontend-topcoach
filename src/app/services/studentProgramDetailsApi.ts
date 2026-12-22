import { RtkApi } from './api';
import type { GetStudentProgramsArgs } from './counselorConsoleApi';

export interface AdmissionsLesson {
  id: string;
  title: string;
  submodule: string | null;
  type: string;
  status: 'not_started' | 'in_progress' | 'completed';
  progress: number;
  timeWatched: number;
  lastWatchedAt: string | null;
  completedAt: string | null;
  quiz: { total: number; answered: number; correct: number; percentage: number; passed: boolean } | null;
}

export interface StudentAdmissionsDetail {
  enrolled: boolean;
  source: 'course' | 'included' | null;
  enrolledAt: string | null;
  modules: { id: string; title: string; lessons: AdmissionsLesson[] }[];
}

export interface StudentCommunityDetail {
  active: boolean;
  joinedAt: string | null;
  pairingExpiresAt: string | null;
  posts: number;
  comments: number;
  likesReceived: number;
  lastContributionAt: string | null;
  activeDays30: number;
  lastActiveDate: string | null;
}

export interface StudentAcademicDetail {
  program: string;
  name: string;
  startsAt: string;
  teachingEndsAt: string | null;
  accessEndsAt: string | null;
  allocatedMinutes: number | null;
  progress: { key: string; percent: number }[];
  mentors: { name: string; role: string }[];
  lessons: { id: string; dateTime: string; outcome: string; attendance: string; durationMinutes: number | null }[];
  tasks: { id: string; title: string; status: string; deadline: string | null }[];
  milestones: { id: string; label: string; done: boolean; date: string | null }[];
}

function studentPath({ orgId, userId }: GetStudentProgramsArgs) {
  return '/org/' + encodeURIComponent(orgId) + '/students/' + encodeURIComponent(userId);
}
function tags(_data: unknown, _error: unknown, { userId }: GetStudentProgramsArgs) {
  return [{ type: 'CounselorStudentPrograms' as const, id: userId }];
}

const details = RtkApi.injectEndpoints({
  endpoints: builder => ({
    getStudentAdmissionsDetail: builder.query<StudentAdmissionsDetail, GetStudentProgramsArgs>({
      query: scope => ({ url: studentPath(scope) + '/admissions' }),
      providesTags: tags,
    }),
    getStudentCommunityDetail: builder.query<StudentCommunityDetail, GetStudentProgramsArgs>({
      query: scope => ({ url: studentPath(scope) + '/community' }),
      providesTags: tags,
    }),
    getStudentAcademicDetail: builder.query<StudentAcademicDetail, GetStudentProgramsArgs & { program: string }>({
      query: scope => ({ url: studentPath(scope) + '/academic-programs/' + encodeURIComponent(scope.program) }),
      providesTags: tags,
    }),
  }),
});

export const {
  useGetStudentAdmissionsDetailQuery,
  useGetStudentCommunityDetailQuery,
  useGetStudentAcademicDetailQuery,
} = details;
