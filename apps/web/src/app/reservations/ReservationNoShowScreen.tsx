import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../design-system';
import { useReservationDetail } from './useReservationDetail';
import { useRolePermissions } from '../shared/useRolePermissions';
import { ResolutionShell } from './ResolutionShell';
import detail from './ReservationDetailScreen.module.css';
import styles from './ReservationResolution.module.css';
import { formatLimaDate, limaToday, toLimaDateOnly } from '../shared/lima-time';

/** CR-06: la observación del no-show es opcional, pero si se escribe el API exige mínimo 5 caracteres. */
const NOTE_MIN = 5;

/**
 * RES-08 - Protocolo de no-show y conversión (BR-RES-002/003, EX-RES-004).
 * "Se presentó" -> ALQ-02 (crea el alquiler desde la reserva, que pasa a CONVERTED).
 * "No se presentó" -> cancel NO_SHOW: solo Gerencia, se pierde el monto, confirmación explícita. El API solo lo
 * acepta cuando terminó el día pactado (hora de Lima): 422 RESERVATION_NO_SHOW_TOO_EARLY.
 * Si "Se presentó" llega pasada la fecha pactada, ALQ-02 pide el motivo de llegada tardía (B2).
 */
export function ReservationNoShowScreen() {
  const { state, reservation, context, savingRequirement, actionError, cancel, reload } = useReservationDetail();
  const navigate = useNavigate();
  const { can } = useRolePermissions();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);

  const trimmedNote = note.trim();
  const noteTooShort = trimmedNote.length > 0 && trimmedNote.length < NOTE_MIN;
  // El no-show solo procede después del día pactado; el mismo día el cliente aún puede presentarse.
  const noShowAllowed = reservation ? limaToday() > toLimaDateOnly(reservation.startAt) : false;
  const canNoShow = can('RESERVATION', 'CANCEL_NO_SHOW') && noShowAllowed;

  async function confirmNoShow() {
    if (noteTooShort) return;
    const result = await cancel('NO_SHOW', trimmedNote || undefined);
    if (result) setDone(true);
  }

  return (
    <ResolutionShell state={state} reservation={reservation} title="Protocolo de no-show" reload={reload}>
      {done ? (
        <>
          <p className={styles.successBox} role="status">
            No-show registrado: la reserva quedó cancelada y el monto de reserva se pierde.
          </p>
          <button type="button" className={detail.linkButton} onClick={() => navigate('/reservas')}>
            Volver a la bandeja
          </button>
        </>
      ) : reservation && reservation.status !== 'CONFIRMED' ? (
        <>
          <p className={styles.noteBox}>Solo una reserva confirmada puede pasar por el protocolo de no-show.</p>
          <button type="button" className={detail.linkButton} onClick={() => navigate(`/reservas/${reservation.id}`)}>
            Volver a la reserva
          </button>
        </>
      ) : reservation && reservation.startDatePassed === false ? (
        <>
          <p className={styles.noteBox}>
            Disponible desde el {formatLimaDate(reservation.startAt)}, fecha pactada de la reserva.
          </p>
          <button type="button" className={detail.linkButton} onClick={() => navigate(`/reservas/${reservation.id}`)}>
            Volver a la reserva
          </button>
        </>
      ) : (
        reservation && (
          <>
            <p className={styles.noteBox}>Ya llegó la fecha pactada. ¿El cliente se presentó?</p>
            {actionError && <p className={detail.errorText} role="alert">{actionError}</p>}
            {!confirming && (
              <div className={styles.actions}>
                <button
                  type="button"
                  className={detail.confirmButton}
                  onClick={() =>
                    navigate('/alquileres/nuevo', {
                      state: {
                        ...context,
                        reservationId: reservation.id,
                        customerId: reservation.customer.id,
                        customerName: reservation.customer.name,
                        vehicleId: reservation.vehicle.id,
                        vehicleLabel: reservation.vehicle.label,
                        startAt: reservation.startAt,
                        expectedEndAt: reservation.endAt,
                      },
                    })
                  }
                >
                  Se presentó
                </button>
                {canNoShow ? (
                  <button type="button" className={detail.dangerLink} onClick={() => setConfirming(true)}>
                    No se presentó
                  </button>
                ) : (
                  <button type="button" className={detail.dangerLink} disabled aria-describedby="noshow-role-note">
                    No se presentó
                  </button>
                )}
              </div>
            )}
            {!confirming && !can('RESERVATION', 'CANCEL_NO_SHOW') && (
              <p id="noshow-role-note" className={styles.disabledNote}>
                Solo Gerencia puede registrar el no-show.
              </p>
            )}
            {!confirming && can('RESERVATION', 'CANCEL_NO_SHOW') && !noShowAllowed && (
              <p id="noshow-role-note" className={styles.disabledNote} data-testid="noshow-too-early">
                El no-show se puede registrar desde el día siguiente a la fecha pactada ({formatLimaDate(reservation.startAt)}):
                hasta que termine ese día el cliente aún puede presentarse.
              </p>
            )}
            {confirming && (
              <div className={detail.cancelForm}>
                <p className={styles.warningBox} role="alert">
                  Esta acción cancela la reserva y el cliente pierde el monto de reserva (S/ {reservation.requiredPayment.amount}). No se puede deshacer.
                </p>
                <label className={styles.field}>
                  Observación (opcional; si la escribes, mínimo {NOTE_MIN} caracteres)
                  <textarea className={styles.textarea} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                {noteTooShort && (
                  <p className={detail.errorText} data-testid="noshow-note-hint">
                    La observación debe tener al menos {NOTE_MIN} caracteres, o déjala vacía.
                  </p>
                )}
                <div className={styles.actions}>
                  <Button
                    type="button"
                    variant="destructive"
                    className={detail.dangerButton}
                    disabled={savingRequirement === 'CANCEL' || noteTooShort}
                    loading={savingRequirement === 'CANCEL'}
                    onClick={() => void confirmNoShow()}
                  >
                    Confirmar no-show y perder el monto
                  </Button>
                  <button type="button" className={detail.linkButton} onClick={() => setConfirming(false)}>
                    Volver
                  </button>
                </div>
              </div>
            )}
          </>
        )
      )}
    </ResolutionShell>
  );
}
