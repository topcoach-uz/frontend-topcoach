// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from 'antd';
import { createMemoryHistory, type MemoryHistory } from 'history';
import { Router } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSettingsNavigationGuard } from './useSettingsNavigationGuard';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }) }));
afterEach(cleanup);

function Probe({ dirty, enabled = true, isDirty }: { dirty: boolean; enabled?: boolean; isDirty?: () => boolean }) {
  useSettingsNavigationGuard(dirty, async () => true, undefined, { enabled, isDirty });
  return <><input aria-label="Field" /><a href="mailto:help@example.test" onClick={event => event.preventDefault()}>Email</a>
    <a href="tel:+123456789" onClick={event => event.preventDefault()}>Phone</a></>;
}
function tree(history: MemoryHistory, dirty: boolean, enabled = true) {
  return <App><Router navigator={history} location={history.location}><Probe dirty={dirty} enabled={enabled} /></Router></App>;
}

describe('settings navigation lifecycle', () => {
  it('does not patch or block navigation for read-only editors', () => {
    const history = createMemoryHistory({ initialEntries: ['/settings'] });
    const block = vi.spyOn(history, 'block');
    const originalPush = history.push;
    const view = render(tree(history, true, false));
    expect(block).not.toHaveBeenCalled();
    expect(history.push).toBe(originalPush);
    view.unmount();
    expect(history.push).toBe(originalPush);
  });
  it('registers a blocker only for edits and releases it on clean state and unmount', () => {
    const history = createMemoryHistory({ initialEntries: ['/settings'] });
    const block = vi.spyOn(history, 'block');
    const view = render(tree(history, false));
    expect(block).not.toHaveBeenCalled();
    view.rerender(tree(history, true));
    expect(block).toHaveBeenCalledOnce();
    view.rerender(tree(history, false));
    history.push('/other');
    expect(history.location.pathname).toBe('/other');
    view.unmount();
    history.push('/after-unmount');
    expect(history.location.pathname).toBe('/after-unmount');
  });
  it('leaves mailto and tel links to their native handlers', () => {
    const history = createMemoryHistory({ initialEntries: ['/settings'] });
    render(tree(history, true));
    fireEvent.click(screen.getByText('Email'));
    fireEvent.click(screen.getByText('Phone'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('blocks immediately after input without waiting for the dirty-status render', () => {
    const history = createMemoryHistory({ initialEntries: ['/settings'] });
    const block = vi.spyOn(history, 'block');
    let liveDirty = false;
    render(<App><Router navigator={history} location={history.location}>
      <Probe dirty={false} isDirty={() => liveDirty} />
    </Router></App>);
    expect(block).not.toHaveBeenCalled();
    liveDirty = true;
    fireEvent.input(screen.getByLabelText('Field'), { target: { value: 'Edit' } });
    expect(block).toHaveBeenCalledOnce();
  });
});
