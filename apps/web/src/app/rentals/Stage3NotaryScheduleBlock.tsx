import { Button } from '../../design-system';
import type { NotaryScheduleResponse } from './rentals-client-types';
import { describeScheduleWindows, minutesUntilNotaryCloses } from './notary-schedule';
import { useMinuteClock } from './useMinuteClock';
import styles from './RentalStageForms.module.css';

/** Bloque F4 (15-dic-2026): controles del horario de la notaría en el paso 3. */
export interface NotaryScheduleControls {
  /** Fecha/hora de atención en notaría (hora de Lima) en formato de <input type="datetime-local">. */
  attendanceLocal: string;
  onAttendanceChange: (value: string) => void;
  schedule: NotaryScheduleResponse | null;
  loading: boolean;
  /** El horario configurado indica que la notaría NO atiende en la fecha/hora elegida. */
  closed: boolean;
  /** Hilux, Colorado, Verna, Yaris: notaría obligatoria con garantía estándar, nunca doble garantía. */
  vehicleProhibited: boolean;
  /** La modalidad elegida es RENIEC (sin notaría), requisito de la doble garantía. */
  doubleDepositRequested: boolean;
  onUseNextSlot: () => void;
  onRequestDoubleDeposit: () => void;
  disabled?: boolean;
}

interface Props {
  controls: NotaryScheduleControls;
}

export function Stage3NotaryScheduleBlock({ controls }: Props) {
  const { schedule, closed, vehicleProhibited, doubleDepositRequested, disabled } = controls;
  const windows = schedule ? describeScheduleWindows(schedule.windows) : [];
  const evaluation = schedule?.evaluation;
  const nextSlot = evaluation?.nextAvailableSlotLabel;
  const now = useMinuteClock();
  const minutesLeft = schedule ? minutesUntilNotaryCloses(schedule.windows, now) : null;

  return (
    <fieldset className={styles.fieldset} data-testid="notary-schedule-block">
      <legend>Horario de la notaría</legend>
      {minutesLeft !== null && (
        <p className={styles.alertRed} role="alert" data-testid="notary-closing-soon-alert">
          ¡ATENCIÓN! La notaría cierra en {minutesLeft} {minutesLeft === 1 ? 'minuto' : 'minutos'}. Prioriza el trámite notarial ahora;
          si no llega a tiempo, el alquiler sin notaría exige doble garantía.
        </p>
      )}
      {schedule ? (
        <p className={styles.fieldHint} data-testid="notary-schedule-summary">
          {schedule.notaryName}: {windows.join(' · ')}. Domingos y feriados no atiende.
        </p>
      ) : (
        <p className={styles.fieldHint}>Cargando el horario de la notaría…</p>
      )}
      <label className={styles.fieldLabel}>
        Fecha y hora de atención en notaría (hora de Lima)
        <input
          type="datetime-local"
          className={styles.input}
          value={controls.attendanceLocal}
          onChange={(e) => controls.onAttendanceChange(e.target.value)}
          disabled={disabled}
          data-testid="notary-attendance-input"
        />
      </label>
      {schedule && !closed && (
        <p className={styles.fieldHint} role="status" data-testid="notary-open-message">
          La notaría atiende en ese horario: garantía estándar de Flota.
        </p>
      )}
      {schedule && closed && (
        <div role="status" data-testid="notary-closed-message">
          <p className={styles.blockedNotice}>
            La notaría no atiende en ese horario
            {evaluation?.closedReason ? ` (${evaluation.closedReason})` : ''}.
            {nextSlot ? ` Próxima ventana disponible: ${nextSlot}.` : ''}
          </p>
          {vehicleProhibited ? (
            <p className={styles.fieldHint}>
              Este vehículo exige notaría obligatoria con garantía estándar: no admite doble garantía. Reprograma la atención.
            </p>
          ) : (
            <p className={styles.alertRed} role="alert" data-testid="notary-double-guarantee-alert">
              Con la notaría cerrada se solicita DOBLE GARANTÍA (2 × la garantía estándar). Puedes reprogramar la atención o solicitar el alquiler
              sin notaría: requiere verificación RENIEC, documento de responsabilidad firmado y la autorización de Gerencia.
            </p>
          )}
          <div className={styles.modalActions}>
            {nextSlot && (
              <Button type="button" variant="secondary" size="sm" onClick={controls.onUseNextSlot} disabled={disabled}>
                Reprogramar a la próxima ventana
              </Button>
            )}
            {!vehicleProhibited && !doubleDepositRequested && (
              <Button type="button" variant="secondary" size="sm" onClick={controls.onRequestDoubleDeposit} disabled={disabled}>
                Solicitar doble garantía (sin notaría)
              </Button>
            )}
          </div>
          {!vehicleProhibited && doubleDepositRequested && (
            <p className={styles.fieldHint} data-testid="notary-double-deposit-requested">
              Se evaluará como alquiler sin notaría: completa la verificación RENIEC y evalúa. Si el cliente califica para la tercera vía no se duplica la
              garantía; de lo contrario se exige doble garantía con la autorización de Gerencia.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
