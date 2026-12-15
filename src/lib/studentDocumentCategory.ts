import type { StudentDocument } from 'src/app/services/student-hub/types';

// Financial aid uploads use the existing 'other' storage category. Keep
// previously uploaded CSS Profiles discoverable by filename and description.
export function isCssProfile(file: Pick<StudentDocument, 'fileName' | 'metadata' | 'documentType'>) {
  return file.documentType === 'other' && (
    file.metadata?.documentSubtype === 'css_profile' ||
    /css[\s_.-]*profile/i.test([file.fileName, file.metadata?.description, file.metadata?.tags].join(' '))
  );
}
