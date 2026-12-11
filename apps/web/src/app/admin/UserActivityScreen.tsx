import { useCallback, useEffect, useState } from 'react';
import { AppHeader } from '../shared/AppHeader';
import { Button, LoadingState } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { formatLimaDateTime, limaDateToInstant, limaEndOfDayInstant } from '../shared/lima-time';
import { ActorLabel } from '../shared/actors/ActorLabel';
import { useWorkContextForAdmin } from './useWorkContextForAdmin';
import { listUserActivity, type UserActivityItem } from './user-activity-client';
import styles from './AuditEventsScreen.module.css';

type State = 'LOADING' | 'READY' | 'EMPTY' | 'FORBIDDEN' | 'RECOVERABLE_ERROR';

function isForbidden(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { status?: number }).status === 403;
}

function minutes(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value)} min`;
}

function stamp(value: string | null | undefined): string {
  return value ? formatLimaDateTime(value) : 'Sin registro';
}

/** Admin → Auditoría → «Uso del personal»: control de quién ingresó, cuándo y cuánto demora en cada proceso. Solo lectura. */
export function UserActivityScreen() {
  const { context, loading: contextLoading } = useWorkContextForAdmin();
  const [state, setState] = useState<State>('LOADING');
  const [items, setItems] = useState<UserActivityItem[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const load = useCallback(
    async (from: string, to: string) => {
      if (!context) return;
      setState('LOADING');
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) throw new Error('Sesión no disponible');
        const idToken = await user.getIdToken();
        const result = await listUserActivity(idToken, context.companyId, context.branchId, {
          from: (from && limaDateToInstant(from)) || undefined,
          to: (to && limaEndOfDayInstant(to)) || undefined,
        });
        setItems(result);
        setState(result.length === 0 ? 'EMPTY' : 'READY');
      } catch (err) {
        setState(isForbidden(err) ? 'FORBIDDEN' : 'RECOVERABLE_ERROR');
      }
    },
    [context],
  );

  useEffect(() => {
    if (!contextLoading && context) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load('', '');
    } else if (!contextLoading && !context) {
      queueMicrotask(() => setState('RECOVERABLE_ERROR'));
    }
  }, [context, contextLoading, load]);

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Uso del personal" />
      <div className={styles.content}>
        <section className={styles.filters}>
          <label className={styles.field}>
            <span>Desde</span>
            <input className={styles.input} type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span>Hasta</span>
            <input className={styles.input} type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          <Button type="button" variant="primary" onClick={() => void load(dateFrom, dateTo)}>
            Aplicar
          </Button>
        </section>

        {state === 'LOADING' && <LoadingState message="Cargando uso del personal…" />}
        {state === 'FORBIDDEN' && <p role="alert">No tienes permiso para ver el uso del personal.</p>}
        {state === 'RECOVERABLE_ERROR' && (
          <p role="alert">
            No pudimos cargar el uso del personal.{' '}
            <Button type="button" variant="secondary" size="sm" onClick={() => void load(dateFrom, dateTo)}>
              Reintentar
            </Button>
          </p>
        )}
        {state === 'EMPTY' && <p>No hay actividad de personal en el periodo seleccionado.</p>}

        {state === 'READY' && (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Último ingreso</th>
                  <th>Última actividad</th>
                  <th>Sesiones</th>
                  <th>Último registro (consulta / reserva / alquiler / devolución)</th>
                  <th>Promedio por proceso (consulta / alquiler / devolución)</th>
                </tr>
              </thead>
              <tbody>
                {items.map((u) => (
                  <tr key={u.userId} data-testid="user-activity-row">
                    <td data-label="Usuario">
                      <ActorLabel email={u.userEmail} name={u.userName} />
                    </td>
                    <td data-label="Último ingreso">{stamp(u.lastLoginAt)}</td>
                    <td data-label="Última actividad">{stamp(u.lastActivityAt)}</td>
                    <td data-label="Sesiones">{u.sessionsCount}</td>
                    <td data-label="Último registro">
                      {[u.lastRecords.inquiry, u.lastRecords.reservation, u.lastRecords.rental, u.lastRecords.return]
                        .map((r) => (r?.occurredAt ? formatLimaDateTime(r.occurredAt) : '—'))
                        .join(' / ')}
                    </td>
                    <td data-label="Promedio">
                      {minutes(u.processAverages.inquiryDurationMinutes)} / {minutes(u.processAverages.rentalDurationMinutes)} /{' '}
                      {minutes(u.processAverages.returnDurationMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
