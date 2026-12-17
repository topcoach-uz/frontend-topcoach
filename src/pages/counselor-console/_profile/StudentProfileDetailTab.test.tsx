import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import StudentProfileDetailTab from './StudentProfileDetailTab';

const query = vi.hoisted(() => vi.fn());
vi.mock('src/app/services/student-hub/studentJourneyReadonlyApi', () => ({
  useGetStudentJourneyDashboardQuery: query,
}));

const admissions = {
  country: 'Uzbekistan', currentSchool: 'Admissions School', gradeLevel: 10,
  targetDegree: 'bachelor', educationStatus: 'studying', satScore: 1280,
  academicInterests: ['Biology'], goals: ['Apply for funding'],
  targetUniversities: ['Example University'], extracurriculars: 'Debate club',
};

function render(profile: object | null, facts: typeof admissions | null = admissions) {
  query.mockReturnValue({ currentData: { data: { profile, admissions: facts } } });
  return renderToStaticMarkup(<StudentProfileDetailTab userId="student" />);
}

describe('Counselor profile data', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('keeps fictional GPA and activities identifiable on the selected student profile', () => {
    vi.stubEnv('VITE_SCHOOL_ALIAS_STUDENT_ID', 'student');
    const html = render({ completionPercentage: 100, academicProfile: { gpa: { unweighted: 3.7, demo: true } } });
    expect(html).toContain('Unweighted GPA (sample)');
    expect(html).toContain('The GPA and example activities are fictional.');
    expect(html).not.toMatch(/demo/i);
  });

  it('fills gaps with completed admissions facts and reads the older GPA shape', () => {
    const html = render({
      completionPercentage: 92,
      personalProfile: { country: ' Unknown ', intendedMajors: [], careerGoals: [] },
      academicProfile: {
        gradeLevel: 11, currentSchool: 'Current School', intakeTerm: 'autumn', intakeYear: 2028,
        gpa: { value: '3.70', scale: '4.0' }, testScores: { sat: { total: 0 } },
      },
      activitiesProfile: { extracurricularActivities: [] },
    });
    expect(query).toHaveBeenCalledWith('student');
    for (const value of ['Uzbekistan', 'Current School', '11', 'Autumn 2028', 'Bachelor’s degree',
      '3.70', ' / 4.0', '1280', 'Biology', 'Apply for funding', 'Example University', 'Debate club']) {
      expect(html).toContain(value);
    }
    expect(html).not.toMatch(/Unknown|Admissions School|No entries yet|Unweighted GPA/);
  });

  it('identifies a demo GPA without labeling ordinary profiles', () => {
    const html = render({ academicProfile: { gpa: { unweighted: 3.7, demo: true } } });
    expect(html).toContain('Demo profile');
    expect(html).toContain('Unweighted GPA (demo)');
    expect(render({ academicProfile: { gpa: { unweighted: 3.7 } } })).not.toContain('Demo profile');
  });

  it('expands target country codes and preserves the label on custom English practice', () => {
    const html = render({
      academicProfile: { englishProficiency: { other: { name: 'DEMO English practice', score: 7 } } },
      personalProfile: { studyAbroadGoals: { targetCountries: ['us', 'gb', 'Italy'] } },
    }, null);
    expect(html).toContain('United States');
    expect(html).toContain('United Kingdom');
    expect(html).toContain('Italy');
    expect(html).toContain('DEMO English practice');
    expect(html).not.toContain('IELTS overall');
  });

  it('preserves valid Hub facts and renders current score formats', () => {
    const html = render({
      personalProfile: { country: 'Italy', intendedMajors: [{ major: 'Physics' }], careerGoals: ['Teaching'] },
      academicProfile: {
        gpa: { unweighted: 3.4, value: '3.70', scale: '4.0' },
        testScores: { sat: { total: 1490 }, duolingo: { score: 115 } },
        englishProficiency: { ielts: { overall: 7.5 }, toefl: 100 },
      },
      activitiesProfile: { extracurricularActivities: [{ title: 'Running' }] },
    });
    for (const value of ['Italy', 'Physics', 'Teaching', '1490', 'Running', 'Unweighted GPA', '3.4', '115', '7.5', '100']) {
      expect(html).toContain(value);
    }
    expect(html).not.toMatch(/Uzbekistan|Biology|Apply for funding|1280|Debate club|3\.70/);
  });

  it('supports admissions-only and empty records without inventing a completion percentage', () => {
    const html = render(null);
    expect(html).toContain('Admissions School');
    expect(html).toContain('Debate club');
    expect(html).not.toMatch(/No profile yet|Profile complete/);
    expect(render(null, null)).toContain('No profile yet');
    expect(render({ personalProfile: { country: 'unknown' } }, null)).not.toContain('Identity and location');
  });

  it('does not reveal previously cached facts after access is revoked', () => {
    query.mockReturnValue({ currentData: { data: { admissions } }, error: { status: 403 } });
    const html = renderToStaticMarkup(<StudentProfileDetailTab userId="student" />);
    expect(html).toContain('Couldn’t load the profile');
    expect(html).not.toContain('Admissions School');
  });

  it('displays the form labels and preserves free-text university names', () => {
    const html = render(null, {
      ...admissions, academicInterests: ['computer_science'], goals: ['improve_sat'],
      targetUniversities: ['mit', 'Example University'],
    });
    expect(html).toContain('Computer Science');
    expect(html).toContain('Improve SAT score');
    expect(html).toContain('MIT');
    expect(html).toContain('Example University');
    expect(html).not.toMatch(/computer_science|improve_sat/);
  });
});
