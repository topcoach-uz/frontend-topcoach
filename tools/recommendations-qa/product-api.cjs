// Read-only answers for the real product around the feature: site header, student
// workspace and counselor console. Writes and unknown paths stay unmocked, so the
// runner still fails on them.
const {
  ORG, STUDENT, PROFILE, NAMES, daysFromNow, organization,
  studentUser, counselorUser, essays, applications, documents,
} = require('./fixtures.cjs');

const list = (data) => ({ data, total: data.length, page: 1, limit: 100 });
const ready = (data) => ({ state: 'ready', data });
const joinedAt = daysFromNow(-200);

const reads = (table) => ({ method, path }) =>
  method === 'GET' && Object.hasOwn(table, path) ? [200, table[path]] : undefined;

const header = (user, staffOf) => ({
  '/users/me': user,
  '/org/me': staffOf,
  '/chat/unread-count': { unreadCount: 0 },
  '/chat/conversations': { conversations: [] },
  '/notifications': { notifications: [], total: 0, unreadCount: 0 },
  '/notifications/unread-count': { unreadCount: 0 },
});

const studentProduct = () => reads({
  ...header(studentUser, []),
  // Access and school membership.
  '/user-preferences': { data: {} },
  '/subscriptions/current': null,
  '/courses/enrollment-status': { communityIncluded: true },
  '/org/my-membership': [{ organization, role: 'student', status: 'active', joinedAt }],
  '/org-meetings/me': [],
  '/full-support/mentee/mentors': { data: [] },
  // Workspace navigation.
  '/academic-programs/workspace': {
    data: { programs: [], unscopedSessions: [], unscopedTasks: [] },
  },
  '/student-hub/overview': {
    profile: {
      id: PROFILE,
      name: NAMES.student,
      targetDegree: 'bachelor',
      completionPercentage: 72,
      currentSchool: NAMES.school,
      destinations: [],
      intakeTerm: 'Fall',
      intakeYear: new Date().getFullYear() + 1,
    },
    applications: ready({
      total: applications.length,
      active: { total: applications.length, items: applications },
      shortlist: { total: 0, items: [] },
      nextDeadline: applications[0],
    }),
    tasks: ready({ total: 0, open: 0, items: [] }),
    documents: ready({ total: documents.length }),
    sessions: ready({ total: 0, next: null }),
  },
  // Your writing.
  '/essay-management/essays': list(essays),
  '/school-essay-reviews/me': [],
  '/application-tracking/college-applications': list(applications),
  '/document-management': list(documents),
  [`/major-match/status/${PROFILE}`]: { hasCompletedMm3: true },
  [`/major-match/mm3/latest/${PROFILE}`]: null,
});

function counselorProduct() {
  const inSchool = `/org/${ORG}/students/${STUDENT}`;
  const journey = `/student-journey/${STUDENT}`;
  return reads({
    ...header(counselorUser, [{
      organization, role: 'counselor', status: 'active', isAssignedMember: true, joinedAt,
    }]),
    // Console navigation.
    [`/org/${ORG}/branches`]: [],
    '/users/telegram-status': { status: 'connected', attempts: 1 },
    // Student profile.
    [`/users/user/${STUDENT}`]: {
      ...studentUser,
      profile: { ...studentUser.profile, username: 'kamila.yusupova' },
    },
    [`${inSchool}/programs`]: {
      admissions: null, sat: null, research: null, fullSupport: null,
      community: { active: true }, majorMatch: null,
    },
    [`${inSchool}/meetings`]: [],
    [`${inSchool}/essay-reviews`]: [],
    [`${journey}/dashboard`]: {
      data: {
        student: { name: NAMES.student, email: studentUser.email },
        profile: {
          id: PROFILE,
          userId: STUDENT,
          profileStatus: 'in_progress',
          completionPercentage: 72,
          preferences: {},
          settings: {},
          academicProfile: { curriculum: 'IB', graduationYear: new Date().getFullYear() + 1 },
        },
        stats: {
          totalApplications: applications.length,
          submittedApplications: 0,
          totalEssays: essays.length,
          finalizedEssays: 0,
          inProgressEssays: essays.length,
          totalDocuments: documents.length,
          totalScholarships: 0,
        },
      },
    },
    [`${journey}/tasks`]: list([]),
    [`${journey}/mentors`]: { data: { mentors: [], programs: [] } },
    [`${journey}/essays`]: { data: { essays }, total: essays.length },
    [`${journey}/documents`]: list(documents),
  });
}

module.exports = { studentProduct, counselorProduct };
