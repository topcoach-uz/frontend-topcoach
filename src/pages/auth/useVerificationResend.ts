import { useEffect, useRef, useState } from "react";
import { api } from "src/app/api";

export function useVerificationResend() {
  const [status, setStatus] = useState<
    "pending" | "accepted" | "failed" | "unknown"
  >();
  const [recipient, setRecipient] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  const send = async (email: string) => {
    if (lock.current || seconds || !email.trim()) return;
    lock.current = true;
    setRecipient(email.trim());
    setBusy(true);
    setStatus("pending");
    try {
      const response = await api.auth.resendEmail({ email: email.trim() });
      setStatus(response.data?.emailStatus ?? "pending");
    } catch {
      setStatus("unknown");
    } finally {
      // Match the one-minute /auth/resend/email throttle.
      setSeconds(60);
      lock.current = false;
      setBusy(false);
    }
  };
  return { send, status, seconds, busy, recipient };
}
