import { useState, useEffect } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { Button, NumericInput } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import type { useRolePermissions } from '../shared/useRolePermissions';
import {
  getReservationAirportService,
  type AirportServiceResponse,
  type ReservationSummary,
} from './reservations-client';
import type { ReservationsWorkContext } from './useWorkContextForReservations';
import styles from './ReservationDetailScreen.module.css';

const CANCEL_NOTE_MIN = 5;

interface ReservationConfirmedActionsProps {
  reservation: ReservationSummary;
  context: ReservationsWorkContext | null;
  savingRequirement: string | null;
  beforeAgreedDate: boolean;
  can: ReturnType<typeof useRolePermissions>['can'];
  navigate: NavigateFunction;
  cancel: (reason: 'CUSTOMER_REQUESTED_CHANGE' | 'NO_SHOW', note?: string) => Promise<ReservationSummary | null>;
  registerReminder: (
    channel: 'WHATSAPP' | 'EMAIL',
    reminderType: 'HOURS_3_BEFORE',
    status: 'SENT' | 'FAILED',
    failureReason?: string,
  ) => Promise<ReservationSummary | null>;
  requestAirportService: (
    scheduledAt: string,
    location: string,
    additionalAmount: string,
    notes?: string,
  ) => Promise<unknown>;
  formatLimaDate: (iso: string) => string;
  formatLimaDayMonth: (iso: string) => string;
}

