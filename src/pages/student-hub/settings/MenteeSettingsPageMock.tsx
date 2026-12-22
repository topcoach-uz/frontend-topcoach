import SchoolPairingForm from './SchoolPairingForm';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Upload, Input, message, Avatar } from 'antd';
import {
  User,
  Users as UsersIcon,
  Send,
  CheckCircle2,
  Check,
  Compass,
  Lock,
} from 'lucide-react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { useInvalidateGetMeMutation, useGetTelegramStatusQuery } from 'src/app/services/users';
import TelegramConnectionModal from 'src/components/TelegramConnectionModal';
import { useTypedSelector } from 'src/app/store';
import { useJourneyExperience } from 'src/contexts/JourneyExperienceContext';
import { getLatestCreatedImg } from 'src/utils';
import { baseUrl } from 'src/app/services/api/const';
import { ACCESS_TOKEN } from 'src/constants/storage';
import { ACCOUNT_SETTINGS_PATH, canSwitchExperience, settingsSection } from 'src/lib/accountNavigation';
import OrgMembershipSidebar from '../components/OrgMembershipSidebar';
import SubscriptionTab from './subscription';
import { SettingsSaveBar } from './SettingsSaveBar';
import { useSettingsNavigationGuard } from './useSettingsNavigationGuard';
import { useSettingsSaveOperation } from './useSettingsSaveOperation';
import ReferralsTab from './ReferralsTab';
import { sanitizeName } from 'src/utils/displayName';
import { ApplicantPage } from '../applicant/ApplicantPage';
import styles from './MenteeSettingsPageMock.module.scss';

const PROFILE_PHOTO_MAX_MB = 2;
const PROFILE_PHOTO_MAX_BYTES = PROFILE_PHOTO_MAX_MB * 1024 * 1024;
const PROFILE_PHOTO_ALLOWED_TYPES = new Set(['image/jpeg', 'image/png']);

const normalizeUsernameInput = (value: string) =>
  (value || '')
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 32);

export interface MenteeSettingsPageMockProps {
  /** Renders inside Community Hub center column (premium) — no classic sidebar; tighter chrome. */
  embeddedInHub?: boolean;
}

/**
 * Mentee account settings page.
 */
