/** Remembers whether the workspace section panel is collapsed. */
const PANEL_COLLAPSED_KEY = 'topcoach.applicantNavCollapsed';
export const readPanelCollapsed = () => {
  try {
    return window.localStorage.getItem(PANEL_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
};
export const writePanelCollapsed = (value: boolean) => {
  try {
    window.localStorage.setItem(PANEL_COLLAPSED_KEY, value ? '1' : '0');
  } catch {
    /* storage unavailable: keep the in-memory state only */
  }
};

const PANEL_COLLAPSE_EVENT = 'topcoach:applicant-panel-collapse';

/**
 * Fold the workspace panel from anywhere (e.g. entering a full-width course
 * like SAT Prep). Remembered like a manual fold; the shell listens so the
 * live panel folds without a remount.
 */
export const collapseWorkspacePanel = () => {
  writePanelCollapsed(true);
  window.dispatchEvent(new Event(PANEL_COLLAPSE_EVENT));
};

/** Subscribe the shell to `collapseWorkspacePanel`; returns the cleanup. */
export const onWorkspacePanelCollapse = (listener: () => void) => {
  window.addEventListener(PANEL_COLLAPSE_EVENT, listener);
  return () => window.removeEventListener(PANEL_COLLAPSE_EVENT, listener);
};
