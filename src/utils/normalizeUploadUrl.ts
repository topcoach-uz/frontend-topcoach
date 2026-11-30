/** Keep historical uploads reachable after the topcoach.uz domain migration. */
export function normalizeUploadUrl(rawUrl: string, currentOrigin: string): string {
  try {
    const parsed = new URL(rawUrl, currentOrigin);
    if (!parsed.pathname.startsWith('/uploads/')) return rawUrl;

    if (parsed.hostname === 'topcoach.uz' || parsed.hostname === 'www.topcoach.uz') {
      return `https://topcoachuni.com${parsed.pathname}${parsed.search}${parsed.hash}`;
    }

    const current = new URL(currentOrigin);
    if (
      rawUrl.startsWith('/uploads/') ||
      (parsed.hostname === 'localhost' &&
        current.hostname !== 'localhost' &&
        current.hostname !== '127.0.0.1')
    ) {
      return `${current.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // Leave unrelated or malformed media URLs unchanged.
  }
  return rawUrl;
}
