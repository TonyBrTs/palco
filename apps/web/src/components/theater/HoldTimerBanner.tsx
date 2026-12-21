import { useEffect, useRef, useState } from 'react';

interface HoldTimerBannerProps {
  expiresAt: string | null;
  clockOffsetMs: number;
  onExpired?: () => void;
}

export function HoldTimerBanner({ expiresAt, clockOffsetMs, onExpired }: HoldTimerBannerProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const onExpiredRef = useRef(onExpired);
  onExpiredRef.current = onExpired;

  useEffect(() => {
    if (!expiresAt) {
      setRemainingSeconds(0);
      return;
    }

    const expiryMs = Date.parse(expiresAt);
    let firedExpired = false;

    const tick = () => {
      const serverNowMs = Date.now() + clockOffsetMs;
      const diffSec = Math.max(0, Math.ceil((expiryMs - serverNowMs) / 1000));
      setRemainingSeconds(diffSec);
      if (diffSec === 0 && !firedExpired) {
        firedExpired = true;
        onExpiredRef.current?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, clockOffsetMs]);

  if (!expiresAt) return null;

  const mins = Math.floor(remainingSeconds / 60);
  const secs = remainingSeconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const isUrgent = remainingSeconds <= 60;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm ${
        isUrgent
          ? 'border-[#6b3135] bg-[var(--status-error-bg)] text-[#f5c2c4]'
          : 'border-[#5a4526] bg-[#211b12] text-[var(--text-primary)]'
      }`}
    >
      <span>Tiempo para completar tu compra</span>
      <span className="font-mono-tabular text-base font-semibold text-[var(--accent-gold)]">
        {formatted}
      </span>
    </div>
  );
}
