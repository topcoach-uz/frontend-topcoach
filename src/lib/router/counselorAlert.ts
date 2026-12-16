// Only carry the two counselor notification destinations through sign-in.
// Check the raw path before any URL normalization (including ../ segments).
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const id = new RegExp(`^${uuid}$`, 'i');
const route = new RegExp(`^/counselor-console(?:/students/(${uuid}))?/?$`, 'i');

export function counselorAlert(path: string | null) {
  if (!path) return null;
  const [pathname] = path.split(/[?#]/, 1);
  const match = route.exec(pathname);
  if (!match) return null;
  const params = new URL(path, 'https://localhost').searchParams;
  const orgId = params.get('org');
  if (!orgId || !id.test(orgId)) return null;
  if (match[1]) {
    const tab = params.get('tab');
    return tab === 'tasks' || tab === 'mentor' ? { orgId, conversationId: null } : null;
  }
  const conversationId = params.get('conversationId');
  const threadId = params.get('threadId');
  if (threadId !== null && !id.test(threadId)) return null;
  return conversationId && id.test(conversationId) ? { orgId, conversationId, threadId } : null;
}

export function signInForCounselorAlert(path: string) {
  return counselorAlert(path) ? `/auth/signin?redirect=${encodeURIComponent(path)}` : null;
}
