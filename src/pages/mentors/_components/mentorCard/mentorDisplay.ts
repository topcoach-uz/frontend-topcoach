import { isMasterProgramMentorEmail } from './masterProgramMentors';

export type MentorshipType = 'bachelor' | 'master' | 'both';
export function mentorDisplay(profile: { academicDegree?: 'bachelor' | 'master' | 'doctorate' | 'other' | null; mentorshipType?: MentorshipType; showPrice?: boolean }, email?: string | null) {
  // Fallback only while the backend migration is rolling out; saved values win.
  const legacyMaster = isMasterProgramMentorEmail(email);
  const type = profile.mentorshipType ?? (legacyMaster ? 'master' : 'bachelor');
  return {
    type,
    // Public mentor rates are hidden globally, including saved showPrice overrides.
    showPrice: false,
    label: profile.academicDegree === 'master' ? 'Master’s mentor' : profile.academicDegree === 'bachelor' ? 'Bachelor’s mentor' : profile.academicDegree === 'doctorate' ? 'Doctoral mentor' : 'Mentor',
  };
}
