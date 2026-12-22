import { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { App, Button, Modal } from 'antd';
import { UNSAFE_NavigationContext, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { BrowserHistory } from 'history';

/** BrowserRouter-compatible guard, scoped to the currently mounted settings editor. */
export function useSettingsNavigationGuard(
  dirty: boolean,
  save?: () => Promise<boolean>,
  discard?: () => void,
  options: {
    enabled?: boolean; getPendingSave?: () => Promise<boolean> | null;
    isDirty?: () => boolean; beforeLeave?: () => void;
  } = {},
) {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const location = useLocation();
  const { modal, message } = App.useApp();
  const { t } = useTranslation();
  const enabled = (options.enabled ?? true) && !!save;
  const current = useRef({ dirty, save, discard, t, getPendingSave: options.getPendingSave, isDirty: options.isDirty, beforeLeave: options.beforeLeave });
  current.current = { dirty, save, discard, t, getPendingSave: options.getPendingSave, isDirty: options.isDirty, beforeLeave: options.beforeLeave };
  const index = useRef<number | undefined>(window.history.state?.idx);
  const pending = useRef<ReturnType<typeof Modal.confirm> | null>(null);
  const waitingForSave = useRef(false);
  const syncBlocking = useRef<(() => void) | null>(null);
  useEffect(() => { index.current = window.history.state?.idx; }, [location.key]);
  useLayoutEffect(() => { syncBlocking.current?.(); });

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let queuedAfterSave: (() => void) | null = null;
    let releaseForExternal = () => {};
    const hasChanges = () => current.current.isDirty?.() ?? current.current.dirty;
    const request = (proceed: () => void) => {
      if (disposed || pending.current) return;
      const inFlight = current.current.getPendingSave?.();
      if (inFlight) {
        queuedAfterSave = proceed;
        if (waitingForSave.current) return;
        waitingForSave.current = true;
        void inFlight.then(saved => {
          const next = queuedAfterSave;
          queuedAfterSave = null; waitingForSave.current = false;
          if (disposed) return;
          if (saved && next) request(next);
          else void message.error(current.current.t('settings.editor.savingNavigationFailed',
            'Couldn’t save. You’re still on this page and your edits are kept.'));
        }, () => { queuedAfterSave = null; waitingForSave.current = false; });
        return;
      }
      if (!hasChanges()) { proceed(); return; }
      const tr = current.current.t;
      const close = () => { pending.current?.destroy(); pending.current = null; };
      let saving = false;
      const footer = () => <div className="settings-leave-actions">
        <Button disabled={saving} onClick={close}>{tr('settings.editor.keepEditing', 'Keep editing')}</Button>
        <Button disabled={saving} onClick={() => {
          current.current.discard?.();
          current.current.dirty = false;
          close(); proceed();
        }}>{tr('settings.editor.discard', 'Discard changes')}</Button>
        {current.current.save && <Button type="primary" loading={saving} onClick={async () => {
          saving = true;
          pending.current?.update({ footer: footer() });
          let saved = false;
          try { saved = await current.current.save!(); } catch { saved = false; } finally {
            saving = false;
            if (saved) { close(); request(proceed); }
            else { close(); }
          }
        }}>{tr('settings.editor.saveAndContinue', 'Save & continue')}</Button>}
      </div>;
      pending.current = modal.confirm({
        title: tr('settings.editor.leaveTitle', 'Save your changes?'),
        content: tr('settings.editor.leaveDescription', 'You have unsaved changes on this page.'),
        closable: false, maskClosable: false, keyboard: false, footer: footer(),
      });
    };
    // The application uses CustomRouter with the history package. Its blocker
    // must own POP restoration, otherwise its internal index drifts from the URL.
    const history = navigator as unknown as BrowserHistory;
    if (typeof history.block === 'function' && typeof history.listen === 'function') {
      let unblock: (() => void) | null = null;
      let stopRetryListener: (() => void) | null = null;
      let stopRestoreListener: (() => void) | null = null;
      let restoringPhysical = false;
      // A burst of Back clicks can overtake history's first automatic restore.
      // Keep the physical cursor on the editor before offering a leave choice.
      const restorePhysical = (after: () => void) => {
        const expected = index.current;
        const actual = window.history.state?.idx as number | undefined;
        if (expected === undefined || actual === undefined || expected === actual) { after(); return; }
        restoringPhysical = true;
        const restored = () => {
          if (window.history.state?.idx !== expected) return;
          stopRestoreListener?.(); stopRestoreListener = null;
          restoringPhysical = false;
          if (!disposed) after();
        };
        window.addEventListener('popstate', restored);
        stopRestoreListener = () => window.removeEventListener('popstate', restored);
        history.go(expected - actual);
      };
      const sync = () => {
        const needed = hasChanges() || !!current.current.getPendingSave?.();
        if (disposed || stopRetryListener || restoringPhysical) return;
        if (!needed) { unblock?.(); unblock = null; return; }
        if (!unblock) unblock = history.block(transaction => {
          if (restoringPhysical) return;
          restorePhysical(() => request(() => {
            unblock?.(); unblock = null;
            current.current.beforeLeave?.();
            stopRetryListener = history.listen(() => {
              stopRetryListener?.(); stopRetryListener = null;
              sync();
            });
            transaction.retry();
          }));
        });
      };
      syncBlocking.current = sync;
      releaseForExternal = () => { unblock?.(); unblock = null; };
      sync();
      // React/AntD update their stores before the event reaches document.
      // Register immediately so a native Back directly after input is safe.
      document.addEventListener('input', sync);
      document.addEventListener('change', sync);
      document.addEventListener('click', sync);
      document.addEventListener('click', external, true);
      window.addEventListener('beforeunload', unload);
      return () => {
        disposed = true;
        queuedAfterSave = null; waitingForSave.current = false;
        if (syncBlocking.current === sync) syncBlocking.current = null;
        unblock?.(); stopRetryListener?.(); stopRestoreListener?.();
        document.removeEventListener('input', sync);
        document.removeEventListener('change', sync);
        document.removeEventListener('click', sync);
        document.removeEventListener('click', external, true);
        window.removeEventListener('beforeunload', unload);
        pending.current?.destroy(); pending.current = null;
      };
    }

    const push = navigator.push, replace = navigator.replace;
    const guardedPush: typeof push = (...args) => request(() => push.apply(navigator, args));
    const guardedReplace: typeof replace = (...args) => request(() => replace.apply(navigator, args));
    navigator.push = guardedPush;
    navigator.replace = guardedReplace;
    let restoring = false;
    let afterRestore: (() => void) | null = null;
    const pop = (event: PopStateEvent) => {
      const next = event.state?.idx as number | undefined;
      const previous = index.current;
      if (restoring) {
        event.stopImmediatePropagation();
        restoring = false; index.current = next;
        const ask = afterRestore; afterRestore = null;
        if (ask) queueMicrotask(ask);
        return;
      }
      if ((hasChanges() || current.current.getPendingSave?.()) && previous !== undefined && next !== undefined && next !== previous) {
        event.stopImmediatePropagation();
        restoring = true;
        afterRestore = () => request(() => { window.history.go(next - previous); });
        window.history.go(previous - next);
        return;
      }
      index.current = next;
    };
    function unload(event: BeforeUnloadEvent) {
      if (hasChanges() || current.current.getPendingSave?.()) { event.preventDefault(); event.returnValue = ''; }
    }
    function external(event: MouseEvent) {
      const anchor = (event.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if ((!hasChanges() && !current.current.getPendingSave?.()) || !anchor ||
        !['http:', 'https:'].includes(anchor.protocol) || anchor.hasAttribute('download') ||
        anchor.target === '_blank' || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || anchor.origin === window.location.origin) return;
      event.preventDefault(); event.stopPropagation();
      request(() => {
        releaseForExternal();
        current.current.beforeLeave?.();
        window.location.assign(anchor.href);
      });
    }
    window.addEventListener('popstate', pop, true);
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', external, true);
    return () => {
      disposed = true;
      queuedAfterSave = null; waitingForSave.current = false;
      if (navigator.push === guardedPush) navigator.push = push;
      if (navigator.replace === guardedReplace) navigator.replace = replace;
      window.removeEventListener('popstate', pop, true);
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', external, true);
      pending.current?.destroy(); pending.current = null;
    };
  }, [navigator, modal, message, enabled]);
  return {
    markSaved: () => { current.current.dirty = false; },
    isLeaving: () => !!pending.current || waitingForSave.current,
  };
}
