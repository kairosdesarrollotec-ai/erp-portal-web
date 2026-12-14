import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ReturnFlowShell } from './ReturnFlowShell';
import { returnFlowGuard } from './ReturnGuards';
import { useReturnFlow } from './useReturnFlow';
import { DamageLog } from './DamageLog';
import { useCosmeticTariff } from './useCosmeticTariff';
import { formatPen, deriveFuelPenaltyLines } from './return-financial';
import { closeReturn, recordMechanicReport, escalateLegal, recordHolderNotification, getDepositReview } from './returns-client';
import type { DepositReview } from './returns-types';
import { getRental, type RentalResponse } from '../rentals/rentals-client';
import { listIncidents, type IncidentResponse } from '../incidents/incidents-client';
import { describeReturnError, isIncidentOpenError, isStaleReturnError } from './return-errors';
import { clearReturnDrafts } from './return-session-draft';
import { ALCOHOL_RESULT_LABELS, FUEL_LEVEL_LABELS, RETURN_STATUS_LABELS } from './return-status';
import { useReturnPermissions } from './return-permissions';
import { usePermissions } from '../shared/usePermissions';
import { LegalEscalationModal, HolderNotificationModal } from './ClosureModals';
import { Button } from '../../design-system';
import { ActorLabel } from '../shared/actors/ActorLabel';
import styles from './ReturnForms.module.css';
import { formatLimaDateTime } from '../shared/lima-time';

const NOTIFICATION_CHANNEL_LABELS: Record<string, string> = {
  WHATSAPP: 'WhatsApp',
  CORREO: 'Correo electrónico',
  TELEFONO: 'Llamada telefónica',
  CARTA_NOTARIAL: 'Carta notarial',
  PRESENCIAL: 'Presencial',
};

/**
 * DEV-10 - Cierre y expediente. Resumen final del expediente de origen
 * (alquiler) y archivo definitivo (accion irreversible, UC-DEV-005). Acta de
 * devolucion de garantia opcional (BR-DEV-010, solo si el cliente la pide).
 * Una devolucion CERRADA se muestra en solo lectura.
 *
 * Prototipo(s) aprobado(s): PROTO-DEV-10-CIERRE-Y-EXPEDIENTE-DEV-0456.
 */
