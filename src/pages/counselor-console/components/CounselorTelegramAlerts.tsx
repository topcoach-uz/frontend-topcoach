import { useState } from 'react';
import { Send } from 'lucide-react';
import { useGetTelegramStatusQuery } from 'src/app/services/users';
import TelegramConnectionModal from 'src/components/TelegramConnectionModal';

interface Props {
  showLabels: boolean;
  onOpen: () => void;
}

export default function CounselorTelegramAlerts({ showLabels, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const { data, isLoading, isError } = useGetTelegramStatusQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const connected = !isError && data?.status === 'connected';
  const status = isLoading ? 'Checking…'
    : isError ? 'Check connection'
    : connected ? 'Connected'
    : data?.status === 'pending' ? 'Finish connecting'
    : 'Connect your account';

  return (
    <>
      <button
        type="button"
        className="counselor-console-nav-item cc-telegram-alerts"
        aria-haspopup="dialog"
        aria-label={`Telegram alerts, ${status}`}
        title={showLabels ? undefined : `Telegram alerts, ${status}`}
        onClick={() => {
          onOpen();
          setOpen(true);
        }}
      >
        <Send className="counselor-console-nav-item-icon" size={18} strokeWidth={1.75} />
        {showLabels && (
          <span>
            Telegram alerts
            <small className={connected ? 'cc-telegram-connected' : undefined}>{status}</small>
          </span>
        )}
      </button>
      {open && <TelegramConnectionModal counselor visible onClose={() => setOpen(false)} />}
    </>
  );
}
