import { expect, it } from 'vitest';
import { isCssProfile } from './studentDocumentCategory';

it('recognizes CSS Profile uploads and older filenames without changing other document types', () => {
  const file = { documentType: 'other' as const, fileName: 'my-file.pdf', metadata: {} };
  expect(isCssProfile(file)).toBe(false);
  expect(isCssProfile({ ...file, metadata: { documentSubtype: 'css_profile' } })).toBe(true);
  expect(isCssProfile({ ...file, fileName: '2027_CSS_Profile.pdf' })).toBe(true);
  expect(isCssProfile({ ...file, documentType: 'certificate', fileName: 'CSS Profile.pdf' })).toBe(false);
});
