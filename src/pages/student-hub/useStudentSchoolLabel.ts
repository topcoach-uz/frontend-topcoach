import { useTypedSelector } from 'src/app/store';
import { schoolLabelFor } from './applicant/schoolTaskLabels';

// Membership and enrollment responses don't include the student's id.
export function useStudentSchoolLabel() {
  const id = useTypedSelector(state => state.auth.profile?.id);
  return schoolLabelFor(id);
}
