import { useSyncExternalStore } from 'react';

function subscribe(notify: () => void) {
  document.addEventListener('visibilitychange', notify);
  return () => document.removeEventListener('visibilitychange', notify);
}

// RTK Query 1.9 uses zero to suspend polling without dropping the subscription.
// setupListeners handles refetchOnFocus when the tab becomes visible again.
export function useVisiblePollingInterval(interval: number): number {
  const visible = useSyncExternalStore(subscribe, () => !document.hidden, () => false);
  return visible ? interval : 0;
}
