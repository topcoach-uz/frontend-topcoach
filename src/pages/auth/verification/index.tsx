import { Button } from 'antd';
import { useVerificationResend } from '../useVerificationResend';
import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { api } from 'src/app/api';
import { login } from 'src/app/slices/authSlice';
import { useAppDispatch } from 'src/app/store';
import useParamsHook from 'src/hooks/params';
import useColors from 'src/hooks/useColors';
import styles from './verification.module.scss';
import { Logo } from 'src/components/logos';
import { InfoIcon, Tick2Icon } from 'src/components/icons';
import { CustomText } from 'src/components/common';
import { themeFontWeight } from 'src/constants/theme';

export default function VerificationPage() {
  const colors = useColors();
  const { searchParams } = useParamsHook();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const verificationStarted = useRef(false);
  const { t } = useTranslation();
  const verified =
    searchParams.get('verified') && !!searchParams.get('verified');
  const email = searchParams.get('email') ?? '';
  const token = searchParams.get('token') ?? '';
  // Keep the invitation destination through email verification. Only same-site
  // paths may be restored from the URL or local storage.
  const redirectTo = (() => {
    const raw = searchParams.get('redirect');
    if (raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/auth'))
      return raw;
    try {
      const stored = localStorage.getItem('redirectAfterLogin');
      if (stored && stored.startsWith('/') && !stored.startsWith('//')) return stored;
    } catch {
      /* ignore private-mode read failures */
    }
    return '';
  })();

  const isVerified = verified ?? false;

  const resend = useVerificationResend();
  const initial = searchParams.get('delivery');
  const delivery = resend.status ?? (initial === 'failed' || initial === 'accepted' ? initial : 'pending');
  const [isProcessing, setIsProcessing] = useState(false);
  const [verificationError, setVerificationError] = useState('');

  // Handle token verification
  useEffect(() => {
    if (token && !isVerified && !verificationStarted.current) {
      verificationStarted.current = true;
      setIsProcessing(true);
      setVerificationError('');
      
      // Call the backend verification endpoint using the API
      api.auth
        .verifyEmail({ token })
        .then((response: any) => {
          // Success - use redirectUrl from response if available, otherwise use default
          const tokens = response?.data?.user;
          if (tokens?.access && tokens?.refresh) {
            dispatch(login(tokens));
            api.instance.defaults.headers['Authorization'] = `Bearer ${tokens.access}`;
            localStorage.removeItem('redirectAfterLogin');
            window.location.href = redirectTo || '/';
          } else {
            window.location.href = response?.data?.redirectUrl || '/?verified=true';
          }
        })
        .catch((error) => {
          setVerificationError(error?.response?.data?.message || 'Verification failed. Please try again.');
          setIsProcessing(false);
        });
    }
  }, [token, isVerified, redirectTo, dispatch, navigate]);

  // Compatibility for older verification links that return only a success flag.
  useEffect(() => {
    if (!verified) return;
    const target = redirectTo
      ? `/auth/signin?redirect=${encodeURIComponent(redirectTo)}`
      : '/auth/signin';
    const timer = setTimeout(() => navigate(target), 5000);
    return () => clearTimeout(timer);
  }, [verified, redirectTo, navigate]);

  return (
    <div className={styles.container}>
      <div className={styles.wrapper}>
        <div className={styles.logo_wrapper}>
          <Link className={styles.logo} to="/">
            <Logo />
          </Link>
        </div>
        <div className={styles.tick_wrapper}>
          {isVerified ? (
            <Tick2Icon width={120} height={120} fill={colors.colorSuccess} />
          ) : (
            ''
          )}
        </div>{' '}
        <CustomText
          color={colors.colorText}
          fontWeight={themeFontWeight.fontWeightSemibold}
          fontSize={32}
        >
          {isProcessing 
            ? 'Verifying Email...' 
            : isVerified 
              ? t('signUp.verified') 
              : verificationError 
                ? 'Verification Failed' 
                : t('verification.heading')}
        </CustomText>
        <CustomText
          color={colors.colorTextDescription}
          lineHeight="22px"
          mb={24}
        >
          {isProcessing 
            ? 'Please wait while we verify your email address...'
            : isVerified
              ? t('signUp.rediredToLogin')
              : verificationError
                ? verificationError
                : <span role="status">{t(`verification.${delivery}`, { email })}</span>}
        </CustomText>
        {isProcessing ? (
          <div style={{ textAlign: 'center', marginTop: '20px' }}>
            <div style={{ marginBottom: '10px' }}>Processing...</div>
          </div>
        ) : isVerified ? (
          ''
        ) : verificationError ? (
          <div style={{ textAlign: 'center', marginTop: '20px' }}>
            <CustomText
              color={colors.colorError || '#ff4d4f'}
              style={{ marginBottom: '20px' }}
            >
              {verificationError}
            </CustomText>
            <Button
              type="primary"
              onClick={() => window.location.reload()}
              style={{ marginRight: '10px' }}
            >
              Try Again
            </Button>
            <Button
              onClick={() =>
                navigate(
                  redirectTo
                    ? `/auth/signin?redirect=${encodeURIComponent(redirectTo)}`
                    : '/auth/signin'
                )
              }
            >
              Go to Login
            </Button>
          </div>
        ) : (
          <>
            <div className={styles.info_message}>
              <InfoIcon />
              <div className={styles.info_description}>
                <CustomText
                  color={colors.colorTextBase}
                  fontWeight={themeFontWeight.fontWeightMedium}
                  mb={8}
                >
                  {t('signUp.noEmailText')}
                </CustomText>
                <ul className={styles.list}>
                  <li>{t('signUp.detail1')}</li>
                  <li>{t('signUp.detail2')}</li>
                </ul>
              </div>
            </div>
            <CustomText
              style={{ display: 'block' }}
              color={colors.colorTextSecondary}
              lineHeight="22px"
            >
              {t('signUp.trouble')}
              <Button
                type="link"
                className={styles.link}
                onClick={() => resend.send(email)}
                loading={resend.busy}
                disabled={!email || resend.busy || resend.seconds > 0}
              >
                {resend.seconds > 0
                  ? `${t('signUp.resend')} (${resend.seconds}s)`
                  : t('signUp.resend')}
              </Button>
              {t('signIn.or')}
              <Button
                type="link"
                href="https://t.me/topcoach_support_dev_bot"
                target="_blank"
                className={styles.link}
              >
                {t('signUp.support')}
              </Button>
            </CustomText>
          </>
        )}
      </div>
    </div>
  );
}
