import { useState } from 'react';
import { Button } from '../../design-system';
import { formatLimaTime } from '../shared/lima-time';
import { HOLD_EXTEND_LIMIT_MINUTES, isHoldLimitReached, isPresencialHold, type HoldLevel } from './hold-countdown';
import { useHoldCountdown } from './useHoldCountdown';
import type { ReservationSummary } from './reservations-client-types';
import styles from './ReservationHoldPanel.module.css';

const LEVEL_CLASS: Record<HoldLevel, string> = {
  GREEN: styles.green,
  AMBER: styles.amber,
  RED: styles.red,
  EXPIRED: styles.expired,
};

/** Etiqueta compacta de la bandeja: «mm:ss» con color de urgencia, o «Vencido». Solo borradores con bloqueo. */
export function HoldCountdownBadge({ reservation }: { reservation: Pick<ReservationSummary, 'status' | 'holdExpiresAt'> }) {
  const remaining = useHoldCountdown(reservation.status === 'DRAFT' ? reservation.holdExpiresAt : null);
  if (!remaining) return null;
  return (
    <span className={`${styles.badge} ${LEVEL_CLASS[remaining.level]}`} data-testid="hold-badge" data-level={remaining.level}>
      {remaining.level === 'EXPIRED' ? 'Vencido' : `Reservado ${remaining.label}`}
    </span>
  );
}

interface Props {
  reservation: ReservationSummary;
  /** Permiso de Front Office para ampliar el bloqueo. */
  canExtend: boolean;
  busy: boolean;
  onExtend: (reason: string) => Promise<unknown>;
  /** Tras vencer el bloqueo: recarga la reserva para volver a tomar el vehículo sin perder lo capturado. */
  onRetry: () => void;
}

/** T5 - cuenta regresiva «Vehículo reservado por X min» del borrador, con ampliación para Front Office. */
export function ReservationHoldPanel({ reservation, canExtend, busy, onExtend, onRetry }: Props) {
  const remaining = useHoldCountdown(reservation.status === 'DRAFT' ? reservation.holdExpiresAt : null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [newExpiry, setNewExpiry] = useState<string | null>(null);
  // F9: tras ampliar una vez en esta pantalla el tope queda alcanzado aunque el createdAt del servidor no lo refleje.
  const [extended, setExtended] = useState(false);

  if (!remaining || !reservation.holdExpiresAt) return null;
  const expired = remaining.level === 'EXPIRED';
  const presencial = isPresencialHold(reservation.holdChannel);
  const limitReached = presencial && (extended || isHoldLimitReached(reservation.createdAt, reservation.holdExpiresAt));
  const showExtend = canExtend && presencial && !expired;

  async function submit() {
    if (reason.trim().length < 5) return;
    const result = await onExtend(reason.trim());
    if (result) {
      setExtended(true);
      setNewExpiry(result && typeof result === 'object' && 'holdExpiresAt' in result ? String((result as { holdExpiresAt?: string }).holdExpiresAt ?? '') : null);
      setAsking(false);
      setReason('');
    }
  }

  return (
    <section className={styles.panel} aria-label="Bloqueo del vehículo" data-testid="hold-panel">
      <div className={styles.row}>
        {expired ? (
          <span className={`${styles.badge} ${styles.expired}`} data-testid="hold-badge" data-level="EXPIRED">Vencido</span>
        ) : (
          <>
            <span>Vehículo reservado por</span>
            <span className={`${styles.badge} ${LEVEL_CLASS[remaining.level]}`} data-testid="hold-badge" data-level={remaining.level}>
              {remaining.label} min
            </span>
          </>
        )}
        <span className={styles.muted}>Vence a las {formatLimaTime(reservation.holdExpiresAt)} (hora de Lima)</span>
      </div>

      {expired && (
        <div className={styles.alert} role="alert">
          El bloqueo del vehículo venció y otra persona puede tomarlo. Lo capturado se conserva: reintenta para tomar el vehículo de nuevo.
          <div>
            <Button variant="secondary" size="sm" onClick={onRetry}>Reintentar tomando el vehículo</Button>
          </div>
        </div>
      )}

      {newExpiry && !expired && <span className={styles.muted} role="status">Nuevo vencimiento: {formatLimaTime(newExpiry)}</span>}

      {presencial && canExtend && !expired && (
        limitReached ? (
          <div className={styles.compact}>
            <Button variant="secondary" size="sm" disabled>Ampliar tiempo</Button>
            <span className={styles.muted}>Tope de {HOLD_EXTEND_LIMIT_MINUTES} min alcanzado</span>
          </div>
        ) : asking ? (
          <div className={styles.form}>
            <label htmlFor="hold-extend-reason" className={styles.muted}>Motivo de la ampliación (mínimo 5 caracteres)</label>
            <textarea id="hold-extend-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
            <div className={styles.row}>
              <Button size="sm" onClick={() => void submit()} disabled={busy || reason.trim().length < 5}>
                {busy ? 'Ampliando…' : 'Confirmar ampliación'}
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setAsking(false)} disabled={busy}>Cancelar</Button>
            </div>
          </div>
        ) : (
          showExtend && <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>Ampliar tiempo</Button>
        )
      )}
    </section>
  );
}