export function ReservationConfirmedActions({
  reservation,
  context,
  savingRequirement,
  beforeAgreedDate,
  can,
  navigate,
  cancel,
  registerReminder,
  requestAirportService,
  formatLimaDate,
  formatLimaDayMonth,
}: ReservationConfirmedActionsProps) {
  const [cancelNote, setCancelNote] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);

  const [airportService, setAirportService] = useState<AirportServiceResponse | null>(null);
  const [showAirportForm, setShowAirportForm] = useState(false);
  const [airportScheduledAt, setAirportScheduledAt] = useState('');
  const [airportLocation, setAirportLocation] = useState('Aeropuerto Coronel FAP Alfredo Mendívil Duarte (AYP)');
  const [airportAmount, setAirportAmount] = useState('50.00');
  const [airportNotes, setAirportNotes] = useState('');

  const [reminderStatus, setReminderStatus] = useState<'SENT' | 'FAILED' | null>(null);
  const [reminderFailureReason, setReminderFailureReason] = useState('');
  const [showReminderFailInput, setShowReminderFailInput] = useState(false);

  const reservationId = reservation.id;
  const companyId = context?.companyId;
  const branchId = context?.branchId;

  useEffect(() => {
    let cancelled = false;
    async function fetchAirport() {
      if (!reservationId || !companyId || !branchId) return;
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) return;
        const idToken = await user.getIdToken();
        const res = await getReservationAirportService(idToken, reservationId, companyId, branchId);
        if (!cancelled) setAirportService(res);
      } catch {
        // ignore
      }
    }
    void fetchAirport();
    return () => {
      cancelled = true;
    };
  }, [reservationId, companyId, branchId]);

  return (
    <>
      <p className={styles.confirmedMessage}>
        Vehículo seleccionado para esta reserva. La disponibilidad se revalidará antes de confirmar el
        alquiler o la entrega.
      </p>

      {can('RENTAL', 'CREATE') && (
        <Button
          type="button"
          variant="primary"
          className={styles.confirmButton}
          disabled={beforeAgreedDate}
          aria-describedby={beforeAgreedDate ? 'agreed-date-hint' : undefined}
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
          Continuar con alquiler
        </Button>
      )}
      {beforeAgreedDate && (
        <p id="agreed-date-hint" className={styles.helperText} role="status">
          Disponible el día pactado: {formatLimaDayMonth(reservation.startAt)}. La reserva solo pasa a alquiler
          en la fecha pactada (hora de Lima).
        </p>
      )}

      {reservation.startDatePassed && (
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => navigate(`/reservas/${reservation.id}/no-show`, { state: context })}
        >
          Protocolo de no-show
        </button>
      )}
      {can('RESERVATION', 'FLAG_SALE') && (
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => navigate(`/reservas/${reservation.id}/venta`, { state: context })}
        >
          Registrar venta del vehículo
        </button>
      )}

      <div className={styles.actionCard} data-testid="reservation-reminder-card">
        <p className={styles.actionTitle}>Recordatorio (3 horas antes)</p>
        <p className={styles.helperText}>
          Plantilla de WhatsApp: «Hola {reservation.customer.name}, le recordamos que su reserva del vehículo {reservation.vehicle.label} inicia el {formatLimaDate(reservation.startAt)}. Lo esperamos en VeloxRent.»
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.5rem', flexWrap: 'wrap' }}>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(
              `Hola ${reservation.customer.name}, le recordamos que su reserva del vehículo ${reservation.vehicle.label} inicia el ${formatLimaDate(reservation.startAt)}. Lo esperamos en VeloxRent.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.confirmButton}
            style={{ textDecoration: 'none', display: 'inline-block' }}
            data-testid="whatsapp-reminder-link"
          >
            Abrir WhatsApp
          </a>
          {can('RESERVATION', 'REGISTER_REMINDER') && (
            <>
              <button
                type="button"
                className={styles.linkButton}
                disabled={savingRequirement === 'REGISTER_REMINDER'}
                onClick={async () => {
                  const res = await registerReminder('WHATSAPP', 'HOURS_3_BEFORE', 'SENT');
                  if (res) setReminderStatus('SENT');
                }}
                data-testid="reminder-sent-btn"
              >
                {savingRequirement === 'REGISTER_REMINDER' ? 'Registrando…' : 'Registrar como enviado'}
              </button>
              {!showReminderFailInput ? (
                <button
                  type="button"
                  className={styles.dangerLink}
                  onClick={() => setShowReminderFailInput(true)}
                  data-testid="reminder-fail-toggle"
                >
                  Registrar fallo en envío
                </button>
              ) : (
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Motivo del fallo"
                    value={reminderFailureReason}
                    onChange={(e) => setReminderFailureReason(e.target.value)}
                    data-testid="reminder-failure-reason-input"
                  />
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    className={styles.dangerButton}
                    disabled={savingRequirement === 'REGISTER_REMINDER' || !reminderFailureReason.trim()}
                    onClick={async () => {
                      const res = await registerReminder('WHATSAPP', 'HOURS_3_BEFORE', 'FAILED', reminderFailureReason.trim());
                      if (res) {
                        setReminderStatus('FAILED');
                        setShowReminderFailInput(false);
                      }
                    }}
                    data-testid="reminder-fail-submit-btn"
                  >
                    Confirmar fallo
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        {reminderStatus && (
          <p className={styles.helperText} style={{ marginTop: '0.5rem' }} data-testid="reminder-status-badge">
            Estado del recordatorio: <strong>{reminderStatus === 'SENT' ? 'Enviado con éxito' : 'Fallido'}</strong>
          </p>
        )}
      </div>

      <div className={styles.actionCard} data-testid="airport-service-card">
        <p className={styles.actionTitle}>Servicio de aeropuerto (BR-RES-008)</p>
        {airportService ? (
          <div data-testid="airport-service-info">
            <p className={styles.helperText}>Lugar: {airportService.location}</p>
            <p className={styles.helperText}>Fecha/Hora: {formatLimaDate(airportService.scheduledAt)}</p>
            <p className={styles.helperText}>Monto adicional: S/ {parseFloat(airportService.additionalAmount).toFixed(2)}</p>
            {airportService.notes && <p className={styles.helperText}>Notas: {airportService.notes}</p>}
          </div>
        ) : showAirportForm ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!airportScheduledAt) return;
              const res = await requestAirportService(
                airportScheduledAt,
                airportLocation,
                airportAmount,
                airportNotes || undefined,
              );
              if (res) {
                setShowAirportForm(false);
                setAirportService({
                  id: 'airport-created',
                  scheduledAt: airportScheduledAt,
                  location: airportLocation,
                  additionalAmount: airportAmount,
                  currency: 'PEN',
                  notes: airportNotes,
                  requestedBy: 'current-user',
                  createdAt: new Date().toISOString(),
                });
              }
            }}
            data-testid="airport-service-form"
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
              <label>
                Fecha y hora pactada
                <input
                  type="datetime-local"
                  required
                  value={airportScheduledAt}
                  onChange={(e) => setAirportScheduledAt(e.target.value)}
                  data-testid="airport-scheduled-at-input"
                />
              </label>
              <label>
                Lugar / Aeropuerto
                <input
                  type="text"
                  required
                  value={airportLocation}
                  onChange={(e) => setAirportLocation(e.target.value)}
                  data-testid="airport-location-input"
                />
              </label>
              <label>
                Monto adicional (PEN)
                <NumericInput
                  decimal
                  maxDecimals={2}
                  min="0"
                  required
                  value={airportAmount}
                  onValueChange={setAirportAmount}
                  data-testid="airport-amount-input"
                />
              </label>
              <label>
                Notas (opcional)
                <textarea
                  value={airportNotes}
                  onChange={(e) => setAirportNotes(e.target.value)}
                  data-testid="airport-notes-input"
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Button
                type="submit"
                variant="primary"
                className={styles.confirmButton}
                disabled={savingRequirement === 'REQUEST_AIRPORT_SERVICE'}
                data-testid="airport-submit-btn"
              >
                {savingRequirement === 'REQUEST_AIRPORT_SERVICE' ? 'Guardando…' : 'Solicitar servicio'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className={styles.linkButton}
                onClick={() => setShowAirportForm(false)}
              >
                Cancelar
              </Button>
            </div>
          </form>
        ) : (
          <>
            <p className={styles.helperText}>
              Traslado o entrega en aeropuerto para esta reserva.
            </p>
            {can('RESERVATION', 'REQUEST_AIRPORT_SERVICE') && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={styles.linkButton}
                onClick={() => setShowAirportForm(true)}
                data-testid="request-airport-btn"
              >
                Solicitar servicio de aeropuerto
              </Button>
            )}
          </>
        )}
      </div>

      {!showCancelForm && can('RESERVATION', 'CANCEL_CUSTOMER_REQUESTED_CHANGE') ? (
        <button type="button" className={styles.dangerLink} onClick={() => setShowCancelForm(true)}>
          Cancelar por cambio solicitado
        </button>
      ) : showCancelForm ? (
        <div className={styles.cancelForm}>
          <p className={styles.cancelWarning}>
            Esto se procesará como cancelación — se pierde el monto de reserva (BR-RES-003).
          </p>
          <textarea
            className={styles.cancelNote}
            placeholder="Motivo del cambio solicitado (obligatorio)"
            aria-label="Motivo del cambio solicitado"
            value={cancelNote}
            onChange={(event) => setCancelNote(event.target.value)}
          />
          {cancelNote.trim().length < CANCEL_NOTE_MIN && (
            <p className={styles.helperText} data-testid="cancel-note-required">
              Indica el motivo (mínimo {CANCEL_NOTE_MIN} caracteres) para cancelar.
            </p>
          )}
          <div className={styles.cancelActions}>
            <Button
              type="button"
              variant="danger"
              className={styles.dangerButton}
              disabled={savingRequirement === 'CANCEL' || cancelNote.trim().length < CANCEL_NOTE_MIN}
              onClick={() => void cancel('CUSTOMER_REQUESTED_CHANGE', cancelNote.trim())}
            >
              {savingRequirement === 'CANCEL' ? 'Cancelando…' : 'Confirmar cancelación'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className={styles.linkButton}
              onClick={() => setShowCancelForm(false)}
            >
              Volver
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
