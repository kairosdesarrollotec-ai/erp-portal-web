import { useEffect, useState } from 'react';
import { holdRemaining, type HoldRemaining } from './hold-countdown';

/** Cuenta regresiva viva (cada segundo) hacia `holdExpiresAt`; null si la reserva no tiene bloqueo. */
export function useHoldCountdown(holdExpiresAt: string | null | undefined): HoldRemaining | null {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!holdExpiresAt) return undefined;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [holdExpiresAt]);
  return holdRemaining(holdExpiresAt, now);
}
