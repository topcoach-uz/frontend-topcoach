import React, { useState } from 'react';
import { Modal, Input, Button, message } from 'antd';
import { CheckCircle2, Clock, AlertCircle, Key } from 'lucide-react';
import { useVerifyTelegramCodeMutation, useUnlinkTelegramMutation, useGetTelegramStatusQuery } from 'src/app/services/users';
import './TelegramConnectionModal.scss';

interface TelegramConnectionContentProps {
  counselor?: boolean;
  /** Close the dialog or advance onboarding after successful verification. */
  onConnected?: () => void;
}

/** Shared by onboarding and the student and counselor Telegram dialogs. */
const TelegramConnectionContent: React.FC<TelegramConnectionContentProps> = ({ counselor, onConnected }) => {
  const [code, setCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [verifyTelegramCode, { isLoading }] = useVerifyTelegramCodeMutation();
  const [unlinkTelegram, { isLoading: isUnlinking }] = useUnlinkTelegramMutation();
  const { data, refetch, isLoading: loadingStatus, isError } =
    useGetTelegramStatusQuery(undefined, { refetchOnMountOrArgChange: true });
  const connected = data?.status === 'connected';

  const handleSubmit = async () => {
    if (code.length !== 6 || isLoading) return;
    setErrorMsg('');

    try {
      const result = await verifyTelegramCode({ code }).unwrap();
      if (result?.success) {
        message.success('Telegram connected successfully!');
        setCode('');
        // RTK Query refreshes TelegramStatus for all open views on either mutation.
        onConnected?.();
      } else {
        // Handle case where result exists but success is false
        setErrorMsg(result?.message || 'Failed to verify code');
      }
    } catch (error: any) {
      // Handle different error formats
      let errorMessage = 'Failed to verify code';

      if (error?.data?.message) {
        errorMessage = error.data.message;
      } else if (error?.error?.data?.message) {
        errorMessage = error.error.data.message;
      } else if (error?.message) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      }

      setErrorMsg(errorMessage);
    }
  };

  const handleUnlink = () => {
    Modal.confirm({
      title: 'Disconnect Telegram?',
      content: "This stops all Telegram alerts for your TopCoach account until you reconnect.",
      okText: 'Disconnect',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      // Portalled separately from the modal/inline content, so it needs its own class.
      className: 'tc-telegram-confirm',
      onOk: async () => {
        try {
          await unlinkTelegram().unwrap();
          message.success('Telegram disconnected');
          setCode('');
          setErrorMsg('');
        } catch (error: any) {
          const errorMessage =
            error?.data?.message || error?.error?.data?.message || error?.message || 'Failed to disconnect Telegram';
          message.error(errorMessage);
        }
      },
    });
  };

  if (loadingStatus) return <p role="status">Checking Telegram connection…</p>;
  if (isError) {
    return (
      <div className="tc-tg-panel" role="alert">
        <p className="tc-tg-panelLead">We couldn’t check your Telegram connection.</p>
        <Button onClick={() => refetch()}>Try again</Button>
      </div>
    );
  }

  const getStatusIcon = () => {
    switch (data?.status) {
      case 'connected':
        return <CheckCircle2 size={18} />;
      case 'pending':
        return <Clock size={18} />;
      case 'failed':
        return <AlertCircle size={18} />;
      default:
        return null;
    }
  };

  const getStatusText = () => {
    switch (data?.status) {
      case 'connected':
        return 'Connected';
      case 'pending':
        return 'Pending Connection';
      case 'failed':
        return 'Connection Failed';
      default:
        return 'Not Connected';
    }
  };

  return (
    <div>
      <div style={{ width: '100%' }}>
        <div>
          {/* Status reads as one calm line rather than a large centred
              icon block, matching the settings cards behind it. */}
          <div className={`tc-tg-status${connected ? ' tc-tg-status--connected' : ''}`}>
            {getStatusIcon()}
            <div>
              <div className="tc-tg-statusText">{getStatusText()}</div>
              {counselor && (
                <div className="tc-tg-statusSub">
                  Get private alerts for new student messages, task submissions and updates,
                  extension requests, and session confirmations or declines. Open TopCoach for details.
                </div>
              )}
              {!counselor && connected && (
                <div className="tc-tg-statusSub">You'll get session updates on Telegram.</div>
              )}
            </div>
          </div>

          {/* Connected State */}
          {connected && (
            <div className="tc-tg-panel">
              {!counselor && (
                <>
                  <p className="tc-tg-panelLead">You'll receive:</p>
                  <ul className="tc-tg-list">
                    <li>Session confirmations</li>
                    <li>Session updates and changes</li>
                    <li>Session cancellations</li>
                  </ul>
                  <hr className="tc-tg-divider" />
                </>
              )}
              <p className="tc-tg-note">
                Linked to the wrong Telegram? Disconnect to link a different
                account.
              </p>
              <Button
                className="tc-tg-ghostBtn"
                loading={isUnlinking}
                onClick={handleUnlink}
              >
                Disconnect
              </Button>
            </div>
          )}

          {/* Connection Form */}
          {!connected && (
            <div style={{ width: '100%' }}>
              <h3 className="tc-tg-stepTitle">1. Share your contact</h3>
              <p className="tc-tg-stepHint">
                Open{' '}
                <a
                  href="https://t.me/topcoach_official_bot"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  @topcoach_official_bot
                </a>{' '}
                in Telegram, tap “Start”, then “Share my contact”.
              </p>

              <hr className="tc-tg-divider" />

              <h3 className="tc-tg-stepTitle">2. Enter the code</h3>
              <p className="tc-tg-stepHint">
                The bot replies with a 6-character code.
              </p>

              <Input
                className="tc-tg-codeInput"
                aria-label="Telegram connection code"
                placeholder="A1B2C3"
                value={code}
                onPressEnter={handleSubmit}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6))}
                maxLength={6}
                prefix={<Key size={16} />}
              />

              <div className="tc-tg-tips">
                Your code expires after 10 minutes. Keep it private.
              </div>

              {errorMsg && (
                <div className="tc-tg-error" role="alert">
                  <strong>We couldn't connect that code</strong>
                  <span>{errorMsg}</span>
                </div>
              )}

              <Button
                className="tc-tg-submit"
                size="large"
                type="primary"
                onClick={handleSubmit}
                loading={isLoading}
                disabled={code.length !== 6}
              >
                Verify and connect
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TelegramConnectionContent;
