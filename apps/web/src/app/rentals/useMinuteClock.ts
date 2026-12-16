import { useEffect, useState } from 'react';

/** Hora actual que se refresca cada 30 s (para avisos que dependen del reloj, como el cierre de la notaría). */
export function useMinuteClock(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
