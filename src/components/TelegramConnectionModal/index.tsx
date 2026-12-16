import React from 'react';
import { Modal } from 'antd';
import { Send } from 'lucide-react';
import TelegramConnectionContent from './TelegramConnectionContent';
import './TelegramConnectionModal.scss';

interface TelegramConnectionModalProps {
  visible: boolean;
  onClose: () => void;
  counselor?: boolean;
}

const TelegramConnectionModal: React.FC<TelegramConnectionModalProps> = ({
  visible,
  onClose,
  counselor,
}) => {
  return (
    <Modal
      title={
        <h2 className="tc-tg-title">
          <Send size={17} />
          {counselor ? 'Telegram alerts' : 'Connect Telegram'}
        </h2>
      }
      open={visible}
      onCancel={onClose}
      footer={null}
      width={520}
      centered
      className="tc-telegram-modal"
    >
      <TelegramConnectionContent counselor={counselor} onConnected={onClose} />
    </Modal>
  );
};

export default TelegramConnectionModal;
