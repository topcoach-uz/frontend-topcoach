import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, Card, Checkbox, Col, Form, Input, Row, Select, message } from 'antd';
import FontAwesomeIcon from '../../../components/common/icons/FontAwesomeIcon';
import { ACTION_ICONS } from '../../../constants/icons';
import { useStudentProfile } from '../../../hooks/useStudentHub';
import './ActivitiesProfile.scss';
import { cloneSettingsValues, useSettingsFormEditor } from '../settings/useSettingsFormEditor';
import { useSettingsSaveOperation } from '../settings/useSettingsSaveOperation';
import { useSettingsNavigationGuard } from '../settings/useSettingsNavigationGuard';
import { SettingsSaveBar } from '../settings/SettingsSaveBar';
import { useTranslation } from 'react-i18next';

interface ActivitiesProfileProps {
  data: { completed: boolean; percentage: number; lastUpdated: string };
  readOnly?: boolean;
  studentId?: string;
}

type ListName = 'experiences' | 'awards';

/** Identifies a row by its stable Form.List key; row indexes shift on remove. */
const entryId = (list: ListName, key: number) => `${list}:${key}`;

/** Reports the current row keys of a Form.List after each change to its rows. */
function ListKeySync({ list, keys, onSync }: {
  list: ListName; keys: number[]; onSync: (list: ListName, keys: number[]) => void;
}) {
  const signature = keys.join(',');
  useLayoutEffect(() => {
    onSync(list, keys);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
  return null;
}

const ActivitiesProfile: React.FC<ActivitiesProfileProps> = ({ readOnly = false, studentId }) => {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const editor = useSettingsFormEditor(form, readOnly);
  const saveOperation = useSettingsSaveOperation();
  const { saving } = saveOperation;
  const [expanded, setExpanded] = useState<string[]>([]);
  const listKeys = useRef<Record<ListName, number[]>>({ experiences: [], awards: [] });
  // The list a row was just added to; its new row opens once its key is known.
  const openNewRowIn = useRef<ListName | null>(null);
  const experiences = Form.useWatch('experiences', form) || [];
  const awards = Form.useWatch('awards', form) || [];
  const experienceTypes = [
    { value: 'project', label: t('settings.activities.typeProject', 'Project') },
    { value: 'research', label: t('settings.activities.typeResearch', 'Research') },
    { value: 'work', label: t('settings.activities.typeWork', 'Work or internship') },
    { value: 'leadership', label: t('settings.activities.typeLeadership', 'Leadership') },
    { value: 'volunteering', label: t('settings.activities.typeVolunteering', 'Volunteering') },
    { value: 'activity', label: t('settings.activities.typeOther', 'Other activity') },
  ];
  const openEntries = (ids: string[]) => setExpanded(previous => [...new Set([...previous, ...ids])]);
  const closeEntry = (id: string) => setExpanded(previous => previous.filter(item => item !== id));
  const syncKeys = (list: ListName, keys: number[]) => {
    listKeys.current[list] = keys;
    if (openNewRowIn.current !== list) return;
    openNewRowIn.current = null;
    if (keys.length) openEntries([entryId(list, keys[keys.length - 1])]);
  };
  const restore = () => { openNewRowIn.current = null; editor.discard(); setExpanded([]); };
  const revealErrors = ({ errorFields }: { errorFields: { name: (string | number)[] }[] }) => {
    // Error paths carry the row index, so look up that row's key.
    openEntries(errorFields.flatMap(({ name: [list, index] }) => {
      const key = listKeys.current[list as ListName]?.[Number(index)];
      return key === undefined ? [] : [entryId(list as ListName, key)];
    }));
    requestAnimationFrame(() => {
      if (!errorFields[0]) return;
      form.scrollToField(errorFields[0].name, { block: 'center' });
      form.getFieldInstance(errorFields[0].name)?.focus?.();
    });
  };
  const { profile, updateStudentProfile, refetchProfile } = useStudentProfile(
    readOnly && studentId ? { studentId } : undefined,
  );
  const isMasters = profile?.academicProfile?.targetDegree === 'master';

  useEffect(() => {
    const saved = profile?.activitiesProfile;
    if (!profile) return;
    editor.hydrate({
      experiences: [
        ...(saved?.extracurricularActivities || []).map((item: any) => ({
          ...item,
          type: item.type || 'activity',
          name: item.name,
          role: item.position || item.role,
        })),
        ...(saved?.leadershipRoles || []).map((item: any) => ({
          ...item,
          type: 'leadership',
          name: item.role,
          role: item.position,
        })),
      ],
      awards: saved?.awards || [],
    });
  }, [form, profile?.activitiesProfile, profile?.id, editor.hydrate]);

  const save = (values: any) => saveOperation.run(async () => {
    if (!profile?.id || readOnly) return false;
    const submitted = cloneSettingsValues({ ...form.getFieldsValue(true), ...values });
    values = submitted;
    try {
      const experiences = values.experiences || [];
      await updateStudentProfile({
        activitiesProfile: {
          extracurricularActivities: experiences
            .filter((item: any) => item.type !== 'leadership')
            .map((item: any) => ({
              name: item.name,
              position: item.role,
              duration: item.startDate
                ? `${item.startDate}–${item.ongoing ? 'present' : item.endDate || ''}`
                : item.duration,
              startDate: item.startDate,
              endDate: item.ongoing ? undefined : item.endDate,
              ongoing: !!item.ongoing,
              type: item.type,
              organization: item.organization,
              description: item.description,
            })),
          leadershipRoles: experiences
            .filter((item: any) => item.type === 'leadership')
            .map((item: any) => ({
              role: item.name,
              position: item.role,
              organization: item.organization || '',
              duration: item.startDate
                ? `${item.startDate}–${item.ongoing ? 'present' : item.endDate || ''}`
                : item.duration,
              startDate: item.startDate,
              endDate: item.ongoing ? undefined : item.endDate,
              ongoing: !!item.ongoing,
              description: item.description,
            })),
          awards: values.awards || [],
        } as any,
      });
      if (editor.markSaved(submitted)) navigation.markSaved();
      setExpanded([]);
      await refetchProfile();
      message.success(t('settings.activities.saved', 'Activities and achievements saved'));
      return true;
    } catch {
      editor.setFailed(true);
      message.error(t('settings.activities.saveFailed', 'Could not save activities and achievements'));
      return false;
    }
  });

  const navigation = useSettingsNavigationGuard(editor.dirty && !readOnly, async () => {
    try { return await save(await form.validateFields()); } catch (error: any) {
      if (error?.errorFields) revealErrors(error);
      return false;
    }
  }, restore, { enabled: !readOnly, getPendingSave: saveOperation.getPending, isDirty: editor.isDirty });

  return (
    <div className="activities-profile">
      <Form form={form} layout="vertical" onFinish={save} disabled={readOnly || saving} className="activities-form"
        onFinishFailed={revealErrors} scrollToFirstError={{ block: 'center' }}>
        {/* Own profile: the title sits beside the Add button (styled in
            settingsWorkspace.scss). Counselor views keep the card title. */}
        <Card title={readOnly ? t('settings.activities.experienceTitle', 'Experience') : undefined} className="section-card">
          <Form.List name="experiences">
            {(fields, { add, remove }) => (
              <>
                <ListKeySync list="experiences" keys={fields.map(field => field.key)} onSync={syncKeys} />
                <div className="profile-list-intro">
                  <div className="profile-list-intro__text">
                    {!readOnly && <h2 className="profile-list-intro__title">{t('settings.activities.experienceTitle', 'Experience')}</h2>}
                    <p>{isMasters
                      ? t('settings.activities.experienceIntroMaster', 'Research, work, leadership and volunteering.')
                      : t('settings.activities.experienceIntro', 'Projects, work, leadership and volunteering.')}</p>
                  </div>
                  {!readOnly && <Button icon={<FontAwesomeIcon icon={ACTION_ICONS.ADD} />} onClick={() => {
                    openNewRowIn.current = 'experiences';
                    add();
                  }}>{t('settings.activities.addExperience', 'Add experience')}</Button>}
                </div>
                {fields.map(({ key, name }) => {
                  const id = entryId('experiences', key);
                  const open = expanded.includes(id);
                  return (
                  <div key={key} className={`profile-experience-entry${open ? ' is-open' : ''}`}>
                    <div className="profile-entry-heading">
                      <div className="settings-entry-summary">
                        <strong>{experiences[name]?.name || t('settings.activities.experienceNumber', 'Experience {{number}}', { number: name + 1 })}</strong>
                        <p>{[experiences[name]?.role, experiences[name]?.organization].filter(Boolean).join(' · ')}</p>
                      </div>
                      {!readOnly && <Button type="text" onClick={() => (open ? closeEntry(id) : openEntries([id]))}
                        aria-expanded={open} aria-controls={`experience-editor-${key}`}>
                        {open ? t('settings.activities.done', 'Done') : t('settings.activities.edit', 'Edit')}
                      </Button>}
                      {!readOnly && <Button type="text" danger icon={<FontAwesomeIcon icon={ACTION_ICONS.DELETE} />}
                        aria-label={t('settings.activities.removeExperience', 'Remove experience {{number}}', { number: name + 1 })}
                        onClick={() => { closeEntry(id); remove(name); }} />}
                    </div>
                    <div id={`experience-editor-${key}`} hidden={!readOnly && !open}>
                    <Row gutter={[16, 4]}>
                      <Col xs={24} md={8}>
                        <Form.Item name={[name, 'type']} label={t('settings.activities.type', 'Type')}
                          rules={[{ required: true, message: t('settings.activities.typeRequired', 'Choose a type') }]}>
                          <Select placeholder={t('settings.activities.typePlaceholder', 'Choose the kind of experience')} options={experienceTypes} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={16}>
                        <Form.Item name={[name, 'name']} label={t('settings.activities.name', 'Activity or project')}
                          rules={[{ required: true, message: t('settings.activities.nameRequired', 'Enter a name') }]}>
                          <Input placeholder={isMasters
                            ? t('settings.activities.namePlaceholderMaster', 'e.g. Undergraduate research project')
                            : t('settings.activities.namePlaceholder', 'e.g. Debate team')} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name={[name, 'organization']} label={t('settings.activities.organization', 'Organization')}>
                          <Input placeholder={t('settings.activities.organizationPlaceholder', 'School, university, employer or group')} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item name={[name, 'role']} label={t('settings.activities.role', 'Your role')}>
                          <Input placeholder={t('settings.activities.rolePlaceholder', 'e.g. Research assistant')} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item name={[name, 'startDate']} label={t('settings.activities.startMonth', 'Start month')}>
                          <Input type="month" />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item name={[name, 'ongoing']} label=" " valuePropName="checked" className="profile-entry-ongoing">
                          <Checkbox>{t('settings.activities.ongoing', 'Ongoing')}</Checkbox>
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item noStyle shouldUpdate={(previous, current) =>
                          previous.experiences?.[name]?.ongoing !== current.experiences?.[name]?.ongoing
                        }>
                          {({ getFieldValue }) => !getFieldValue(['experiences', name, 'ongoing']) && (
                            <Form.Item name={[name, 'endDate']} label={t('settings.activities.endMonth', 'End month')} rules={[({ getFieldValue: getValue }) => ({
                              validator(_, endDate) {
                                const startDate = getValue(['experiences', name, 'startDate']);
                                return !endDate || !startDate || endDate >= startDate
                                  ? Promise.resolve()
                                  : Promise.reject(new Error(t('settings.activities.endBeforeStart', 'End month can’t be before start month')));
                              },
                            })]}>
                              <Input type="month" />
                            </Form.Item>
                          )}
                        </Form.Item>
                      </Col>
                      <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                          const oldDuration = getFieldValue(['experiences', name, 'duration']);
                          return oldDuration && !getFieldValue(['experiences', name, 'startDate'])
                            ? <Col xs={24}><p>{t('settings.activities.savedDuration', 'Previously saved duration: {{duration}}', { duration: oldDuration })}</p></Col>
                            : null;
                        }}
                      </Form.Item>
                      <Col xs={24}>
                        <Form.Item name={[name, 'description']} label={t('settings.activities.description', 'What you did or achieved')}>
                          <Input.TextArea rows={2} placeholder={t('settings.activities.descriptionPlaceholder', 'Describe your contribution and outcome')} />
                        </Form.Item>
                      </Col>
                    </Row>
                    </div>
                  </div>
                  );
                })}
              </>
            )}
          </Form.List>
        </Card>

        <Card title={readOnly ? t('settings.activities.awardsTitle', 'Awards & achievements') : undefined} className="section-card">
          <Form.List name="awards">
            {(fields, { add, remove }) => (
              <>
                <ListKeySync list="awards" keys={fields.map(field => field.key)} onSync={syncKeys} />
                <div className="profile-list-intro">
                  <div className="profile-list-intro__text">
                    {!readOnly && <h2 className="profile-list-intro__title">{t('settings.activities.awardsTitle', 'Awards & achievements')}</h2>}
                    <p>{t('settings.activities.awardsIntro', 'Awards, competitions and academic recognition.')}</p>
                  </div>
                  {!readOnly && <Button icon={<FontAwesomeIcon icon={ACTION_ICONS.ADD} />} onClick={() => {
                    openNewRowIn.current = 'awards';
                    add();
                  }}>{t('settings.activities.addAward', 'Add award')}</Button>}
                </div>
                {fields.map(({ key, name }) => {
                  const id = entryId('awards', key);
                  const open = expanded.includes(id);
                  return (
                  <div key={key} className={`profile-experience-entry${open ? ' is-open' : ''}`}>
                    <div className="profile-entry-heading">
                      <div className="settings-entry-summary">
                        <strong>{awards[name]?.name || t('settings.activities.awardNumber', 'Award {{number}}', { number: name + 1 })}</strong>
                        <p>{[awards[name]?.year, awards[name]?.organization].filter(Boolean).join(' · ')}</p>
                      </div>
                      {!readOnly && <Button type="text" onClick={() => (open ? closeEntry(id) : openEntries([id]))}
                        aria-expanded={open} aria-controls={`award-editor-${key}`}>
                        {open ? t('settings.activities.done', 'Done') : t('settings.activities.edit', 'Edit')}
                      </Button>}
                      {!readOnly && <Button type="text" danger icon={<FontAwesomeIcon icon={ACTION_ICONS.DELETE} />}
                        aria-label={t('settings.activities.removeAward', 'Remove award {{number}}', { number: name + 1 })}
                        onClick={() => { closeEntry(id); remove(name); }} />}
                    </div>
                    <div id={`award-editor-${key}`} hidden={!readOnly && !open}>
                    <Row gutter={[16, 4]}>
                      <Col xs={24} md={12}>
                        <Form.Item name={[name, 'name']} label={t('settings.activities.award', 'Award')}
                          rules={[{ required: true, message: t('settings.activities.awardRequired', 'Enter an award name') }]}>
                          <Input placeholder={t('settings.activities.awardPlaceholder', 'Award or achievement')} />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={4}>
                        <Form.Item name={[name, 'year']} label={t('settings.activities.year', 'Year')}><Input type="number" min={1900} max={new Date().getFullYear() + 5} placeholder="2026" /></Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item name={[name, 'organization']} label={t('settings.activities.awardOrganization', 'Awarding organization')}><Input /></Form.Item>
                      </Col>
                    </Row>
                    </div>
                  </div>
                  );
                })}
              </>
            )}
          </Form.List>
        </Card>

        {!readOnly && <SettingsSaveBar dirty={editor.dirty} saving={saving} failed={editor.failed} hasSaved={editor.hasSaved} onDiscard={restore} />}
      </Form>
    </div>
  );
};

export default ActivitiesProfile;
