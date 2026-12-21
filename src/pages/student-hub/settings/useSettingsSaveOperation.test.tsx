// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSettingsSaveOperation } from './useSettingsSaveOperation';

describe('settings save operation', () => {
  it('shares the in-flight request across submit and navigation and unlocks only after completion', async () => {
    let finish!: (saved: boolean) => void;
    const task = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; }));
    const duplicate = vi.fn(async () => true);
    const { result } = renderHook(useSettingsSaveOperation);
    let first!: Promise<boolean>, second!: Promise<boolean>;
    await act(async () => {
      first = result.current.run(task);
      second = result.current.run(duplicate);
      await Promise.resolve();
    });
    expect(first).toBe(second);
    expect(result.current.getPending()).toBe(first);
    expect(result.current.saving).toBe(true);
    expect(task).toHaveBeenCalledOnce();
    expect(duplicate).not.toHaveBeenCalled();
    await act(async () => { finish(true); await first; });
    expect(result.current.saving).toBe(false);
    expect(result.current.getPending()).toBeNull();
  });
  it('allows a retry after a failed save', async () => {
    const { result } = renderHook(useSettingsSaveOperation);
    await act(async () => { expect(await result.current.run(async () => false)).toBe(false); });
    expect(result.current.getPending()).toBeNull();
    await act(async () => { expect(await result.current.run(async () => true)).toBe(true); });
    expect(result.current.saving).toBe(false);
  });
});
