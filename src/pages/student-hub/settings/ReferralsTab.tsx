import ReferralsPanel from 'src/components/referral/ReferralsPanel';
import styles from './ReferralsTab.module.scss';

/**
 * Student hub settings tab. The panel itself is shared with the mentor
 * console; the wrapper adds the student workspace's glass styling only here.
 * `settings-referrals` is the unhashed hook used by settingsWorkspace.scss.
 */
export default function ReferralsTab() {
  return (
    <div className={`settings-referrals ${styles.referrals}`}>
      <ReferralsPanel />
    </div>
  );
}
