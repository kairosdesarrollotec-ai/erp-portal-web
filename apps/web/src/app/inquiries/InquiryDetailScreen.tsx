import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInquiryDetail } from './useInquiryDetail';
import { selectLatestQuotation } from './inquiries-client';
import { INQUIRY_STATUS_LABELS, inquiryChannelLabel, requiredDocumentLabel, interactionOutcomeLabel, displayInteractionNote } from './inquiry-status';
import { rentalWizardPathForStatus } from '../rentals/rental-status';
import { AppHeader } from '../shared/AppHeader';
import { useRolePermissions } from '../shared/useRolePermissions';
import { LoadingState, Button } from '../../design-system';
import { CloseWithoutConversionModal } from './CloseWithoutConversionModal';
import { CompleteQuickInquiryModal } from './CompleteQuickInquiryModal';
import { EditInquiryModal } from './EditInquiryModal';
import { isInquiryEditable } from './inquiries-edit-client';
import type { InquiryNavState } from './inquiries-nav-state';
import styles from './InquiryDetailScreen.module.css';
import { defaultReservationStartAt, formatLimaDate, formatLimaDateTime, limaDateTimeToInstant } from '../shared/lima-time';
import { EntityTimeline } from '../shared/actors/EntityTimeline';

/**
 * CON-04 - Detalle, cierre o conversión. Fuente: PANTALLAS-V3-B-CONSULTA.md.
 * Aqui se usa para reabrir una consulta desde la bandeja, ver su
 * cotización, o cerrarla sin conversión (motivo obligatorio, BR-CON-003).
 * Timeline: interactions + quotations combinadas y ordenadas por fecha;
 * desktop lateral, tablet/móvil en acordeón "Ver historial".
 *
 * Hallazgo de revision PR#11 (Critico #4, "conversión/reserva
 * incompleta"): antes "Reservar este vehículo" llamaba al comando
 * `convert-to-reservation` sin capturar `channelMode`/`startAt`, que el
 * backend exige para crear la Reservation real en la misma transaccion
 * (ver inquiries-client.ts). Reactivado: este formulario captura esos 2
 * datos (los unicos que faltaban) y crea la reserva real, navegando a
 * RES-04/05 (`/reservas/:id`), consistente con el flujo documentado en
 * PANTALLAS-V3-B-RESERVA.md. Exige ademas `inquiry.customerId` (una
 * consulta de prospecto sin cliente formal no puede convertirse -
 * `CUSTOMER_REQUIRED_FOR_CONVERSION`, ver decision-log.md NOTA-PR7).
 *
 * "Convertir a Alquiler" (oct 2026, a pedido de Russbel): junto a "Reservar este
 * vehiculo" se ofrecen SIEMPRE ambas salidas; todo alquiler pasa por Consulta
 * (ya no existe "Nuevo alquiler" en ALQ-01). Llama a
 * `convert-to-rental` y navega al expediente del alquiler creado.
 *
 * Correccion (oct 2026, a pedido de Russbel):
 * - El vehiculo cotizado se mostraba como UUID crudo - se resuelve ahora
 *   via Flota (ver useInquiryDetail.ts, mismo patron que customerName).
 * - La fecha de inicio se pedia vacia, aunque CON-02 ya captura una
 *   fecha de viaje aproximada (`inquiry.travelStartDate`) - PANTALLAS-V3-B-
 *   RESERVA.md (RES-04, punto 15) es tajante: "Cliente, vehiculo, fechas,
 *   destino - vienen de CON-02/CON-03, nunca se vuelven a pedir". Se
 *   prellena con esa fecha; el usuario solo confirma/ajusta la hora
 *   exacta de inicio (dato que CON-02 nunca captura - "periodo" es
 *   duracion estimada, no una hora de recojo).
 * - La modalidad (presencial/remota) NO es una pregunta libre segun el
 *   diseno: BR-RES-005/DAT-RES-001 la calculan a partir de la ubicacion
 *   del cliente (Ayacucho + puede acercarse -> presencial; si no,
 *   remota). Ese dato de ubicacion no se captura todavia en Consulta, asi
 *   que esto cae exactamente en la excepcion que el propio contrato de
 *   RES-04 prevé ("revelado progresivo": la modalidad "solo se convierte
 *   en pregunta editable si el sistema no puede determinarla
 *   automaticamente") - se reformula con esa pregunta exacta en vez de un
 *   selector generico Presencial/Virtual.
 */
