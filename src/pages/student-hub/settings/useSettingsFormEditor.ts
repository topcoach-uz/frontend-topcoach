import { useCallback, useEffect, useRef, useState } from 'react';
import { Form } from 'antd';
import type { FormInstance } from 'antd';

// Comparison alone is normalised. Payloads and the discard baseline keep their
// actual values, so clearing a populated field or removing a row remains an edit.
function comparisonValue(value: unknown): unknown {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return undefined;
  if (Array.isArray(value)) {
    const rows = value.map(comparisonValue).filter(item => item !== undefined);
    return rows.length ? rows : undefined;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, comparisonValue(item)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}
export const settingsSnapshot = (value: unknown): string => JSON.stringify(comparisonValue(value) ?? {});

/** Settings contain plain form data; this also works in older in-app webviews. */
export function cloneSettingsValues<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cloneSettingsValues) as T;
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (value && typeof value === 'object') return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, cloneSettingsValues(item)]),
  ) as T;
  return value;
}

/** A last-saved baseline, including preserved conditional fields and list rows. */
export function useSettingsFormEditor(form: FormInstance, readOnly = false) {
  const values = Form.useWatch([], { form, preserve: true });
  const baseline = useRef<Record<string, any>>({});
  const ready = useRef(false);
  const dirtyRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hasSaved, setHasSaved] = useState(false);
  const previous = useRef('');
  // Native Back can run before useWatch's next render has updated the status.
  const isDirty = useCallback(() => ready.current && !readOnly &&
    settingsSnapshot(form.getFieldsValue(true)) !== settingsSnapshot(baseline.current), [form, readOnly]);
  useEffect(() => {
    const snapshot = settingsSnapshot(form.getFieldsValue(true));
    const changed = ready.current && !readOnly && snapshot !== settingsSnapshot(baseline.current);
    dirtyRef.current = changed;
    setDirty(changed);
    if (snapshot !== previous.current) setFailed(false);
    previous.current = snapshot;
  }, [values, form, readOnly]);
  const markSaved = useCallback((submitted: Record<string, any> = form.getFieldsValue(true)) => {
    baseline.current = cloneSettingsValues(submitted);
    const changed = settingsSnapshot(form.getFieldsValue(true)) !== settingsSnapshot(submitted);
    ready.current = true; dirtyRef.current = changed;
    setDirty(changed); setFailed(false); setHasSaved(true);
    return !changed;
  }, [form]);
  const hydrate = useCallback((next: Record<string, any>) => {
    if (dirtyRef.current) return false;
    form.setFieldsValue(next);
    baseline.current = cloneSettingsValues(form.getFieldsValue(true));
    ready.current = true; dirtyRef.current = false; setDirty(false);
    setHasSaved(settingsSnapshot(next) !== '{}');
    return true;
  }, [form]);
  const discard = useCallback(() => {
    form.resetFields();
    form.setFieldsValue(cloneSettingsValues(baseline.current));
    dirtyRef.current = false; setDirty(false); setFailed(false);
  }, [form]);
  return { dirty, failed, hasSaved, isDirty, setFailed, hydrate, markSaved, discard };
}
