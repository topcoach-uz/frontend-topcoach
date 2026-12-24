// Fictional people, school and writing shared by the QA mocks. Nothing here is real.
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const ORG = id(1);
const LETTER = id(2);
const COUNSELOR = id(3);
const STUDENT = id(4);
const OTHER_LETTER = id(5);
const APPLICATION = id(6);
const PROFILE = id(7);

const NAMES = {
  student: 'Kamila Yusupova',
  counselor: 'Daniel Reyes',
  teacher: 'Elena Morris',
  otherTeacher: 'Nadia Brooks',
  school: 'Horizon Academy',
};

const daysFromNow = (days) => new Date(Date.now() + days * 86_400_000).toISOString();

const organization = {
  id: ORG, name: NAMES.school, slug: 'horizon-academy', logoUrl: null, status: 'active',
};

const user = (userId, name, email, role) => ({
  id: userId,
  email,
  managementRole: 'User',
  profile: { id: userId, name, role, media: [] },
});
const studentUser = user(STUDENT, NAMES.student, 'kamila@example.test', 'Student');
// School staff are recognised by their organization, not by a profile role.
const counselorUser = user(COUNSELOR, NAMES.counselor, 'daniel@example.test', undefined);

const makeEssay = (n, changes) => {
  const essay = {
    id: id(n),
    studentProfileId: PROFILE,
    collegeApplicationId: null,
    prompt: '',
    isTemplate: false,
    isShared: false,
    createdAt: daysFromNow(-20),
    updatedAt: daysFromNow(-2),
    ...changes,
  };
  return {
    ...essay,
    wordCount: essay.content.split(/\s+/).length,
    characterCount: essay.content.length,
  };
};

const essays = [
  makeEssay(20, {
    essayType: 'personal_statement',
    title: 'The garden that taught me to count',
    prompt: 'Share a story about something that shaped how you think.',
    status: 'review',
    content: [
      'The first time I measured our school garden, I used my shoes. Twenty-three steps by eleven, and none of my numbers agreed with the water bill.',
      'So I started again, with a tape measure and a notebook. By spring I had a model that told us which beds were drinking too much, and why the tomatoes never thanked us for it.',
      'What stayed with me was not the answer. It was how a careful question could change what a whole class did on a Monday morning.',
    ].join('\n\n'),
  }),
  makeEssay(21, {
    essayType: 'why_major',
    title: 'Why applied mathematics',
    prompt: 'Why have you chosen this field of study?',
    status: 'draft',
    collegeApplicationId: APPLICATION,
    content: 'I like mathematics most when it has mud on it. Water planning asks for exact models of a world that refuses to hold still.',
  }),
];

const applications = [{
  id: APPLICATION,
  studentProfileId: PROFILE,
  universityName: 'Northfield University',
  major: 'Applied Mathematics',
  degreeLevel: 'bachelor',
  status: 'applying',
  priority: 1,
  deadline: daysFromNow(45),
  financialInfo: {},
  createdAt: daysFromNow(-30),
  updatedAt: daysFromNow(-5),
}];

const documents = [{
  id: id(30),
  fileName: 'transcript.pdf',
  documentType: 'transcript',
  createdAt: daysFromNow(-12),
  updatedAt: daysFromNow(-12),
}];

module.exports = {
  ORG, LETTER, COUNSELOR, STUDENT, OTHER_LETTER, PROFILE, NAMES,
  daysFromNow, organization, studentUser, counselorUser, essays, applications, documents,
};
