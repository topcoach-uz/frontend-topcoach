// Fictional data and in-memory API for the smoke test. Nothing here is real.
// Each factory returns a handler: ({ method, path, body }) => [status, json] or
// undefined when the route is not mocked, which the runner treats as a failure.
const {
  ORG, LETTER, COUNSELOR, STUDENT, OTHER_LETTER, NAMES, daysFromNow,
} = require('./fixtures.cjs');
const { studentProduct, counselorProduct } = require('./product-api.cjs');

const TOKEN = 'synthetic-qa-token-0123456789';
const SUGGESTION = 'I plan to study applied mathematics and work on water planning.';

const dueDate = daysFromNow(30).slice(0, 10);
const answers = {
  whyTeacher: 'You taught me for two years and saw how I approach problems.',
  proudWork: 'My project modelling water use in our school garden.',
  challenge: 'I struggled with proofs, so I came to weekly office hours.',
  goals: 'I plan to study applied mathematics.',
};

const makeLetter = (changes = {}) => ({
  id: LETTER,
  orgId: ORG,
  studentId: STUDENT,
  studentName: NAMES.student,
  counselorId: COUNSELOR,
  counselorName: NAMES.counselor,
  teacherName: NAMES.teacher,
  teacherEmail: 'elena.morris@example.test',
  subject: 'Mathematics',
  grades: '10–11, final mark A',
  dueDate,
  answers,
  note: 'Please check my goals section.',
  status: 'in_review',
  version: 1,
  feedback: [],
  updatedAt: new Date().toISOString(),
  submittedAt: null,
  ...changes,
});

function counselorApi() {
  let letter = makeLetter();
  const product = counselorProduct();
  const base = `/org/${ORG}/recommendations`;
  const steps = { approve: ['in_review', 'approved'], send: ['approved', 'with_teacher'] };
  return (call) => {
    const { method, path, body } = call;
    if (method === 'GET' && path === base) return [200, [letter]];
    const action = path.startsWith(`${base}/${LETTER}/`) && path.split('/').pop();
    if (method !== 'POST' || !Object.hasOwn(steps, action)) return product(call);
    const [from, to] = steps[action];
    if (body.version !== letter.version || letter.status !== from) return [409, { message: 'Stale version' }];
    letter = {
      ...letter,
      status: to,
      version: letter.version + 1,
      feedback: body.feedback ?? letter.feedback,
      updatedAt: new Date().toISOString(),
    };
    return [200, letter];
  };
}

function teacherApi() {
  const { studentName, teacherName, subject, grades } = makeLetter();
  let invitation = {
    studentName, teacherName, subject, grades, dueDate, answers,
    text: '', version: 1, status: 'with_teacher',
  };
  let closed = false;
  return ({ method, path, body }) => {
    const action = /^\/recommendation-invitations\/(open|save|submit)$/.exec(path)?.[1];
    if (method !== 'POST' || !action) return undefined;
    if (body.token !== TOKEN) return [404, { message: 'Not found' }];
    if (closed) return [410, { message: 'Closed' }];
    if (action === 'open') return [200, invitation];
    if (body.version !== invitation.version) return [409, { message: 'Stale version' }];
    if (action === 'save') {
      invitation = { ...invitation, text: body.text, version: invitation.version + 1 };
      return [200, invitation];
    }
    if (body.attested !== true || !body.text.trim()) return [400, { message: 'Invalid' }];
    closed = true;
    return [200, { submitted: true }];
  };
}

function studentApi() {
  let letter = makeLetter({
    status: 'revision',
    version: 3,
    feedback: [{ field: 'goals', comment: 'Name the field you want to study.', suggestion: SUGGESTION }],
  });
  const other = makeLetter({
    id: OTHER_LETTER,
    teacherName: NAMES.otherTeacher,
    teacherEmail: 'nadia.brooks@example.test',
    subject: 'Physics',
    grades: '11, final mark A',
  });
  const counselors = [{
    orgId: ORG, orgName: NAMES.school, counselorId: COUNSELOR, counselorName: NAMES.counselor,
  }];
  const product = studentProduct();
  return (call) => {
    const { method, path, body } = call;
    if (method === 'GET' && path === '/recommendations') return [200, [letter, other]];
    if (method === 'GET' && path === '/recommendations/counselors') return [200, counselors];
    const update = method === 'PUT' && path === `/recommendations/${LETTER}`;
    const submit = method === 'POST' && path === `/recommendations/${LETTER}/submit`;
    if (!update && !submit) return product(call);
    if (body.version !== letter.version || letter.status !== 'revision') {
      return [409, { message: 'Stale version' }];
    }
    letter = {
      ...letter,
      ...(update ? body : { status: 'in_review' }),
      version: letter.version + 1,
      updatedAt: new Date().toISOString(),
    };
    return [200, letter];
  };
}

module.exports = {
  ORG, LETTER, STUDENT, NAMES, TOKEN, SUGGESTION, counselorApi, teacherApi, studentApi,
};
