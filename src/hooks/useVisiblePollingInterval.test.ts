// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useVisiblePollingInterval } from './useVisiblePollingInterval';

it('suspends background polling and resumes with the latest interval', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  const notify = () => act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  const hook = renderHook((ms: number) => useVisiblePollingInterval(ms), { initialProps: 30000 });
  try {
    expect(hook.result.current).toBe(0);
    hidden.mockReturnValue(false);
    notify();
    expect(hook.result.current).toBe(30000);
    hidden.mockReturnValue(true);
    notify();
    hook.rerender(60000);
    expect(hook.result.current).toBe(0);
    hidden.mockReturnValue(false);
    notify();
    expect(hook.result.current).toBe(60000);
  } finally {
    hook.unmount();
    hidden.mockRestore();
  }
});
