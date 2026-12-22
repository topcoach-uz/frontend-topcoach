import { useCallback, useEffect, useRef, useState } from 'react';

/** One request shared by submit, retry and navigation; never submit twice. */
export function useSettingsSaveOperation() {
  const pending = useRef<Promise<boolean> | null>(null);
  const mounted = useRef(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback((operation: () => Promise<boolean>): Promise<boolean> => {
    if (pending.current) return pending.current;
    setSaving(true);
    const request = Promise.resolve().then(operation).finally(() => {
      if (pending.current === request) pending.current = null;
      if (mounted.current) setSaving(false);
    });
    pending.current = request;
    return request;
  }, []);
  const getPending = useCallback(() => pending.current, []);
  return { saving, run, getPending };
}
