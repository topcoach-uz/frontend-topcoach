import { applicantLinks } from './applicantWorkspace';

export function profileSetupLink(degree?: 'bachelor' | 'master') {
  const [pathname, search] = applicantLinks.profile.split('?');
  const params = new URLSearchParams(search);
  params.set('start', '1');
  if (degree) params.set('degree', degree);
  return `${pathname}?${params}`;
}

export function profileDegreeDraft(
  requested: string | null,
  saved?: string | null,
  readOnly = false,
): 'bachelor' | 'master' | null {
  if (readOnly || saved) return null;
  return requested === 'bachelor' || requested === 'master' ? requested : null;
}
