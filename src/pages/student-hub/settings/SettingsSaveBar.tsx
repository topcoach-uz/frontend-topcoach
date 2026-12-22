import { Button } from 'antd';
import { Check, AlertCircle, Circle } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function SettingsSaveBar({ dirty, saving, failed, hasSaved = true, onDiscard }: {
  dirty: boolean; saving: boolean; failed?: boolean;
  /** False until something has been saved: a new, empty page makes no "saved" claim. */
  hasSaved?: boolean;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  const neutral = !dirty && !saving && !failed && !hasSaved;
  const StatusIcon = dirty ? AlertCircle : neutral ? Circle : Check;
  return <>
    <p className={`settings-save-status${dirty ? ' is-dirty' : ''}${neutral ? ' is-neutral' : ''}`} role="status">
      <StatusIcon size={15} aria-hidden />
      {saving ? t('settings.editor.saving', 'Saving…') : failed
        ? t('settings.editor.saveFailed', 'Couldn’t save. Your edits are still here.') : dirty
          ? t('settings.editor.unsaved', 'Unsaved changes') : neutral
            ? t('settings.editor.noUnsaved', 'No unsaved changes')
            : t('settings.editor.saved', 'All changes saved')}
    </p>
    {dirty && <div className="settings-savebar" role="group" aria-label={t('settings.editor.unsaved', 'Unsaved changes')}>
      <span className="settings-savebar__status">{failed
        ? t('settings.editor.saveFailed', 'Couldn’t save. Your edits are still here.')
        : t('settings.editor.unsaved', 'Unsaved changes')}</span>
      <div className="settings-savebar__actions">
        <Button disabled={saving} onClick={onDiscard}>{t('settings.editor.discard', 'Discard changes')}</Button>
        <Button type="primary" htmlType="submit" loading={saving}>{failed
          ? t('common.retry', 'Retry') : t('settings.editor.save', 'Save changes')}</Button>
      </div>
    </div>}
  </>;
}
