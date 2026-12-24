/** Reads the invitation token and removes it from the address bar and history entry. */
export function takeToken(): string {
  const raw = window.location.hash.slice(1);
  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}
