import { useEffect, useState } from 'react';
import { getNotarySchedule } from './rentals-client';
import type { NotaryScheduleResponse } from './rentals-client-types';

interface ScheduleState {
  /** Fecha/hora (ISO) para la que se obtuvo `schedule`; null si todavía no hubo respuesta. */
  key: string | null;
  schedule: NotaryScheduleResponse | null;
  failed: boolean;
}

/**
 * Bloque F4 (15-dic-2026): consulta el horario de la notaría y si atiende en la fecha/hora indicada (ISO con offset de Lima).
 * Si la consulta falla no bloquea el paso: el back vuelve a evaluar el horario al evaluar la notaría.
 */
export function useNotarySchedule(
  getIdToken: () => Promise<string>,
  atIso: string | null,
  enabled: boolean,
): { schedule: NotaryScheduleResponse | null; loading: boolean; failed: boolean } {
  const [state, setState] = useState<ScheduleState>({ key: null, schedule: null, failed: false });

  useEffect(() => {
    if (!enabled || !atIso) return;
    const controller = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const idToken = await getIdToken();
        const res = await getNotarySchedule(idToken, atIso, controller.signal);
        if (cancelled) return;
        setState({ key: atIso, schedule: res, failed: false });
      } catch {
        if (cancelled) return;
        setState((prev) => ({ ...prev, key: atIso, failed: true }));
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
    // getIdToken viene del contexto de auth; se vuelve a consultar solo al cambiar la fecha/hora.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atIso, enabled]);

  const loading = enabled && !!atIso && state.key !== atIso;
  return { schedule: state.schedule, loading, failed: state.failed };
}