const PLAN_LABELS: Record<string, string> = {
  NORMAL: 'Normal',
  PLUS: 'Plus',
  LIBRE: 'Libre',
};

export function InquiryDetailScreen() {
  const {
    navState,
    context,
    state,
    inquiry,
    customerName,
    vehicleLabel,
    vehicleLookupFailed,
    vehicleNames,
    vehiclePhotoUrl,
    vehicleWarnings,
    saving,
    actionError,
    closeWithoutConversion,
    convertToReservation,
    convertToRental,
    reload,
  } = useInquiryDetail();
  const navigate = useNavigate();
  const { can } = useRolePermissions();
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [closeReason, setCloseReason] = useState('');
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showReserveForm, setShowReserveForm] = useState(false);
  /** null = sin responder todavia (caso excepcional, ver nota arriba). */
  const [canComeToOffice, setCanComeToOffice] = useState<boolean | null>(null);
  const [startAt, setStartAt] = useState('');

  // Prellena con la fecha de viaje ya capturada en CON-02 si sigue en el futuro;
  // si 09:00 ya pasó (o no hay fecha), propone la próxima hora válida en America/Lima (W5).
  function openReserveForm() {
    if (!startAt) {
      setStartAt(defaultReservationStartAt(inquiry?.travelStartDate));
    }
    setShowReserveForm(true);
  }

  async function handleReserve() {
    if (!startAt || canComeToOffice === null) return;
    const channelMode = canComeToOffice ? 'PRESENCIAL' : 'VIRTUAL';
    const reservationId = await convertToReservation(
      channelMode,
      limaDateTimeToInstant(startAt) ?? startAt,
      canComeToOffice,
    );
    if (reservationId) navigate(`/reservas/${reservationId}`, { state: context ?? undefined });
  }

  async function handleConvertToRental() {
    const rental = await convertToRental();
    if (rental) {
      navigate(rentalWizardPathForStatus(rental.id, (rental.status ?? 'DRAFT') as Parameters<typeof rentalWizardPathForStatus>[1]), {
        state: context ?? undefined,
      });
    }
  }

  if (state === 'LOADING') {
    return (
      <main className={styles.wrapper}>
        <LoadingState message="Cargando consulta…" />
      </main>
    );
  }

  if (state === 'RECOVERABLE_ERROR' || !inquiry) {
    return (
      <main className={styles.wrapper}>
        <p className={styles.statusText}>No pudimos cargar esta consulta. Vuelve a la bandeja e intenta de nuevo.</p>
        <button type="button" className={styles.linkButton} onClick={() => navigate('/consultas')}>
          Volver a la bandeja
        </button>
      </main>
    );
  }

  const latestQuotation = selectLatestQuotation(inquiry);
  const isTerminal = inquiry.status === 'CERRADA_SIN_CONVERSION' || inquiry.status === 'CONVERTIDA' || inquiry.status === 'CANCELADA';
  const canReserve = Boolean(latestQuotation) && !isTerminal;

  const latestQuotationSummary = (() => {
    if (!latestQuotation) return null;
    const parts: string[] = [];
    if (latestQuotation.amount) {
      const sym = latestQuotation.currency === 'PEN' ? 'S/' : (latestQuotation.currency ?? 'S/');
      parts.push(`${sym} ${Number(latestQuotation.amount).toFixed(2)}`);
    }
    if (latestQuotation.plan) {
      parts.push(`(${PLAN_LABELS[latestQuotation.plan] ?? latestQuotation.plan})`);
    }
    if (latestQuotation.estimatedDays) {
      parts.push(`por ${latestQuotation.estimatedDays} día${latestQuotation.estimatedDays > 1 ? 's' : ''}`);
    }
    return parts.join(' ');
  })();

  /**
   * 2026-12-14: armar `vehiclesNavState` siempre desde los datos actuales de `inquiry`
   * mezclados sobre el contexto de trabajo (`companyId`, `companyName`, `branchId`, `branchName`),
   * conservando `customerName` si existe. Así nunca viaja un `navState` parcial (como cuando
   * se abre el detalle desde la bandeja solo con `context`) ni desactualizado tras editar la consulta.
   */
  const workContextForVehicles =
    context ??
    (navState?.companyId && navState?.branchId
      ? {
          companyId: navState.companyId,
          companyName: navState.companyName ?? '',
          branchId: navState.branchId,
          branchName: navState.branchName ?? '',
        }
      : null);

  const vehiclesNavState: InquiryNavState | undefined = workContextForVehicles
    ? {
        ...workContextForVehicles,
        customerName: customerName ?? navState?.customerName ?? inquiry.contactName ?? '',
        destination: inquiry.destination ?? '',
        travelDate: (inquiry.travelStartDate ?? '').slice(0, 10),
        travelers: inquiry.partySize ?? 1,
        travelDays: inquiry.estimatedDays ?? 1,
        displayMode: navState?.displayMode ?? 'PRESENCIAL',
        channel: (inquiry.channel as InquiryNavState['channel']) ?? navState?.channel ?? 'PRESENCIAL',
        touristUse: inquiry.touristUse,
        version: inquiry.version,
        isDirtRoad: inquiry.isDirtRoad ?? false,
        requestedTransmission: inquiry.requestedTransmission ?? null,
        plan:
          latestQuotation?.plan === 'PLUS' || latestQuotation?.plan === 'LIBRE' || latestQuotation?.plan === 'NORMAL'
            ? latestQuotation.plan
            : (navState?.plan ?? 'NORMAL'),
      }
    : undefined;

  const timelineEvents = [
    ...(inquiry.interactions ?? []).map((item) => ({
      id: item.id,
      label: interactionOutcomeLabel(item.outcome),
      // O-70: las consultas cotizadas antes de la correccion guardaron una nota
      // tecnica con el UUID del vehiculo (sin tildes). La cotizacion ya se
      // muestra legible mas abajo, asi que esa nota heredada no se enseña.
      detail: item.note && !/^Cotizacion \d.*vehiculo [0-9a-f-]{36}/i.test(item.note) ? displayInteractionNote(item.note) : undefined,
      at: item.occurredAt,
    })),
    ...(inquiry.quotations ?? []).map((item) => {
      const parts = ['Cotización'];
      if (item.amount) {
        const sym = item.currency === 'PEN' ? 'S/' : item.currency;
        parts.push(`${sym} ${Number(item.amount).toFixed(2)}`);
      }
      if (item.plan) {
        parts.push(`(${PLAN_LABELS[item.plan] ?? item.plan})`);
      }
      if (item.estimatedDays) {
        parts.push(`por ${item.estimatedDays} día${item.estimatedDays > 1 ? 's' : ''}`);
      }
      let label = parts.join(' ');
      const vehicleInfo = vehicleNames[item.vehicleId] || vehicleLabel;
      if (vehicleInfo) {
        label += `, vehículo ${vehicleInfo}`;
      }
      return {
        id: item.id,
        label,
        detail: item.destination,
        at: item.createdAt,
      };
    }),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());

  return (
    <main className={styles.wrapper}>
      <AppHeader
        actions={
          <button type="button" className={styles.linkButton} onClick={() => navigate('/consultas')}>
            Volver a la bandeja
          </button>
        }
      />

      <div className={styles.content}>
        {state === 'SYNC_CONFLICT' && (
          <div className={styles.conflictBanner}>
            Esta consulta cambió por otra operación mientras la veías.{' '}
            <button type="button" className={styles.linkButton} onClick={() => void reload()}>
              Recargar
            </button>
          </div>
        )}

        <div className={styles.summaryPanel}>
          <p className={styles.customerLabel}>
            {customerName ?? navState?.customerName ?? (inquiry.customerId ? 'Cargando cliente…' : (inquiry.contactName ? inquiry.contactName : 'Sin cliente registrado'))}
          </p>
          <dl className={styles.summaryList}>
            <div>
              <dt>Vehículo cotizado</dt>
              <dd className={styles.vehicleSummary}>
                {latestQuotation && vehiclePhotoUrl && (
                  <img className={styles.vehicleThumb} src={vehiclePhotoUrl} alt={vehicleLabel ?? 'Vehículo cotizado'} />
                )}
                {latestQuotation ? (
                  (() => {
                    const snapshotLabel =
                      vehicleLabel ??
                      (latestQuotation as { vehicleLabel?: string | null; vehicleName?: string | null }).vehicleLabel ??
                      (latestQuotation as { vehicleLabel?: string | null; vehicleName?: string | null }).vehicleName ??
                      null;
                    if (snapshotLabel) return <span>{snapshotLabel}</span>;
                    if (vehicleLookupFailed) return <span>No pudimos cargar el vehículo. Recarga la consulta.</span>;
                    return (
                      <span
                        className={styles.vehicleSkeleton}
                        role="status"
                        aria-busy="true"
                        aria-label="Cargando vehículo cotizado"
                        data-testid="quoted-vehicle-skeleton"
                      />
                    );
                  })()
                ) : (
                  <span>Sin cotizar todavía</span>
                )}
                {latestQuotation && !isTerminal && inquiry.status !== 'CONVERTIDA' && (
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() => navigate(`/consultas/${inquiry.id}/vehiculos`, { state: vehiclesNavState })}
                  >
                    Cambiar vehículo
                  </button>
                )}
              </dd>
            </div>
            <div>
              <dt>Fecha de registro</dt>
              <dd>{formatLimaDate(inquiry.createdAt)}</dd>
            </div>
            <div>
              <dt>Canal</dt>
              <dd>{inquiryChannelLabel(inquiry.channel)}</dd>
            </div>
            {inquiry.requiredDocuments && inquiry.requiredDocuments.length > 0 && (
              <div>
                <dt>Documentos requeridos</dt>
                <dd>
                  <ul data-testid="required-documents">
                    {inquiry.requiredDocuments.map((doc) => {
                      const code = typeof doc === 'string' ? doc : doc.code;
                      const rawLabel = typeof doc === 'string' ? requiredDocumentLabel(doc) : doc.label || requiredDocumentLabel(doc.code);
                      const meta = typeof doc === 'string' ? null : (doc as { requerido?: boolean; tipo?: string; kind?: string });
                      const isOptional = meta?.requerido === false || code === 'CARNE_EXTRANJERIA';
                      const isData = meta?.tipo === 'dato' || meta?.kind === 'DATA' || code === 'FECHA_INGRESO';
                      const suffix = isOptional ? ' (opcional)' : isData ? ' (dato de la ficha)' : '';
                      return <li key={code}>{`${rawLabel}${suffix}`}</li>;
                    })}
                  </ul>
                </dd>
              </div>
            )}
          </dl>

          <details className={styles.mobileTimeline}>
            <summary>Ver historial</summary>
            <Timeline events={timelineEvents} />
          </details>

          <div className={styles.desktopTimeline}>
            <h2 className={styles.timelineTitle}>Historial</h2>
            <Timeline events={timelineEvents} />
          </div>
        </div>

        <div className={styles.mainPanel}>
          <span className={styles.badge}>{INQUIRY_STATUS_LABELS[inquiry.status]}</span>

          {vehicleWarnings.map((warning) => (
            <p key={warning} className={styles.helperText} role="status">
              {warning}
            </p>
          ))}

          {actionError && <p className={styles.errorText} role="alert">{actionError}</p>}

          {canReserve && !inquiry.customerId && (
            <p className={styles.helperText}>
              Esta consulta no tiene un cliente formal asociado (fue registrada como prospecto), así que no se
              puede convertir en reserva. Vincula un cliente para continuar.
            </p>
          )}

          {/* V-22: sin permiso CONVERT_TO_RESERVATION en la matriz (p. ej. Gerencia) no se ofrece «Reservar este vehículo». */}
          {canReserve && inquiry.customerId && !showReserveForm && (
            <div className={styles.closeActions}>
              {can('INQUIRY', 'CONVERT_TO_RESERVATION') && (
                <Button
                  type="button"
                  variant="primary"
                  className={styles.primaryButton}
                  onClick={openReserveForm}
                  disabled={saving}
                >
                  Reservar este vehículo
                </Button>
              )}
              {can('INQUIRY', 'CONVERT_TO_RENTAL') && (
                <Button
                  type="button"
                  variant="primary"
                  className={styles.primaryButton}
                  onClick={() => void handleConvertToRental()}
                  disabled={saving}
                  loading={saving}
                >
                  Convertir a Alquiler
                </Button>
              )}
            </div>
          )}

          {canReserve && inquiry.customerId && showReserveForm && (
            <div className={styles.reserveForm}>
              <p className={styles.reserveFormTitle}>Confirmar datos de la reserva</p>

              {latestQuotationSummary && (
                <p className={styles.fieldHint} data-testid="reserve-quotation-summary">
                  Cotización vigente: <strong>{latestQuotationSummary}</strong>
                  {vehicleLabel ? ` — ${vehicleLabel}` : ''}
                </p>
              )}

              <div className={styles.fieldGroup}>
                <label htmlFor="reserve-start-at" className={styles.fieldLabel}>
                  Fecha y hora de inicio
                </label>
                <p className={styles.fieldHint}>
                  Tomada de la fecha de viaje ya registrada en la consulta — solo ajusta la hora si hace falta.
                </p>
                <input
                  id="reserve-start-at"
                  type="datetime-local"
                  className={styles.fieldInput}
                  value={startAt}
                  onChange={(event) => setStartAt(event.target.value)}
                />
              </div>

              <div className={styles.fieldGroup}>
                <p className={styles.fieldLabel}>¿El cliente puede acercarse a oficina?</p>
                <p className={styles.fieldHint}>
                  Esta modalidad es distinta a la registrada en Consulta (esa es sobre cómo se mostró el
                  vehículo). Aquí se trata de la ubicación del cliente para firmar y recibir el vehículo —
                  un dato que todavía no capturamos antes de este paso.
                </p>
                <div className={styles.modalityButtons}>
                  <button
                    type="button"
                    className={canComeToOffice === true ? styles.modalityButtonActive : styles.modalityButton}
                    onClick={() => setCanComeToOffice(true)}
                  >
                    Sí — presencial
                  </button>
                  <button
                    type="button"
                    className={canComeToOffice === false ? styles.modalityButtonActive : styles.modalityButton}
                    onClick={() => setCanComeToOffice(false)}
                  >
                    No — remota
                  </button>
                </div>
              </div>

              <div className={styles.closeActions}>
                <Button
                  type="button"
                  variant="primary"
                  className={styles.primaryButton}
                  disabled={!startAt || canComeToOffice === null || saving}
                  loading={saving}
                  onClick={() => void handleReserve()}
                >
                  Confirmar reserva
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className={styles.linkButton}
                  onClick={() => setShowReserveForm(false)}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          )}

          {inquiry.status === 'SOLO_PRECIO' && (
            <div style={{ background: 'var(--color-surface-container, #f3f4f6)', padding: '1.25rem', borderRadius: 8, marginBottom: '1.5rem' }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 0.5rem' }}>Consulta rápida («Solo precio»)</h3>
              <p style={{ fontSize: 13, margin: '0 0 0.5rem' }}>
                Teléfono: <strong>{inquiry.contactPhone ?? '—'}</strong>
                {inquiry.contactName ? ` | Prospecto: ${inquiry.contactName}` : ''}
              </p>
              <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: '0 0 1rem' }}>
                Consulta: {inquiry.inquiryDetails ?? '—'}
              </p>
              {can('INQUIRY', 'REGISTER') && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setShowCompleteModal(true)}
                >
                  Completar datos de consulta
                </Button>
              )}
            </div>
          )}

          {inquiry.status !== 'SOLO_PRECIO' && !latestQuotation && !isTerminal && (
            <>
              <Button
                type="button"
                variant="primary"
                className={styles.primaryButton}
                onClick={() => navigate(`/consultas/${inquiry.id}/vehiculos`, { state: vehiclesNavState })}
              >
                Cotizar vehículo
              </Button>
              <p className={styles.helperText}>
                Esta consulta todavía no tiene una cotización. Continúa para elegir el vehículo y generar el precio.
              </p>
            </>
          )}

          {isInquiryEditable(inquiry.status) && can('INQUIRY', 'REGISTER') && (
            <Button type="button" variant="outline" onClick={() => setShowEditModal(true)}>
              Editar consulta
            </Button>
          )}

          {!isTerminal && !showCloseForm && can('INQUIRY', 'CLOSE') && (
            <button type="button" className={styles.dangerLink} onClick={() => setShowCloseForm(true)}>
              Cerrar sin conversión
            </button>
          )}

          {showCompleteModal && (
            <CompleteQuickInquiryModal
              inquiryId={inquiry.id}
              version={inquiry.version}
              companyId={inquiry.companyId}
              branchId={inquiry.branchId ?? ''}
              initialPhone={inquiry.contactPhone}
              initialName={inquiry.contactName}
              onClose={() => setShowCompleteModal(false)}
              onSuccess={() => {
                setShowCompleteModal(false);
                void reload();
              }}
            />
          )}

          {showEditModal && (
            <EditInquiryModal
              inquiry={inquiry}
              companyId={inquiry.companyId}
              branchId={inquiry.branchId ?? context?.branchId ?? ''}
              onClose={() => setShowEditModal(false)}
              onSuccess={() => {
                setShowEditModal(false);
                setStartAt('');
                void reload();
              }}
            />
          )}

          {showCloseForm && (
            <CloseWithoutConversionModal
              reason={closeReason}
              onReasonChange={setCloseReason}
              saving={saving}
              onCancel={() => setShowCloseForm(false)}
              onConfirm={() =>
                void closeWithoutConversion(closeReason.trim()).then((closed) => {
                  if (closed) {
                    setShowCloseForm(false);
                    setCloseReason('');
                  }
                })
              }
            />
          )}

          {inquiry.status === 'CERRADA_SIN_CONVERSION' && <p className={styles.closedMessage}>Esta consulta fue cerrada sin conversión.</p>}
          {inquiry.status === 'CANCELADA' && <p className={styles.closedMessage}>Esta consulta fue cancelada.</p>}
          {context && (
            <EntityTimeline
              entityType="inquiry"
              entityId={inquiry.id}
              companyId={context.companyId}
              branchId={context.branchId}
              refreshKey={inquiry.version}
            />
          )}
        </div>
      </div>
    </main>
  );
}

function Timeline({ events }: { events: Array<{ id: string; label: string; detail?: string; at: string }> }) {
  if (events.length === 0) {
    return <p className={styles.emptyTimeline}>Sin eventos registrados todavía.</p>;
  }
  return (
    <ol className={styles.timeline}>
      {events.map((event) => (
        <li key={event.id} className={styles.timelineItem}>
          <span className={styles.timelineDate}>{formatLimaDateTime(event.at)}</span>
          <span className={styles.timelineLabel}>{event.label}</span>
          {event.detail && <span className={styles.timelineDetail}>{event.detail}</span>}
        </li>
      ))}
    </ol>
  );
}