export function ClosureScreen() {
  const { id, state, ret, context, getIdToken, setRet, reload } = useReturnFlow();
  const navigate = useNavigate();
  const { can } = useReturnPermissions();
  const { can: canApp } = usePermissions();
  const canViewFile = canApp('RENTAL', 'VIEW_FILE');
  const [wantsAct, setWantsAct] = useState(false);
  const [signature, setSignature] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [notifyModalOpen, setNotifyModalOpen] = useState(false);
  const [rental, setRental] = useState<RentalResponse | null>(null);
  const [depositReview, setDepositReview] = useState<DepositReview | null>(null);
  const [unresolvedIncidents, setUnresolvedIncidents] = useState<IncidentResponse[]>([]);
  const tariff = useCosmeticTariff(
    context,
    getIdToken,
    Boolean(ret?.damages?.some((d) => d.origin === 'AESTHETIC')),
  );

  const rentalId = ret?.rentalId;
  const returnId = ret?.id;
  useEffect(() => {
    if (!context || !rentalId) return;
    let cancelled = false;
    (async () => {
      try {
        const idToken = await getIdToken();
        const [rentalRes, incidentsRes, reviewRes] = await Promise.all([
          getRental(idToken, rentalId, context.companyId, context.branchId).catch(() => null),
          listIncidents(idToken, context.companyId, context.branchId, { rentalId }).catch(() => []),
          returnId
            ? getDepositReview(idToken, returnId, context.companyId, context.branchId).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (!cancelled) {
          if (rentalRes) setRental(rentalRes);
          if (reviewRes) setDepositReview(reviewRes);
          const open = (incidentsRes ?? []).filter((i: IncidentResponse) => i.status !== 'CERRADA');
          setUnresolvedIncidents(open);
        }
      } catch {
        // best effort
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [context, rentalId, returnId, getIdToken]);

  const guard = returnFlowGuard({ state, hasReturn: Boolean(ret) });
  if (guard || !ret) return guard;

  const doc = ret.responsibilityDocument;
  const closed = ret.status === 'CERRADA';
  const actionable = ret.status === 'CIERRE_FINANCIERO';
  // Decisión 28-oct #2: el informe de Motrix se exige solo ante daño técnico; el estético se cobra por tarifario.
  const hasDamages = Boolean(ret.damages && ret.damages.some((d) => d.origin === 'TECHNICAL'));
  const mechanicReportGate = !hasDamages || ret.mechanicReportAccepted === true;
  const offlineGate = !ret.hasPendingOfflineChanges;
  // O-65: con incidencias abiertas el botón queda deshabilitado y se explica el motivo (el servidor sigue siendo la barrera real).
  const openIncidentsCount = unresolvedIncidents.filter((i) => i.status === 'ABIERTA').length;
  const incidentsGate = openIncidentsCount === 0;
  // H-D3 (10-dic-2026): si el API marca la notificación al titular como obligatoria, deshabilita el cierre hasta registrarla.
  const holderNotificationPending = Boolean(ret.holderNotification?.pending || ret.notificacionTitularPendiente);
  const holderNotificationRequired = Boolean(ret.holderNotification?.required);
  const holderNotificationGate = !holderNotificationRequired || Boolean(ret.holderNotification?.sent);
  const incidentsHint = !incidentsGate
    ? `Hay ${openIncidentsCount} incidencia(s) abierta(s): ciérralas antes de archivar.`
    : !holderNotificationGate
      ? 'Registra primero la notificación formal al titular ausente antes de archivar el expediente.'
      : null;
  // H-D2 (10-dic-2026): devolución sin garantía (conductor de la empresa).
  const noDeposit = ret.depositRequired === false || rental?.depositRequired === false;
  // O-69: el desglose del servidor (líneas faltantes x precio por línea) también cubre la multa calculada por el RNC, que no
  // llega en `ret.fuelPenalty` (solo existe cuando se registró a mano).
  const fuelBreakdown = ret.fuelPenaltyBreakdown;
  const breakdownAmount = fuelBreakdown && fuelBreakdown.source !== 'NONE' && (fuelBreakdown.totalAmount ?? 0) > 0 ? fuelBreakdown.totalAmount : null;
  const fuelPenaltyAmount = ret.fuelPenalty?.amount ?? breakdownAmount;
  const fuelFromBreakdown =
    fuelBreakdown && fuelBreakdown.source !== 'MANUAL' && fuelBreakdown.missingLines != null && fuelBreakdown.pricePerLine != null
      ? { lines: fuelBreakdown.missingLines, price: fuelBreakdown.pricePerLine }
      : null;
  const fuelPenaltyLines = fuelFromBreakdown
    ? fuelFromBreakdown.lines
    : ret.fuelPenalty
      ? deriveFuelPenaltyLines(ret.fuelPenalty.amount, ret.vehicleFuelPenaltyPerLine)
      : null;
  const fuelPricePerLine = fuelFromBreakdown ? fuelFromBreakdown.price : (ret.vehicleFuelPenaltyPerLine ?? 0);
  const canSubmit =
    actionable &&
    !blocked &&
    offlineGate &&
    incidentsGate &&
    holderNotificationGate &&
    mechanicReportGate &&
    can('CLOSE') &&
    (!wantsAct || signature.trim().length > 0);

  async function handleClose() {
    if (!context || !ret) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const updated = await closeReturn(idToken, id, context.companyId, context.branchId, ret.version, {
        signatureData: wantsAct ? signature.trim() : undefined,
        generateWarrantyAct: wantsAct,
        notes: notes.trim() || undefined,
      });
      setRet(updated);
      clearReturnDrafts(id);
      setConfirmOpen(false);
    } catch (err) {
      setConfirmOpen(false);
      if (isIncidentOpenError(err)) setBlocked(true);
      setError(describeReturnError(err, 'No pudimos cerrar la devolución. Intenta de nuevo.'));
      if (isStaleReturnError(err)) await reload();
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordMechanicReport(accepted: boolean) {
    if (!context || !ret) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const updated = await recordMechanicReport(idToken, id, context.companyId, context.branchId, ret.version, {
        accepted,
        observation: accepted ? 'Aceptado por el cliente' : 'No aceptado por el cliente',
      });
      setRet(updated);
    } catch (err) {
      setError(describeReturnError(err, 'No pudimos registrar la respuesta del informe mecánico.'));
      if (isStaleReturnError(err)) await reload();
    } finally {
      setBusy(false);
    }
  }

  async function handleEscalateLegal(reason: string, caseNumber: string) {
    if (!context || !ret || !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const updated = await escalateLegal(idToken, id, context.companyId, context.branchId, ret.version, {
        reason: reason.trim(),
        legalCaseNumber: caseNumber.trim() || undefined,
      });
      setRet(updated);
      setLegalModalOpen(false);
    } catch (err) {
      setError(describeReturnError(err, 'No pudimos anotar la escalación legal.'));
      if (isStaleReturnError(err)) await reload();
    } finally {
      setBusy(false);
    }
  }

  async function handleRecordHolderNotification(channel: string, who: string, obs?: string) {
    if (!context || !ret || !who.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const updated = await recordHolderNotification(idToken, id, context.companyId, context.branchId, ret.version, {
        channel,
        contactedAt: new Date().toISOString(),
        notifiedBy: who.trim(),
        observations: obs?.trim() || undefined,
      });
      setRet(updated);
      setNotifyModalOpen(false);
    } catch (err) {
      setError(describeReturnError(err, 'No pudimos registrar la notificación formal al titular ausente.'));
      if (isStaleReturnError(err)) await reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReturnFlowShell
      step={6}
      title="Cierre y expediente"
      onContinue={actionable ? () => setConfirmOpen(true) : undefined}
      continueLabel="Cerrar y archivar expediente"
      continueDisabled={!canSubmit}
      continueHint={incidentsHint}
      continueBusy={busy}
      errorMessage={error}
      lateness={ret.lateness}
      latenessCharge={ret.latenessCharge}
    >
      <h1 className={styles.pageHeading}>Cierre y expediente — {ret.vehiclePlate ?? 'Vehículo'}</h1>

      {ret.hasPendingOfflineChanges && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert" data-testid="offline-changes-banner">
          Hay cambios pendientes de sincronización local. Espera a que se sincronicen antes de cerrar el expediente.
        </p>
      )}

      {unresolvedIncidents.length > 0 && (
        <p className={`${styles.banner} ${styles.banner_warning}`} role="alert" data-testid="guarantee-held-incidents-banner">
          Garantía retenida por incidencia sin resolver ({unresolvedIncidents.length} incidencia(s) abierta(s) o en vía legal).
        </p>
      )}

      {ret.legalEscalatedAt && (
        <p className={`${styles.banner} ${styles.banner_info}`} data-testid="legal-escalated-banner">
          Expediente escalado a Legal ({formatLimaDateTime(ret.legalEscalatedAt)})
          {ret.legalCaseNumber ? ` · Caso N° ${ret.legalCaseNumber}` : ''}
          {ret.legalEscalationReason ? ` · Motivo: ${ret.legalEscalationReason}` : ''}
          {/* El back solo devuelve `legalNotes` (motivo + n.° de caso en un unico campo, contrato returns.yaml). */}
          {!ret.legalCaseNumber && !ret.legalEscalationReason && ret.legalNotes ? ` · ${ret.legalNotes}` : ''}
        </p>
      )}

      {holderNotificationPending && !ret.holderNotification?.sent && (
        <div className={`${styles.banner} ${styles.banner_warning}`} role="alert" data-testid="holder-notification-pending-banner">
          <p>
            <strong>{holderNotificationRequired ? 'Requisito obligatorio:' : 'Aviso:'}</strong> Notificación formal al titular ausente pendiente de registro. El vehículo fue devuelto por un tercero y debe notificarse formalmente al titular.
          </p>
          {!closed && (
            <div style={{ marginTop: '0.5rem' }}>
              <Button
                variant="secondary"
                onClick={() => setNotifyModalOpen(true)}
                data-testid="open-holder-notification-modal-btn"
              >
                Registrar notificación al titular
              </Button>
            </div>
          )}
        </div>
      )}

      {ret.holderNotification?.sent && (
        <p className={`${styles.banner} ${styles.banner_success}`} data-testid="holder-notification-sent-banner">
          ✓ Notificación formal al titular registrada el {formatLimaDateTime(ret.holderNotification.sentAt!)} vía{' '}
          {ret.holderNotification.channel
            ? (NOTIFICATION_CHANNEL_LABELS[ret.holderNotification.channel] ?? ret.holderNotification.channel)
            : '—'}{' '}
          (por{' '}
          <ActorLabel
            email={ret.holderNotification.sentByEmail}
            name={ret.holderNotification.sentByName}
            fallback={ret.holderNotification.sentBy}
            emptyLabel="Usuario no identificado"
          />
          )
          {ret.holderNotification.observations ? ` · ${ret.holderNotification.observations}` : ''}
        </p>
      )}

      {blocked && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
          Cierre bloqueado: hay una incidencia o evaluación de daño abierta vinculada a esta devolución. Resuélvela antes de
          cerrar el expediente.
        </p>
      )}

      {closed && (
        <p className={`${styles.banner} ${styles.banner_success}`} role="status">
          Expediente cerrado
          {ret.closedAt ? ` el ${formatLimaDateTime(ret.closedAt)}` : ''}. El alquiler pasó a cerrado y la flota
          se actualizó.
        </p>
      )}

      {!closed && !actionable && (
        <p className={`${styles.banner} ${styles.banner_info}`}>
          El expediente aún no llegó al cierre (estado: {RETURN_STATUS_LABELS[ret.status]}).{' '}
          <button
            type="button"
            className={styles.textLink}
            onClick={() => navigate('/devoluciones', { state: context })}
          >
            Volver a la bandeja
          </button>
        </p>
      )}

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>Expediente de origen</p>
        <p className={styles.summaryLine}>
          Cliente: {ret.customerName ?? '—'} · Vehículo: {ret.vehiclePlate ?? '—'}
        </p>
        <p className={styles.summaryLine}>
          Alquiler de origen:{' '}
          <Link to={ret.rentalId ? `/alquileres/${ret.rentalId}` : '/alquileres'} state={context ?? undefined}>
            ver en Alquileres
          </Link>
        </p>
      </section>

      {ret.identityVerification?.result === 'NO_CONFORME' && (
        <section className={`${styles.banner} ${styles.banner_warning}`} data-testid="identity-not-conforme-banner" role="alert">
          <p className={styles.reviewSectionTitle} style={{ color: '#8a4b00' }}>⚠️ Advertencia de Identidad: No Conforme</p>
          <p className={styles.summaryLine}>
            La persona que entregó el vehículo presentó un documento registrado como NO CONFORME ({ret.identityVerification.documentType ?? 'DOC'}: {ret.identityVerification.documentNumber ?? 'S/N'}).
            {ret.identityVerification.observation ? ` Detalle: ${ret.identityVerification.observation}` : ''}
          </p>
          <p className={styles.summaryLine}>
            Conforme a DEC-DEV-LEGAL-001, la recepción física no se bloqueó, pero el caso ha sido notificado a Gerencia para seguimiento legal/administrativo.
          </p>
        </section>
      )}

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>Recepción</p>
        <p className={styles.summaryLine}>
          Recibido: {ret.receivedAt ? formatLimaDateTime(ret.receivedAt) : '—'} · Kilometraje:{' '}
          {ret.returnInspection?.odometerKm ?? ret.mileageAtReturn ?? '—'} · Combustible:{' '}
          {ret.returnInspection?.fuelLevelLines != null
            ? `${ret.returnInspection.fuelLevelLines}${ret.returnInspection.fuelMaxLines ? ` de ${ret.returnInspection.fuelMaxLines}` : ''} líneas`
            : ret.fuelLevelAtReturn
              ? FUEL_LEVEL_LABELS[ret.fuelLevelAtReturn]
              : '—'}
        </p>
        <p className={styles.summaryLine}>
          Alcoholímetro: {ret.alcoholTestResult ? ALCOHOL_RESULT_LABELS[ret.alcoholTestResult] : 'sin registro'} · Cliente
          presente: {ret.customerPresent ? 'sí' : 'no (titular ausente)'}
        </p>
        {ret.identityVerification && (
          <p className={styles.summaryLine} data-testid="identity-verification-summary">
            Identificación de entrega: {ret.identityVerification.documentType} {ret.identityVerification.documentNumber} ({ret.identityVerification.matchesHolder ? 'titular' : 'tercero'}) — Resultado: <strong>{ret.identityVerification.result}</strong>
            {ret.identityVerification.observation ? ` (Obs: ${ret.identityVerification.observation})` : ''}
          </p>
        )}
      </section>

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>Liquidación</p>
        {noDeposit ? (() => {
          // H-D2 (10-dic-2026): sin garantía no se resta de ningún depósito; los cargos quedan aparte por cobrar.
          const apiCharges = ret.cargosAparte ?? [];
          const fallbackCharges: Array<{ id: string; descripcion: string; monto: number }> = [];
          if (apiCharges.length === 0) {
            if (fuelPenaltyAmount != null && fuelPenaltyAmount > 0) {
              const desc =
                fuelPenaltyLines != null
                  ? `Multa de combustible (${fuelPenaltyLines} ${fuelPenaltyLines === 1 ? 'línea' : 'líneas'} × ${formatPen(fuelPricePerLine)})`
                  : 'Multa de combustible';
              fallbackCharges.push({ id: 'fuel', descripcion: desc, monto: fuelPenaltyAmount });
            }
            if (ret.damages && ret.damages.length > 0) {
              const dmgTotal = ret.damages.reduce((sum, d) => sum + (d.estimatedAmount ?? 0), 0);
              if (dmgTotal > 0) fallbackCharges.push({ id: 'damages', descripcion: 'Cargos por daños valorados', monto: dmgTotal });
            }
            if (ret.manualLateCharge && ret.manualLateCharge.amount > 0) {
              fallbackCharges.push({ id: 'late', descripcion: 'Cargo por retraso / mora', monto: ret.manualLateCharge.amount });
            }
            if (ret.immobilizationCharges && ret.immobilizationCharges.length > 0) {
              const immobTotal = ret.immobilizationCharges.reduce((sum, c) => sum + c.totalAmount, 0);
              if (immobTotal > 0) fallbackCharges.push({ id: 'immob', descripcion: 'Cargos por días de inmovilización', monto: immobTotal });
            }
          }
          const separateCharges =
            apiCharges.length > 0
              ? apiCharges.map((c) => ({ id: c.id, descripcion: c.descripcion, monto: c.monto }))
              : fallbackCharges;
          const totalSeparate = separateCharges.reduce((acc, c) => acc + c.monto, 0);
          return (
            <div data-testid="closure-separate-charges">
              <p className={styles.summaryLine}>
                Sin garantía (conductor de la empresa): no corresponde retención ni devolución de garantía.
              </p>
              {separateCharges.length > 0 ? (
                <>
                  <p className={styles.summaryLine} style={{ fontWeight: 600, marginTop: '0.5rem' }}>
                    Cargos a cobrar aparte
                  </p>
                  <table className={styles.amountTable} style={{ marginTop: '0.5rem' }}>
                    <tbody>
                      {separateCharges.map((charge) => (
                        <tr key={charge.id} data-testid="closure-separate-charge-row">
                          <td>{charge.descripcion}</td>
                          <td>{formatPen(charge.monto)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td><strong>Total a cobrar aparte</strong></td>
                        <td><strong>{formatPen(totalSeparate)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                </>
              ) : (
                <p className={styles.summaryLine}>Sin cargos a cobrar aparte.</p>
              )}
            </div>
          );
        })() : (() => {
          // H-D5 (10-dic-2026): si los cargos superan la garantía, muestra el saldo pendiente de cobro al cliente y los cargos aparte.
          const guaranteeTotal =
            ret.guaranteeAmount ?? (rental?.deposit?.originalAmount != null ? Number(rental.deposit.originalAmount) : null);
          const retainedDisplay = ret.retainedAmount ?? ret.finalSettlementAmount ?? null;
          const refundDisplay =
            ret.refundedAmount ??
            (guaranteeTotal != null && retainedDisplay != null ? Math.max(0, guaranteeTotal - retainedDisplay) : null);
          const excessCharges = ret.cargosAparte ?? [];
          const excessChargesSum = excessCharges.reduce((acc, c) => acc + c.monto, 0);
          const pendingBalance =
            ret.saldoPendienteCobro?.monto ??
            ret.extraToCollect ??
            (excessChargesSum > 0 ? excessChargesSum : 0);
          return (
          <>
        <p className={styles.summaryLine}>
          Monto retenido de la garantía:{' '}
          <strong>{retainedDisplay != null ? formatPen(retainedDisplay) : 'pendiente'}</strong>
        </p>
        {refundDisplay != null && (
          <p className={styles.summaryLine} data-testid="closure-refund-line">
            Monto a devolver al cliente:{' '}
            <strong>{formatPen(refundDisplay)}</strong>
          </p>
        )}
        {pendingBalance > 0 && (
          <p className={styles.summaryLine} data-testid="closure-pending-balance">
            Saldo pendiente de cobro al cliente:{' '}
            <strong>{formatPen(pendingBalance)}</strong>
          </p>
        )}
        <p className={styles.summaryLine} style={{ color: 'var(--color-ink-muted, #64748b)', fontSize: '0.9rem' }}>
          Es el importe de la garantía que se retiene para cubrir los conceptos detallados; el resto se devuelve al cliente.
        </p>
        <table className={styles.amountTable} style={{ marginTop: '0.75rem' }}>
          <tbody>
            {guaranteeTotal != null && (
              <tr>
                <td>Garantía total</td>
                <td>{formatPen(guaranteeTotal)}</td>
              </tr>
            )}
            {ret.damages && ret.damages.length > 0 && (
              <tr>
                <td>Descuentos por daños valorados</td>
                <td>− {formatPen(ret.damages.reduce((sum, d) => sum + (d.estimatedAmount ?? 0), 0))}</td>
              </tr>
            )}
            {ret.manualLateCharge && (
              <tr>
                <td>Cargo por retraso / mora</td>
                <td>− {formatPen(ret.manualLateCharge.amount)}</td>
              </tr>
            )}
            {(depositReview?.manualDeductions ?? []).map((d) => (
              <tr key={d.id} data-testid="closure-manual-deduction">
                <td>
                  Descuento manual — {d.type === 'LIMPIEZA' ? 'Limpieza' : d.type === 'LLANTA' ? 'Llanta' : 'Otros'}: {d.reason}
                </td>
                <td>− {formatPen(d.amount)}</td>
              </tr>
            ))}
            {fuelPenaltyAmount != null && (
              <tr>
                <td data-testid="closure-fuel-penalty-label">
                  {fuelPenaltyLines != null
                    ? `Multa de combustible: ${fuelPenaltyLines} ${fuelPenaltyLines === 1 ? 'línea' : 'líneas'} × ${formatPen(fuelPricePerLine)} = ${formatPen(fuelPenaltyAmount)}`
                    : 'Penalización por combustible faltante'}
                </td>
                <td>− {formatPen(fuelPenaltyAmount)}</td>
              </tr>
            )}
            {ret.immobilizationCharges && ret.immobilizationCharges.length > 0 && (
              <tr>
                <td>Cargos por días de inmovilización</td>
                <td>− {formatPen(ret.immobilizationCharges.reduce((sum, c) => sum + c.totalAmount, 0))}</td>
              </tr>
            )}
            {retainedDisplay != null && (
              <tr>
                <td><strong>Total retenido</strong></td>
                <td><strong>{formatPen(retainedDisplay)}</strong></td>
              </tr>
            )}
            {refundDisplay != null && (
              <tr>
                <td><strong>Monto a devolver</strong></td>
                <td>
                  <strong>
                    {formatPen(refundDisplay)}
                  </strong>
                </td>
              </tr>
            )}
            {pendingBalance > 0 && (
              <tr>
                <td><strong>Saldo pendiente de cobro al cliente</strong></td>
                <td><strong>{formatPen(pendingBalance)}</strong></td>
              </tr>
            )}
          </tbody>
        </table>
        {excessCharges.length > 0 && (
          <div data-testid="closure-separate-charges" style={{ marginTop: '0.75rem' }}>
            <p className={styles.summaryLine} style={{ fontWeight: 600 }}>
              Cargos a cobrar aparte
            </p>
            <table className={styles.amountTable} style={{ marginTop: '0.5rem' }}>
              <tbody>
                {excessCharges.map((charge) => (
                  <tr key={charge.id} data-testid="closure-separate-charge-row">
                    <td>{charge.descripcion}</td>
                    <td>{formatPen(charge.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
          </>
          );
        })()}
      </section>

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>Documento de responsabilidad</p>
        <p className={styles.summaryLine}>
          {doc
            ? `Firmado por ${doc.signerName} (${doc.signerIsHolder ? 'titular' : `no es el titular${doc.signerRelationToHolder ? ` — ${doc.signerRelationToHolder}` : ''}`}). El cliente declara no haber incurrido en infracciones.`
            : 'Sin documento de responsabilidad registrado en el expediente.'}
        </p>
      </section>

      <DamageLog
        damages={ret.damages}
        charges={ret.immobilizationCharges}
        zoneNames={Object.fromEntries(tariff.items.map((t) => [t.code, t.name]))}
      />

      {hasDamages && (
        <section className={styles.reviewSection} data-testid="mechanic-report-section">
          <p className={styles.reviewSectionTitle}>Informe de Taller Mecánico / Motrix</p>
          {ret.mechanicReportAccepted === true ? (
            <p className={`${styles.banner} ${styles.banner_success}`} data-testid="mechanic-report-accepted">
              ✓ Informe mecánico aceptado por el cliente
              {ret.mechanicReportAcceptedAt ? ` (${formatLimaDateTime(ret.mechanicReportAcceptedAt)})` : ''}
              {ret.mechanicReportObservation ? ` · ${ret.mechanicReportObservation}` : ''}
            </p>
          ) : (
            <div data-testid="mechanic-report-pending">
              <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
                Este vehículo presenta daños. Es requisito obligatorio que el cliente acepte el informe del taller mecánico/Motrix antes de archivar el expediente.
              </p>
              {ret.mechanicReportAccepted === false && !!ret.mechanicReportAcceptedAt && (
                <p className={`${styles.banner} ${styles.banner_info}`} data-testid="mechanic-report-rejected">
                  ✗ El cliente rechazó el informe mecánico
                  {ret.mechanicReportAcceptedAt ? ` (${formatLimaDateTime(ret.mechanicReportAcceptedAt)})` : ''}
                  . Puedes anotar la escalación legal o registrar su aceptación para poder archivar.
                </p>
              )}
              {actionable && (
                <div className={styles.actionRow}>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => handleRecordMechanicReport(false)}
                    data-testid="mechanic-report-reject-btn"
                  >
                    Registrar rechazo de cliente
                  </Button>
                  <Button
                    variant="primary"
                    disabled={busy}
                    onClick={() => handleRecordMechanicReport(true)}
                    data-testid="mechanic-report-accept-btn"
                  >
                    Registrar aceptación de cliente
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {!closed && (
        <div style={{ marginTop: '1rem', marginBottom: '1rem' }}>
          <Button
            variant="secondary"
            onClick={() => setLegalModalOpen(true)}
            data-testid="open-legal-escalation-modal-btn"
          >
            {ret.legalEscalatedAt ? 'Actualizar anotación legal' : 'Anotar escalación legal'}
          </Button>
        </div>
      )}

      {actionable && (
        <>
          {ret.depositRequired === false && (
            <p className={`${styles.banner} ${styles.banner_info}`} role="status" data-testid="no-deposit-banner">
              Sin garantía (conductor de la empresa): no hay acta de devolución de garantía.
            </p>
          )}
          {ret.depositRequired !== false && (
          <label className={styles.checkboxRow}>
            <input type="checkbox" checked={wantsAct} onChange={(e) => setWantsAct(e.target.checked)} />
            El cliente solicita el acta de devolución de garantía
          </label>
          )}
          {wantsAct && ret.depositRequired !== false && (
            <label className={styles.fieldLabel}>
              Firma (nombre completo de quien firma el acta)
              <input className={styles.input} value={signature} onChange={(e) => setSignature(e.target.value)} />
            </label>
          )}
          <label className={styles.fieldLabel}>
            Observaciones finales
            <textarea className={styles.textarea} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          {!can('CLOSE') && <p className={styles.blockedNotice}>Solo Administración o Gerencia pueden archivar el expediente.</p>}
        </>
      )}

      {closed && (
        <div className={styles.actionRow}>
          {canViewFile && (
            <Button
              variant="secondary"
              onClick={() => navigate(`/alquileres/${ret.rentalId}/expediente`, { state: context })}
              data-testid="return-view-file-btn"
            >
              Ver expediente
            </Button>
          )}
          <Button variant="primary" onClick={() => navigate('/devoluciones', { state: context })}>
            Volver a la bandeja
          </Button>
        </div>
      )}

      {confirmOpen && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="close-confirm-title">
          <div className={styles.modalCard}>
            <p id="close-confirm-title" className={styles.modalTitle}>
              ¿Cerrar y archivar el expediente?
            </p>
            <p className={styles.summaryLine}>
              Esta acción es irreversible: cierra la devolución y el alquiler, y actualiza el estado del vehículo.
            </p>
            <div className={styles.modalActions}>
              <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={handleClose} loading={busy} disabled={busy}>
                Cerrar expediente
              </Button>
            </div>
          </div>
        </div>
      )}

      <LegalEscalationModal
        isOpen={legalModalOpen}
        busy={busy}
        onClose={() => setLegalModalOpen(false)}
        onSubmit={handleEscalateLegal}
      />

      <HolderNotificationModal
        isOpen={notifyModalOpen}
        busy={busy}
        onClose={() => setNotifyModalOpen(false)}
        onSubmit={handleRecordHolderNotification}
      />
    </ReturnFlowShell>
  );
}
