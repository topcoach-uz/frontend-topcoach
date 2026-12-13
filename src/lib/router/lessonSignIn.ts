const lessonPath = /^\/(?:programs\/admissions\/)?learning(?:\/[\w-]+)?\/?(?:[?#].*)?$/i;

export function signInForLesson(path: string): string {
  return lessonPath.test(path)
    ? `/auth/signin?redirect=${encodeURIComponent(path)}`
    : '/auth/signin';
}

// Google leaves the site and comes back without the sign-in query string.
// Keep this tab's lesson separate from redirects shared by other login flows.
const googleLessonKey = 'topcoach-google-lesson';

export function rememberGoogleLesson(redirect: string | null) {
  if (redirect && lessonPath.test(redirect)) {
    sessionStorage.setItem(googleLessonKey, redirect);
  } else {
    sessionStorage.removeItem(googleLessonKey);
  }
}

export function takeGoogleLesson(): string | null {
  const path = sessionStorage.getItem(googleLessonKey);
  sessionStorage.removeItem(googleLessonKey);
  return path && lessonPath.test(path) ? path : null;
}
