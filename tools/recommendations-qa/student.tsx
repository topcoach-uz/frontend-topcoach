import type { RouteObject } from 'react-router-dom';
import { JourneyExperienceProvider } from '../../src/contexts/JourneyExperienceContext';
import StudentHubLayout from '../../src/components/student-hub/StudentHubLayout';
import ApplicantEssaysPage from '../../src/pages/student-hub/applicant/ApplicantEssaysPage';

export const start = '/student-hub/essays';

// The real workspace shell and the real "Your writing" page, which shows
// essays and recommendation letters in separate tabs.
export const route: RouteObject = {
  path: start,
  element: (
    <JourneyExperienceProvider>
      <StudentHubLayout>
        <ApplicantEssaysPage />
      </StudentHubLayout>
    </JourneyExperienceProvider>
  ),
};
