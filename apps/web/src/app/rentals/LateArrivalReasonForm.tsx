import { useState } from 'react';
import { Button } from '../../design-system';
import styles from './RentalStageForms.module.css';

export const LATE_ARRIVAL_REASON_MIN = 5;

interface LateArrivalReasonFormProps {
  busy: boolean;
  onSubmit: (reason: string) => void;
}

/**
 * B2 - el cliente se presentó pasada la fecha pactada: el API (422 RESERVATION_START_DATE_PASSED) exige un motivo
 * de llegada tardía (mín. 5 caracteres) para convertir la reserva en alquiler con las fechas reales.
 */
export function LateArrivalReasonForm({ busy, onSubmit }: LateArrivalReasonFormProps) {
  const [reason, setReason] = useState('');
  const trimmed = reason.trim();
  const tooShort = trimmed.length < LATE_ARRIVAL_REASON_MIN;

  return (
    <div data-testid="late-arrival-form">
      <label className={styles.fieldLabel} htmlFor="late-arrival-reason">
        Motivo de la llegada tardía
      </label>
      <textarea
        id="late-arrival-reason"
        className={styles.textarea}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Ej.: vuelo retrasado 24 horas"
        rows={3}
      />
      <p className={styles.fieldHint}>
        Mínimo {LATE_ARRIVAL_REASON_MIN} caracteres. El alquiler empezará con las fechas reales (desde ahora) y se
        revalidará la disponibilidad del vehículo.
      </p>
      <Button
        type="button"
        variant="accent"
        disabled={busy || tooShort}
        loading={busy}
        onClick={() => onSubmit(trimmed)}
      >
        Crear expediente con motivo
      </Button>
    </div>
  );
}
