/**
 * SAT Prep outline shown on the in-app SAT preview when the course API has no
 * published outline yet. Same lessons as the public SAT program page
 * (src/pages/programs/sat.tsx), minus its two placeholder modules that repeat
 * "SAT Algebra" word for word.
 */
export const SAT_CURRICULUM = [
  {
    id: 'english',
    title: 'SAT English',
    description: 'Reading comprehension, grammar and writing, question type by question type.',
    modules: [
      {
        id: 'grammar',
        title: 'SAT Grammar',
        lessons: [
          'Pronoun Agreement', 'Subject-Verb Agreement', 'Possessive Nouns & Pronouns', 'Conjunctions',
          'Parallel Structure', 'Logical Comparison', 'Verb Tenses', 'Redundancy', 'Concision',
          'Mid-Grammar Review', 'Modifiers', 'Punctuation', 'Additional Punctuations', 'Run-ons',
          'End-of-Sentence Punctuation', 'Transition Words', 'Advanced Transitions', 'Transition Sentences',
          'Intro-Conclusions', 'Rhetorical Synthesis',
        ],
      },
      {
        id: 'reading',
        title: 'SAT Reading',
        lessons: [
          'Reading Overview', 'Central Ideas', 'Details', 'Overall Structure', 'Main Purpose',
          'Part-to-Whole Purpose', 'Words in Context', 'Cross-Text Connections', 'Text-based Evidence',
          'Graph-based Evidence', 'Inferences', 'Text-based Evidence [hard]', 'Graph-based Evidence [hard]',
          'Inferences [hard]', 'Active Reading Strategies', 'Time Management & Guessing Answers',
          'Book Recommendations',
        ],
      },
    ],
  },
  {
    id: 'math',
    title: 'SAT Math',
    description: 'From algebra to geometry and data, plus the Desmos shortcuts that save minutes.',
    modules: [
      {
        id: 'algebra',
        title: 'SAT Algebra',
        lessons: [
          'Exponents & Radicals', 'Quadratic Functions', 'Exponential Functions', 'Nonlinear Graphs',
          'Manipulating Functions', 'Nonlinear Function Word Problems',
        ],
      },
      {
        id: 'real-life',
        title: 'Real-Life Math',
        lessons: ['Rates & Ratios', 'Percentages 1', 'Percentages 2', 'Measurements', 'Unit Conversion', 'Linear vs Exponential Growth'],
      },
      {
        id: 'statistics',
        title: 'SAT Statistics',
        lessons: [
          'Data Distribution (basic)', 'Data Distribution (hard)', 'Scatterplots', 'Table Data', 'Probability',
          'Additional Statistics Graphs', 'Survey Data Collections', 'Experiment Data Collections', 'Data Inferences',
        ],
      },
      {
        id: 'geometry',
        title: 'SAT Geometry',
        lessons: [
          'Lines & Angles', 'Similarity & Congruence', 'Area & Volume', 'Circle Theory', 'Circle Equations',
          'Degrees & Radians', 'Trigonometry', 'Unit Circle',
        ],
      },
      {
        id: 'desmos',
        title: 'Desmos for SAT',
        lessons: ['Desmos for Algebra', 'Desmos for Statistics', 'Desmos for Geometry'],
      },
    ],
  },
] as const;

export const SAT_INTRO_VIDEO = {
  id: 'sat-intro',
  youtubeId: 'svyiTsu2vPQ',
  title: 'SAT Prep Course Preview',
  description:
    'Every question type that can appear on the SAT English and Math sections, the overall exam structure, and how to answer quickly and accurately.',
  duration: '4:09',
  thumbnail: '/img/abdulaziz_sat.jpg',
} as const;
