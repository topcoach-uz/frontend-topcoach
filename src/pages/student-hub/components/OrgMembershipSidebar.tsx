import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { SCHOOL_SETTINGS_PATH } from 'src/lib/accountNavigation';
import { Building2, Eye } from 'lucide-react';
import { LoaderBlock } from 'src/components/loader';
import { useGetMyOrgMembershipQuery } from '../../../app/services/student-hub/orgMembershipApi';
import './OrgMembershipSidebar.scss';
import { useStudentSchoolLabel } from '../useStudentSchoolLabel';

interface OrgMembershipSidebarProps {
  /** When true, do not fetch or render (read-only / staff preview). */
  skip?: boolean;
  /** Full membership information lives in Settings. */
  details?: boolean;
}

/** "Springfield High School" -> "SH" */
const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');

/** "Mar 2026", or null when the backend has no join date on the row. Short
    month so "Member since …" fits one line in the narrow sidebar. */
const joinedLabel = (joinedAt: string | null): string | null => {
  if (!joinedAt) return null;
  const date = new Date(joinedAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });
};

const OrgMembershipSidebar: React.FC<OrgMembershipSidebarProps> = ({
  skip,
  details = false,
}) => {
  const { t } = useTranslation();
  const schoolName = useStudentSchoolLabel();
  const [now, setNow] = useState(Date.now);
  const {
    data: memberships,
    isLoading,
    isError,
    refetch,
  } = useGetMyOrgMembershipQuery(undefined, { skip: !!skip, pollingInterval: 60_000, refetchOnFocus: true, refetchOnMountOrArgChange: true });

  useEffect(() => {
    if (skip) return;
    const next = Math.min(...(memberships ?? []).map((m) => m.pairingExpiresAt ? new Date(m.pairingExpiresAt).getTime() : Infinity).filter((time) => time > Date.now()));
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => {
      setNow(Date.now());
      void refetch();
    }, Math.min(next - Date.now() + 50, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [memberships, skip, refetch, now]);

  if (skip) return null;
  if (isLoading) return details ? <LoaderBlock minHeight={96} size={32} /> : null;

  // A student with no organization is the common case and gets nothing. An
  // error is different: we do not know whether they have one, so say that
  // rather than implying they have none.
  if (isError && !details) {
    return <Link className="org-school-link" to={SCHOOL_SETTINGS_PATH}><Building2 size={16} aria-hidden="true" /><span>{t('studentHub.orgMembership.settingsTitle', 'School & counselors')}</span></Link>;
  }
  if (isError) {
    return (
      <div className="org-side org-side--error">
        <p className="org-side-fallback">
          {t(
            'studentHub.orgMembership.loadFailed',
            'Your organization details could not be loaded just now.',
          )}
        </p>
      </div>
    );
  }

  const rows = (memberships ?? []).filter((m) => !!m.organization && (!m.pairingExpiresAt || new Date(m.pairingExpiresAt).getTime() > Math.max(now, Date.now())));
  if (!rows.length) return details ? <p>{t('studentHub.orgMembership.empty', 'You are not connected to a school or organization.')}</p> : null;

  if (!details) return (
    <div className="org-school-footer">
      {rows.map(({ organization: org }) => (
        <Link key={org.id} className="org-school-link" to={SCHOOL_SETTINGS_PATH} title={schoolName(org.name)}>
          <Building2 size={16} aria-hidden="true" />
          <span>{schoolName(org.name)}</span>
        </Link>
      ))}
    </div>
  );

  return (
    <div className="org-side org-side--settings">
      {rows.map(({ organization: org, joinedAt, pairingExpiresAt }) => {
        const joined = joinedLabel(joinedAt);
        return (
          <div className="org-side-item" key={org.id}>
            <div className="org-side-head">
              {org.logoUrl ? (
                <img
                  className="org-side-logo"
                  src={org.logoUrl}
                  alt={t(
                    'studentHub.orgMembership.logoAlt',
                    '{{orgName}} logo',
                    { orgName: schoolName(org.name) },
                  )}
                />
              ) : (
                <div
                  className="org-side-logo org-side-logo--fallback"
                  aria-hidden="true"
                >
                  {initials(schoolName(org.name)) || <Building2 size={16} />}
                </div>
              )}
              <div className="org-side-headtext">
                <p className="org-side-name" title={schoolName(org.name)}>
                  {schoolName(org.name)}
                </p>
                {pairingExpiresAt && <p className="org-side-meta">
                  {t('schoolPairing.expires', 'Automatically unpairs on {{date}}.', { date: new Date(pairingExpiresAt).toLocaleString() })}
                </p>}
                <p className="org-side-meta">
                  {joined
                    ? t('studentHub.orgMembership.memberSince', 'Member since {{joined}}', { joined })
                    : t('studentHub.orgMembership.eyebrow', 'Your organization')}
                </p>
              </div>
            </div>

            {/* What membership means in practice. A student should not have
                to infer that staff can see their work. */}
            <p className="org-side-body">
              <Eye size={13} aria-hidden="true" />
              <span>
                {t(
                  'studentHub.orgMembership.visibility',
                  'Your counselors can see your progress, programs, tasks and sessions.',
                )}
              </span>
            </p>
          </div>
        );
      })}
    </div>
  );
};

export default OrgMembershipSidebar;