export default function MenteeSettingsPageMock({ embeddedInHub = false }: MenteeSettingsPageMockProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isCommunityEnrolled, setCommunityEnrolled } = useJourneyExperience();
  const profile = useTypedSelector((s) => s.auth.profile);
  const [invalidateGetMe] = useInvalidateGetMeMutation();
  const { data: tg } = useGetTelegramStatusQuery();
  const [tgModalOpen, setTgModalOpen] = useState(false);
  // sanitizeName, not the raw value: prefilling the input with a legacy
  // "Asila undefined" name would let a plain Save write it straight back.
  const [displayName, setDisplayName] = useState(
    () => sanitizeName(profile?.profile?.name),
  );
  const [username, setUsername] = useState<string>(
    () => normalizeUsernameInput((profile?.profile as any)?.username || ''),
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const activeTab = settingsSection(searchParams.get('tab'));

  // The rich "Profile" tab (Personal / Academic / Activities) used to
  // live here as `?tab=studentProfile`, duplicating the profile hub at
  // `?section=others&target=profile`. It's been removed in favor of the
  // hub — old deep-links redirect there instead of rendering blank.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fromUrl = new URLSearchParams(window.location.search).get('tab');
    if (fromUrl === 'studentProfile') {
      navigate('/student-hub?section=others&target=profile', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The "Study buddy" tab used to live here too — those preferences now
  // live directly inside Find Study Buddy (right where they're used to
  // rank Discover), so old `?tab=studyBuddy` deep-links redirect there.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fromUrl = new URLSearchParams(window.location.search).get('tab');
    if (fromUrl === 'studyBuddy') {
      navigate('/student-hub?section=buddies', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The "Roadmap" tab used to live here, then briefly inside the profile
  // hub (`ProfilePage`) — it's now embedded inline on the Major Match v2
  // results screen instead of having its own address at all (it's
  // generated/regenerated the moment a Major Match is submitted, so
  // results is where it belongs). Old `?tab=roadmap` deep-links redirect
  // to Major Match rather than a tab that no longer exists.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fromUrl = new URLSearchParams(window.location.search).get('tab');
    if (fromUrl === 'roadmap') {
      navigate('/student-hub?section=ai-major-match', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const email = profile?.email ?? '';
  const canSeeExperience = canSwitchExperience(profile?.managementRole as string | undefined);
  const profileImage = useMemo(
    () => getLatestCreatedImg(profile?.profile?.media || []),
    [profile?.profile?.media],
  );

  // Guard against stale media URLs that 404 on prod (file deleted from
  // /uploads/public but DB row still references it). Falls back to the
  // <User /> icon instead of leaving a broken-image circle.
  const [profileImageBroken, setProfileImageBroken] = useState(false);
  useEffect(() => {
    setProfileImageBroken(false);
  }, [profileImage, avatarUrl]);
  const avatarSrc =
    !profileImageBroken ? (avatarUrl || profileImage || undefined) : undefined;

  // What was just saved, until the refreshed profile arrives with it.
  const [savedIdentity, setSavedIdentity] = useState<{ name: string; username: string } | null>(null);
  const identityEdited = useRef(false);

  useEffect(() => {
    if (identityEdited.current) return;
    const fullName = sanitizeName(profile?.profile?.name);
    const existingUsername = (profile?.profile as any)?.username;
    setSavedIdentity(null);
    setDisplayName(fullName);
    const fallback = fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32) || '';
    setUsername(
      normalizeUsernameInput(existingUsername || fallback),
    );
  }, [profile?.profile?.name, (profile?.profile as any)?.username]);

  const baselineName = savedIdentity?.name ?? sanitizeName(profile?.profile?.name);
  const baselineUsername = savedIdentity?.username ?? normalizeUsernameInput(
    (profile?.profile as any)?.username ||
      baselineName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 32) ||
      '',
  );
  const profileDirty =
    displayName.trim() !== baselineName || username.trim() !== baselineUsername;
  const nameMissing = !displayName.trim();
  const saveOperation = useSettingsSaveOperation();
  const { saving: savingProfile } = saveOperation;
  const [saveFailed, setSaveFailed] = useState(false);
  const discardProfile = () => {
    identityEdited.current = false;
    setSaveFailed(false);
    setDisplayName(baselineName);
    setUsername(baselineUsername);
  };
  /** Resolves to true only once the server has accepted the change. */
  const saveProfile = (): Promise<boolean> => saveOperation.run(async () => {
    if (nameMissing) {
      message.error(t('studentHub.settingsMock.nameRequired', 'Enter your full name to save'));
      return false;
    }
    setSaveFailed(false);
    const submitted = { name: displayName.trim(), username: normalizeUsernameInput(username.trim()) };
    try {
      const token = localStorage.getItem(ACCESS_TOKEN);
      await axios.put(
        `${baseUrl}/users`,
        {
          profile: submitted,
        },
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          timeout: 30000,
        },
      );
      identityEdited.current = false;
      setSavedIdentity(submitted);
      navigation.markSaved();
      await invalidateGetMe();
      message.success(t('studentHub.settingsMock.saved', 'Profile saved'));
      return true;
    } catch (error: any) {
      setSaveFailed(true);
      message.error(
        error?.response?.data?.message ||
          error?.message ||
          t('common.error', 'Failed to save profile'),
      );
      return false;
    }
  });
  const navigation = useSettingsNavigationGuard(profileDirty, saveProfile, discardProfile,
    { getPendingSave: saveOperation.getPending });

  const beforeUpload = async (file: File) => {
    if (!PROFILE_PHOTO_ALLOWED_TYPES.has(file.type)) {
      message.error(t('studentHub.settingsMock.photoTypeError', 'Only JPG or PNG files are allowed.'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > PROFILE_PHOTO_MAX_BYTES) {
      message.error(
        t('studentHub.settingsMock.photoSizeError', `Photo must be ${PROFILE_PHOTO_MAX_MB} MB or smaller.`),
      );
      return Upload.LIST_IGNORE;
    }

    const formData = new FormData();
    formData.append('profileImage', file);
    const url = URL.createObjectURL(file);
    try {
      const token = localStorage.getItem(ACCESS_TOKEN);
      await axios.post(`${baseUrl}/users/update-profile-image`, formData, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        timeout: 30000,
      });
      setAvatarUrl(url);
      await invalidateGetMe();
      message.success(t('studentHub.settingsMock.avatarUpdated', 'Profile photo updated'));
    } catch (error: any) {
      message.error(
        error?.response?.data?.message ||
          error?.message ||
          t('common.error', 'Failed to upload profile photo'),
      );
    }
    return false;
  };

  // Membership & billing is a standalone page: only billing, no settings chrome.
  if (activeTab === 'subscription') {
    return (
      // No page heading: the plan section opens the page.
      <ApplicantPage>
        <div className={`${styles.page} ${embeddedInHub ? styles.pageEmbedded : ''}`}>
          <SubscriptionTab />
        </div>
      </ApplicantPage>
    );
  }

  // The experience switch is for administrators; old student links open Account.
  // Wait for the profile so a refresh doesn't bounce an administrator.
  if (activeTab === 'experience' && !canSeeExperience) {
    return profile ? <Navigate to={ACCOUNT_SETTINGS_PATH} replace /> : null;
  }

  const heading = {
    profile: {
      title: t('accountNav.accountConnections', 'Account & connections'),
      subtitle: t('studentHub.settingsMock.accountConnectionsSubtitle', 'Your identity on TopCoach and connected apps.'),
    },
    school: {
      title: t('studentHub.orgMembership.settingsTitle', 'School & counselors'),
      subtitle: t('studentHub.settingsMock.schoolSubtitle', 'Your school connection and what counselors can see.'),
    },
    notifications: {
      title: t('applicant.nav.notifications', 'Notifications'),
      subtitle: t('studentHub.settingsMock.notificationsInfoSubtitle', 'How TopCoach reaches you.'),
    },
    referrals: {
      title: t('settings.referrals.tab', 'Referrals'),
      subtitle: t('studentHub.settingsMock.referralsSubtitle', 'Your referral code, balance and activity.'),
    },
    experience: {
      title: t('studentHub.settingsMock.experience', 'Experience'),
      subtitle: t('studentHub.settingsMock.experienceSubtitle', 'Available to administrators only.'),
    },
  }[activeTab];

  const telegramConnected = tg?.status === 'connected';
  const telegramRow = (
    <div className={styles.appRow}>
      <span className={styles.appIcon} aria-hidden>
        <Send size={17} strokeWidth={1.9} />
      </span>
      <span className={styles.appText}>
        <strong>{t('studentHub.settingsMock.telegram', 'Telegram')}</strong>
        <small>
          {telegramConnected
            ? tg?.phoneNumber || t('studentHub.settingsMock.telegramConnected', 'Connected')
            : t('studentHub.settingsMock.telegramNotConnectedShort', 'Session reminders on Telegram')}
        </small>
      </span>
      {telegramConnected && (
        <span className={styles.connectedPill}>
          <CheckCircle2 size={13} strokeWidth={2.2} aria-hidden />
          {t('studentHub.settingsMock.telegramConnected', 'Connected')}
        </span>
      )}
      <Button onClick={() => setTgModalOpen(true)}>
        {telegramConnected
          ? t('studentHub.settingsMock.telegramManage', 'Manage')
          : t('studentHub.settingsMock.telegramConnectShort', 'Connect')}
      </Button>
    </div>
  );

  return (
    <ApplicantPage
      title={heading.title}
      subtitle={heading.subtitle}
    >
    <div className={`${styles.page} ${embeddedInHub ? styles.pageEmbedded : ''}`}>

      {activeTab === 'school' && (
        <section className={styles.stack} aria-label={heading.title}>
          <SchoolPairingForm />
          <OrgMembershipSidebar details />
        </section>
      )}

      {activeTab === 'profile' && (
        <form
          className={styles.accountMain}
          onSubmit={(e) => {
            e.preventDefault();
            if (profileDirty) void saveProfile();
          }}
        >
          {/* Identity: the photo uploads right away, the text fields use the save bar. */}
          <section className={styles.card2} aria-labelledby="settings-profile-title">
            <header className={styles.cardHead}>
              <h3 id="settings-profile-title">{t('studentHub.settingsMock.profileGroup', 'Profile')}</h3>
              <p>{t('studentHub.settingsMock.profileHint', 'How you appear to mentors and other students.')}</p>
            </header>
            <div className={styles.photoRow}>
              <Avatar
                size={84}
                src={avatarSrc}
                icon={<User size={32} />}
                className={styles.identityAvatar}
                onError={() => {
                  setProfileImageBroken(true);
                  return true;
                }}
              />
              <div>
                <Upload showUploadList={false} beforeUpload={beforeUpload} accept="image/jpeg,image/png">
                  <Button>{t('studentHub.settingsMock.changePhoto', 'Change photo')}</Button>
                </Upload>
                <p className={styles.photoHint}>
                  {t('studentHub.settingsMock.photoHint', `JPG or PNG, up to ${PROFILE_PHOTO_MAX_MB} MB`)}
                </p>
              </div>
            </div>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>
                <span>{t('studentHub.settingsMock.fullName', 'Full name')}</span>
                <Input
                  className={styles.fieldInput}
                  value={displayName}
                  disabled={savingProfile}
                  status={profile && nameMissing ? 'error' : undefined}
                  onChange={(e) => { identityEdited.current = true; setSaveFailed(false); setDisplayName(e.target.value); }}
                />
              </label>
              <label className={styles.field}>
                <span>{t('studentHub.settingsMock.username', 'Username')}</span>
                <Input
                  className={styles.fieldInput}
                  prefix={<span className={styles.at}>@</span>}
                  value={username}
                  disabled={savingProfile}
                  onChange={(e) => { identityEdited.current = true; setSaveFailed(false); setUsername(normalizeUsernameInput(e.target.value)); }}
                />
              </label>
              <div className={`${styles.field} ${styles.fieldWide}`}>
                <span>{t('studentHub.settingsMock.email', 'Email')}</span>
                <div className={styles.readonly}>
                  {email}
                  <Lock size={13} strokeWidth={2} aria-label={t('studentHub.settingsMock.emailLocked', 'Cannot be changed here')} />
                </div>
              </div>
            </div>
          </section>

          {/* Connected apps */}
          <section className={styles.card2} aria-labelledby="settings-connected-title">
            <header className={styles.cardHead}>
              <h3 id="settings-connected-title">{t('studentHub.settingsMock.connected', 'Connected apps')}</h3>
              <p>{t('studentHub.settingsMock.connectedHint', 'Get reminders where you already are.')}</p>
            </header>
            {telegramRow}
          </section>

          {/* No "saved" claim until the account has actually loaded. */}
          {profile && (
            <SettingsSaveBar
              dirty={profileDirty}
              saving={savingProfile}
              failed={saveFailed}
              onDiscard={discardProfile}
            />
          )}
        </form>
      )}

      {/* The legacy "Subscription" card shown above used to live here; it
          has been removed. The new Phase 1B "Subscription & billing" tab
          (rendered below when activeTab === 'subscription') replaces it. */}

      {/* Experience mode: two selectable option cards instead of a
          dropdown, so both modes and what they mean are visible at once.
          Only administrators get here (see the redirect above). */}
      {activeTab === 'experience' && (
        <section className={styles.card2} aria-labelledby="settings-experience-title">
          <header className={styles.cardHead}>
            <h3 id="settings-experience-title">
              {t('studentHub.settingsMock.mockJourneyTitle', 'My Journey experience mode')}
            </h3>
            <p>
              {t(
                'studentHub.settingsMock.mockJourneyDescShort',
                'Preview the hub as a standard or a Community student.',
              )}
            </p>
          </header>
          <div
            className={styles.modeGrid}
            role="radiogroup"
            aria-label={t('studentHub.settingsMock.experienceModeAria', 'Choose My Journey experience mode')}
          >
            {[
              {
                value: 'out' as const,
                Icon: Compass,
                title: t('studentHub.hub.mockNotEnrolled', 'Standard experience'),
                desc: t(
                  'studentHub.settingsMock.modeStandardDesc',
                  'Major Match first, with programs and mentors to explore.',
                ),
              },
              {
                value: 'in' as const,
                Icon: UsersIcon,
                title: t('studentHub.hub.mockEnrolled', 'Community experience'),
                desc: t(
                  'studentHub.settingsMock.modeCommunityDesc',
                  'Learning progress, study buddies and the community feed.',
                ),
              },
            ].map((mode) => {
              const selected = (isCommunityEnrolled ? 'in' : 'out') === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={`${styles.modeOption} ${selected ? styles.modeOptionActive : ''}`}
                  onClick={() => {
                    if (selected) return;
                    setCommunityEnrolled(mode.value === 'in');
                    navigate('/student-hub?section=account&target=settings&tab=experience', { replace: true });
                  }}
                >
                  <span className={styles.modeIcon} aria-hidden>
                    <mode.Icon size={18} strokeWidth={1.9} />
                  </span>
                  <span className={styles.modeText}>
                    <strong>{mode.title}</strong>
                    <small>{mode.desc}</small>
                  </span>
                  <span className={styles.modeCheck} aria-hidden>
                    {selected && <Check size={13} strokeWidth={2.8} />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Subscription & billing — Phase 1B scaffold. All data is
          mocked from `subscription/_mocks/subscription.fixtures.ts`;
          flip states with `?state=active|trialing|past_due|canceled|none`. */}

      {activeTab === 'referrals' && <ReferralsTab />}

      {/* Preferences have no backend yet, so say so instead of listing
          channels or drawing switches that would do nothing. */}
      {activeTab === 'notifications' && (
        <div className={styles.stack}>
          <section className={styles.card2} aria-labelledby="settings-notifications-title">
            <header className={`${styles.cardHead} ${styles.cardHeadOnly}`}>
              <h3 id="settings-notifications-title">
                {t('studentHub.settingsMock.notificationPrefsTitle', 'Notification preferences are not available yet')}
              </h3>
              <p>
                {t('studentHub.settingsMock.notificationPrefsBody', 'You can’t choose topics or channels for now.')}
              </p>
            </header>
          </section>
          <section className={styles.card2} aria-labelledby="settings-telegram-title">
            <header className={styles.cardHead}>
              <h3 id="settings-telegram-title">
                {t('studentHub.settingsMock.telegramReminders', 'Reminders on Telegram')}
              </h3>
            </header>
            {telegramRow}
          </section>
        </div>
      )}

      {(activeTab === 'profile' || activeTab === 'notifications') && (
        <TelegramConnectionModal visible={tgModalOpen} onClose={() => setTgModalOpen(false)} />
      )}
    </div>
    </ApplicantPage>
  );
}
