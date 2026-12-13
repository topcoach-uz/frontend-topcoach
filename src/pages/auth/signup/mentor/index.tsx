import { useTranslation } from 'react-i18next';
import { FormInstance } from 'antd/lib';
import { Link } from 'react-router-dom';
import AlreadyHaveAccount from 'src/components/AlreadyHaveAccount';
import { Logo } from 'src/components/logos';
import AcademicInfo from '../_components/academicInfo';
import Background from '../_components/background';
import { FormButtonsProps } from '../_components/buttons';
import DetailedInfo from '../_components/detailedInfo';
import PersonalInfo from '../_components/personalInfo';
import Support from '../_components/support';
import AboutMeAndMotivation from '../_components/aboutMeAndMotivation';
import styles from './mentor.module.scss';
import useMentorSignup from './useMentorSignup';

export interface MentorRegistrationFormProps {
  form: FormInstance;
  formButtonsProps: FormButtonsProps;
  checkEmail?: string;
}

const STEP_COUNT = 6;

export default function MentorRegistration() {
  const { t } = useTranslation();
  const {
    current,
    form,
    onComplete,
    onNext,
    onPrev,
    loading,
    formError,
  } = useMentorSignup();
  const formButtonsProps = { current, lastStep: STEP_COUNT - 1, onNext, onPrev, onComplete };

  return (
    <div className={styles.registration}>
      <div
        className={styles.progress}
        role="progressbar"
        aria-label={t('btn.signUp')}
        aria-valuemin={0}
        aria-valuemax={STEP_COUNT}
        aria-valuenow={current + 1}
      >
        {Array.from({ length: STEP_COUNT }, (_, index) => (
          <span key={index} className={index <= current ? styles.active : undefined} />
        ))}
      </div>

      <Link to="/">
        <Logo className={styles.logo} />
      </Link>
      {current === 0 ? (
        <PersonalInfo
          form={form}
          formButtonsProps={formButtonsProps}
        />
      ) : current === 1 ? (
        <DetailedInfo
          form={form}
          formButtonsProps={formButtonsProps}
          formError={formError}
        />
      ) : current === 2 ? (
        <AcademicInfo
          form={form}
          formButtonsProps={formButtonsProps}
        />
      ) : current === 3 ? (
        <AboutMeAndMotivation
          form={form}
          formButtonsProps={formButtonsProps}
        />
      ) : current === 4 ? (
        <Support
          form={form}
          formButtonsProps={formButtonsProps}
        />
      ) : current === STEP_COUNT - 1 ? (
        <Background
          form={form}
          formButtonsProps={{ ...formButtonsProps, loading }}
        />
      ) : (
        ''
      )}
      <AlreadyHaveAccount />
    </div>
  );
}
