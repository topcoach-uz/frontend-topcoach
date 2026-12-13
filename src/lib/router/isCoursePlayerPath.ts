/** Match the player and its admissions alias, including direct lesson links. */
export function isCoursePlayerPath(pathname: string): boolean {
  return /^\/(?:programs\/admissions\/)?learning(?:\/|$)/i.test(pathname);
}
