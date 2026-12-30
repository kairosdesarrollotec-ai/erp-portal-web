import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ReturnFlowShell } from './ReturnFlowShell';
import { returnFlowGuard } from './ReturnGuards';
import { useReturnFlow } from './useReturnFlow';
import { DamageLog } from './DamageLog';
import { ManualLateChargePanel } from './ManualLateChargePanel';
import { ManualFuelPenaltyPanel } from './ManualFuelPenaltyPanel';
import { DepositReviewPanel } from './DepositReviewPanel';
import { DepositReturnDocsPanel } from './DepositReturnDocsPanel';
import { useCosmeticTariff } from './useCosmeticTariff';
import { damagesWithoutAmount, formatPen, hasGraveDamage, totalCharges } from './return-financial';
import { closeFinancial, type DepositReview } from './returns-client';
import { getRental, RentalResponse } from '../rentals/rentals-client';
import { listIncidents, type IncidentResponse } from '../incidents/incidents-client';
import {
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_TYPE_LABELS,
  INCIDENT_STATUS_LABELS,
} from '../incidents/incident-domain';
import {
  describeReturnError,
  isFuelPenaltyPerLineRequiredError,
  isIncidentOpenError,
  isStaleReturnError,
} from './return-errors';
import { FUEL_LEVEL_LABELS, GUARANTEE_WINDOW_HOURS, hoursSince } from './return-status';
import { useReturnPermissions } from './return-permissions';
import { Button, NumericInput } from '../../design-system';
import styles from './ReturnForms.module.css';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * DEV-09 - Resolucion de garantia. Dos entradas: directo desde DEV-05 sin
 * dano (monto = garantia completa, calculo automatico) o desde DEV-07/08 con
 * dano valorado (descuento = danos + paralizacion del EXPEDIENTE: ret.damages /
 * ret.immobilizationCharges, vigentes aunque se recargue u opere en otro
 * dispositivo). Con danos registrados no se pide monto a mano. Siempre exige
 * confirmacion reforzada con el monto exacto. Nunca se libera con incidencia
 * abierta (DR-DEV-001 / INCIDENT_STILL_OPEN, HTTP 422 -> estado BLOCKED).
 *
 * Prototipo(s) aprobado(s): PROTO-DEV-09-RESOLUCION-DE-GARANTIA-ALQ-1187 / -DEV-0456, PROTO-DEV-09-BLOQUEADA-POR-INCIDENCIA-INC-0234.
 */
export function GuaranteeScreen() {
  const { id, state, ret, context, getIdToken, setRet, reload } = useReturnFlow();
  const navigate = useNavigate();
  const { can } = useReturnPermissions();
  const [rental, setRental] = useState<RentalResponse | null>(null);
  const [rentalError, setRentalError] = useState(false);
  const [retainedInput, setRetainedInput] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Multa de combustible calculada por líneas del RNC (si no hay una registrada a mano); la informa ManualFuelPenaltyPanel.
  const [autoFuelPenalty, setAutoFuelPenalty] = useState<number | null>(null);
  const [fuelPenaltyMissing, setFuelPenaltyMissing] = useState(false);
  // F7: lectura RNC de la devolucion (lineas segun el maximo del vehiculo) para que el resumen no contradiga al nivel declarado.
  const [returnedFuelLines, setReturnedFuelLines] = useState<number | null>(null);
  const [blocked, setBlocked] = useState(false);
  // REQ-VR-13: estado vigente de la revisión previa de garantía (la informa DepositReviewPanel).
  const [review, setReview] = useState<DepositReview | null>(null);
  const [unresolvedIncidents, setUnresolvedIncidents] = useState<IncidentResponse[]>([]);
  const tariff = useCosmeticTariff(
    context,
    getIdToken,
    Boolean(ret?.damages?.some((d) => d.origin === 'AESTHETIC')),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rentalId = ret?.rentalId;
  useEffect(() => {
    if (!context || !rentalId) return;
    let cancelled = false;
    (async () => {
      try {
        const idToken = await getIdToken();
        const result = await getRental(idToken, rentalId, context.companyId, context.branchId);
        if (!cancelled) setRental(result);
      } catch {
        if (!cancelled) setRentalError(true);
      }

      try {
        const idToken = await getIdToken();
        const incidentsRes = await listIncidents(idToken, context.companyId, context.branchId, { rentalId });
        if (!cancelled) {
          const open = incidentsRes.filter((i) => i.status !== 'CERRADA');
          setUnresolvedIncidents(open);
        }
      } catch {
        // Incidents check is best-effort; server enforces on close-financial
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [context, rentalId, getIdToken]);

  const guard = returnFlowGuard({ state, hasReturn: Boolean(ret) });
  if (guard || !ret) return guard;

  const damages = ret.damages;
  const charges = ret.immobilizationCharges;
  // Conductor de la empresa: sin garantia (DEC-ALQ-COMPANY-DRIVER-004). close-financial con montos > 0 da 422.
  const noDeposit = ret.depositRequired === false || rental?.depositRequired === false;
  const depositAmount = rental?.deposit && !noDeposit ? Number(rental.deposit.originalAmount) : null;
  // Garantía ya liquidada antes de la devolución (p. ej. retenida por falta grave de ampliación, BR-ALQ-013): no hay nada que devolver.
  const depositSettled = !!rental?.deposit && !noDeposit && !!rental.deposit.status && rental.deposit.status !== 'HELD';
  const currency = rental?.deposit?.currency ?? 'PEN';
  const fuelPenaltyAmount = ret.fuelPenalty?.amount ?? autoFuelPenalty ?? 0;
  const lateChargeAmount = ret.manualLateCharge?.amount ?? 0;
  const baseDamageCharges = ret.status === 'SIN_DANOS' ? 0 : totalCharges(damages, charges);
  // BR-DEV-GAR-006: descuentos manuales (limpieza, llanta, otros) registrados en la revisión previa.
  const manualDeductionsAmount = round2((review?.manualDeductions ?? []).reduce((acc, d) => acc + d.amount, 0));
  const requiredCharges = round2(baseDamageCharges + lateChargeAmount + fuelPenaltyAmount + manualDeductionsAmount);
  const computedRetained = ret.status === 'SIN_DANOS' ? round2(lateChargeAmount + fuelPenaltyAmount + manualDeductionsAmount) : requiredCharges;
  const hasRecordedCharges = damages.length > 0 || charges.length > 0 || fuelPenaltyAmount > 0 || lateChargeAmount > 0 || manualDeductionsAmount > 0;
  const pendingAmount = damagesWithoutAmount(damages).length;
  const retainedRaw = retainedInput === null ? computedRetained : Number(retainedInput);
  const retainedValid = Number.isFinite(retainedRaw) && retainedRaw >= 0;
  const retained = depositAmount === null ? 0 : depositSettled ? depositAmount : !retainedValid ? 0 : Math.min(round2(retainedRaw), depositAmount);
  const refund = depositAmount === null || depositSettled ? 0 : round2(depositAmount - retained);
  const extraToCollect = depositAmount !== null && retainedValid ? Math.max(0, round2(retainedRaw - depositAmount)) : 0;
  // Punto 3 (10-dic-2026): resolución explícita desde el API (LIBERAR | RETENER_TODO | SIN_GARANTIA),
  // con respaldo coherente si el usuario ajustó el monto manualmente o llegó un payload legado.
  const guaranteeResolution: 'LIBERAR' | 'RETENER_TODO' | 'SIN_GARANTIA' =
    noDeposit || ret.resolucionGarantia === 'SIN_GARANTIA'
      ? 'SIN_GARANTIA'
      : retainedInput !== null
        ? depositSettled || refund === 0
          ? 'RETENER_TODO'
          : 'LIBERAR'
        : ret.resolucionGarantia ?? (depositSettled || refund === 0 ? 'RETENER_TODO' : 'LIBERAR');
  const pendingBalanceForDialog =
    extraToCollect > 0 ? extraToCollect : (ret.saldoPendienteCobro?.monto ?? 0);

  const actionable = ret.status === 'SIN_DANOS' || ret.status === 'CON_DANOS';
  const alreadyResolved = ret.status === 'CIERRE_FINANCIERO' || ret.status === 'CERRADA';
  const grave = hasGraveDamage(damages);
  const elapsed = hoursSince(ret.receivedAt);
  const remaining = elapsed === null ? null : Math.ceil(GUARANTEE_WINDOW_HOURS - elapsed);
  const noRecordedDamages = ret.status === 'CON_DANOS' && !hasRecordedCharges;
  const retainedSufficient = noDeposit || depositSettled || retainedRaw >= Math.min(requiredCharges, depositAmount ?? 0);
  // BR-DEV-GAR-004: sin revisión previa completada y conforme no se resuelve la garantía (el servidor también lo exige).
  const reviewApplies = !noDeposit && !depositSettled && depositAmount !== null;
  const reviewReady = !reviewApplies || (review?.reviewed === true && review.canRelease);
  const canConfirm =
    actionable &&
    reviewReady &&
    (depositAmount !== null || noDeposit) &&
    retainedValid &&
    retainedSufficient &&
    can('CLOSE_FINANCIAL') &&
    !blocked &&
    (unresolvedIncidents.length === 0 || refund === 0);
  const money = (n: number) => (currency === 'PEN' ? formatPen(n) : `${n.toFixed(2)} ${currency}`);

  async function handleConfirm() {
    if (!context || !ret) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const updated = await closeFinancial(
        idToken,
        id,
        context.companyId,
        context.branchId,
        ret.version,
        refund,
        retained,
        extraToCollect > 0 ? `Saldo adicional a cobrar al cliente: ${extraToCollect.toFixed(2)} ${currency}` : undefined,
      );
      setRet(updated);
      setConfirmOpen(false);
      navigate(`/devoluciones/${id}/cierre`, { state: context });
    } catch (err) {
      setConfirmOpen(false);
      if (isIncidentOpenError(err)) setBlocked(true);
      if (isFuelPenaltyPerLineRequiredError(err)) setFuelPenaltyMissing(true);
      setError(describeReturnError(err, 'No pudimos resolver la garantía. Intenta de nuevo.'));
      if (isStaleReturnError(err)) await reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <ReturnFlowShell
      step={5}
      title="Garantía"
      onContinue={actionable ? () => setConfirmOpen(true) : undefined}
      continueLabel={
        noDeposit
          ? 'Continuar al cierre (sin garantía)'
          : depositAmount === null
            ? 'Confirmar liberación de garantía'
            : unresolvedIncidents.length > 0 && refund === 0
              ? 'Continuar al cierre (garantía en custodia)'
              : depositSettled || refund === 0
                ? 'Continuar al cierre'
                : 'Confirmar liberación de garantía'
      }
      continueDisabled={!canConfirm}
      continueHint={
        unresolvedIncidents.length > 0 && refund > 0
          ? 'No se puede liberar la garantía mientras existan incidencias sin resolver o derivadas a vía legal. La garantía debe permanecer en custodia.'
          : actionable && reviewApplies && review === null
            ? 'Cargando la revisión previa de la garantía…'
            : actionable && !reviewReady
            ? 'Completa la revisión previa de la garantía (todos los puntos conformes) para poder resolverla.'
            : undefined
      }
      continueBusy={busy}
      errorMessage={error}
      alerts={ret.alerts}
      lateness={ret.lateness}
      latenessCharge={ret.latenessCharge}
    >
      <h1 className={styles.pageHeading}>Resolución de garantía — {ret.vehiclePlate ?? 'Vehículo'}</h1>

      {fuelPenaltyMissing && (
        <div className={`${styles.banner} ${styles.banner_error}`} role="alert" data-testid="fuel-penalty-missing-banner">
          <span>
            El vehículo no tiene configurado el precio por línea de combustible en Flota.{' '}
            {ret.vehicleId && (
              <Link
                to={`/flota/${ret.vehicleId}`}
                style={{ color: 'inherit', fontWeight: 600, textDecoration: 'underline' }}
              >
                Ir a la ficha del vehículo en Flota para configurarlo
              </Link>
            )}
          </span>
        </div>
      )}

      {actionable && !noDeposit && !depositSettled && (
        <DepositReturnDocsPanel ret={ret} context={context} getIdToken={getIdToken} />
      )}

      {actionable && !noDeposit && !depositSettled && (
        <DepositReviewPanel ret={ret} context={context} getIdToken={getIdToken} reload={reload} onReviewChange={setReview} />
      )}

      <ManualLateChargePanel ret={ret} context={context} getIdToken={getIdToken} setRet={setRet} reload={reload} />
      <ManualFuelPenaltyPanel onAutoPenalty={setAutoFuelPenalty} onReturnedLines={setReturnedFuelLines} ret={ret} context={context} getIdToken={getIdToken} setRet={setRet} reload={reload} />

      {!retainedSufficient && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert" data-testid="insufficient-retained-banner">
          Retención insuficiente: el monto a retener ({money(retained)}) no cubre los cargos requeridos ({money(requiredCharges)}).
        </p>
      )}

      {unresolvedIncidents.length > 0 && (
        <div className={`${styles.banner} ${styles.banner_error}`} role="alert" data-testid="unresolved-incidents-banner">
          <p>
            <strong>Garantía retenida por incidencias no resueltas:</strong> Existen {unresolvedIncidents.length} incidencia(s) abierta(s) o derivadas a vía legal vinculadas a este alquiler. No se puede devolver dinero al cliente hasta cerrar las incidencias; la garantía debe permanecer en custodia.
          </p>
          <ul style={{ margin: '0.5rem 0 0 1.25rem' }}>
            {unresolvedIncidents.map((inc) => (
              <li key={inc.id}>
                <Link to={`/incidencias/${inc.id}`} className={styles.textLink}>
                  {INCIDENT_TYPE_LABELS[inc.type] ?? inc.type} — Severidad: {INCIDENT_SEVERITY_LABELS[inc.severity] ?? inc.severity} (Estado: {INCIDENT_STATUS_LABELS[inc.status] ?? inc.status})
                </Link>
              </li>
            ))}
          </ul>
          {depositAmount !== null && refund > 0 && (
            <div style={{ marginTop: '0.75rem' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setRetainedInput(String(depositAmount))}
                data-testid="retain-custody-btn"
              >
                Retener garantía en custodia (S/ 0.00 a devolver) y continuar
              </Button>
            </div>
          )}
        </div>
      )}

      {blocked && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
          Garantía bloqueada: hay una incidencia o evaluación de daño abierta vinculada a esta devolución. Resuélvela
          antes de liberar la garantía.
        </p>
      )}

      {alreadyResolved && (
        <p className={`${styles.banner} ${styles.banner_success}`}>
          La garantía de esta devolución ya fue resuelta
          {ret.finalSettlementAmount != null ? ` (liquidación final: ${money(ret.finalSettlementAmount)})` : ''}.{' '}
          <button type="button" className={styles.textLink} onClick={() => navigate(`/devoluciones/${id}/cierre`, { state: context })}>
            Ir al cierre
          </button>
        </p>
      )}

      {!actionable && !alreadyResolved && (
        <p className={`${styles.banner} ${styles.banner_info}`}>
          La garantía se resuelve después del resultado de la inspección.{' '}
          <button type="button" className={styles.textLink} onClick={() => navigate(`/devoluciones/${id}/resultado`, { state: context })}>
            Ir a Resultado
          </button>
        </p>
      )}

      {rentalError && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
          No pudimos leer la garantía del alquiler de origen. Intenta de nuevo en unos segundos.
        </p>
      )}

      {noDeposit && (
        <p className={`${styles.banner} ${styles.banner_info}`} role="status" data-testid="no-deposit-banner">
          Sin garantía (conductor de la empresa). No hay garantía que liberar ni devolver; los cargos por daños o
          paralización, si los hay, se cobran aparte.
        </p>
      )}

      {actionable && !noDeposit && depositAmount === null && !rentalError && rental && (
        <p className={`${styles.banner} ${styles.banner_warning}`}>El alquiler de origen no tiene garantía registrada.</p>
      )}

      {depositAmount !== null && (
        <section className={styles.summaryCard} aria-label="Resumen de garantía">
          <table className={styles.amountTable}>
            <tbody>
              <tr>
                <td>Garantía total</td>
                <td>{money(depositAmount)}</td>
              </tr>
              {baseDamageCharges > 0 && (
                <tr>
                  <td>Descuentos (daños y paralización)</td>
                  <td>− {money(baseDamageCharges)}</td>
                </tr>
              )}
              {lateChargeAmount > 0 && (
                <tr>
                  <td>Cargo por retraso</td>
                  <td>− {money(lateChargeAmount)}</td>
                </tr>
              )}
              {fuelPenaltyAmount > 0 && (
                <tr>
                  <td>Penalización por combustible faltante{ret.fuelPenalty ? '' : ' (por líneas del RNC)'}</td>
                  <td>− {money(fuelPenaltyAmount)}</td>
                </tr>
              )}
              {manualDeductionsAmount > 0 && (
                <tr>
                  <td>Descuentos manuales (limpieza, llanta, otros)</td>
                  <td>− {money(manualDeductionsAmount)}</td>
                </tr>
              )}
              {requiredCharges === 0 && (
                <tr>
                  <td>Sin descuentos — sin daños encontrados</td>
                  <td>S/ 0.00</td>
                </tr>
              )}
              <tr>
                <td>
                  {depositSettled && rental?.deposit?.status === 'RETAINED'
                    ? 'Total retención (garantía retenida íntegra por falta grave)'
                    : 'Total retención'}
                </td>
                <td>− {money(retained)}</td>
              </tr>
              {extraToCollect > 0 && (
                <tr>
                  <td>Saldo adicional a cobrar al cliente (excede la garantía)</td>
                  <td>{money(extraToCollect)}</td>
                </tr>
              )}
            </tbody>
          </table>
          {depositSettled && (
            <p className={styles.summaryLine} role="status" data-testid="deposit-settled-notice">
              La garantía de este alquiler ya fue liquidada ({rental?.deposit?.status === 'RETAINED' ? 'retenida, p. ej. por una falta grave de ampliación' : 'estado ' + rental?.deposit?.status}): no hay monto a devolver. El cierre continúa sin mover la garantía.
            </p>
          )}
          <p className={styles.summaryLine}>Monto a devolver</p>
          <p className={styles.bigAmount} aria-live="polite">
            {money(refund)}
          </p>
          {grave ? (
            <p className={styles.summaryLine}>Daño grave: el plazo normal de 24 h no aplica y el vehículo queda inmovilizado.</p>
          ) : remaining !== null ? (
            <p className={styles.summaryLine}>
              {remaining > 0
                ? `${remaining}h restantes del plazo de ${GUARANTEE_WINDOW_HOURS}h`
                : `Plazo de ${GUARANTEE_WINDOW_HOURS}h cumplido: libera la garantía de inmediato`}
            </p>
          ) : null}
        </section>
      )}

      {(returnedFuelLines !== null || ret.fuelLevelAtReturn) && (
        <p className={styles.summaryLine}>
          Combustible al recibir:{' '}
          {returnedFuelLines !== null
            ? `${returnedFuelLines}${ret.fuelMaxLines != null ? `/${ret.fuelMaxLines}` : ''} líneas según el RNC`
            : ret.fuelLevelAtReturn
              ? FUEL_LEVEL_LABELS[ret.fuelLevelAtReturn]
              : ''}
          {fuelPenaltyAmount > 0
            ? noDeposit
              ? ` (Sin garantía: la multa de ${money(fuelPenaltyAmount)} se cobra aparte.)`
              : ' (la multa por líneas faltantes del RNC ya está incluida en el monto retenido).'
            : ret.vehicleFuelPenaltyPerLine
              ? autoFuelPenalty === null
                ? ' (la multa por líneas no se pudo calcular: falta la lectura del RNC de la entrega o de la devolución).'
                : ' (sin multa por combustible: no hay líneas faltantes).'
              : ' (el vehículo no tiene precio por línea en Flota: la multa no se calculó; defínelo en Flota).'}
        </p>
      )}

      <DamageLog
        damages={damages}
        charges={charges}
        zoneNames={Object.fromEntries(tariff.items.map((t) => [t.code, t.name]))}
      />

      {actionable && pendingAmount > 0 && (
        <p className={`${styles.banner} ${styles.banner_warning}`} role="status">
          Hay {pendingAmount} daño(s) técnico(s) sin monto del informe de Motrix: siguen abiertos y bloquean la liberación
          hasta registrar su monto.
        </p>
      )}

      {actionable && noRecordedDamages && !noDeposit && (
        <>
          <p className={`${styles.banner} ${styles.banner_warning}`}>
            El expediente no tiene daños valorados. Si corresponde retener algo, ingresa manualmente el monto.
          </p>
          <label className={styles.fieldLabel}>
            Monto a retener (S/)
            <NumericInput
              decimal
              maxDecimals={2}
              min={0}
              className={styles.input}
              value={retainedInput ?? String(computedRetained)}
              onValueChange={setRetainedInput}
            />
          </label>
        </>
      )}

      {!can('CLOSE_FINANCIAL') && actionable && (
        <p className={styles.blockedNotice}>Solo Finanzas, Administración o Gerencia pueden resolver la garantía.</p>
      )}

      {confirmOpen && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="guarantee-confirm-title">
          <div className={styles.modalCard}>
            <p id="guarantee-confirm-title" className={styles.modalTitle}>
              {guaranteeResolution === 'SIN_GARANTIA'
                ? 'Continuar al cierre'
                : guaranteeResolution === 'RETENER_TODO'
                  ? 'Confirmar retención de garantía'
                  : 'Confirmar liberación de garantía'}
            </p>
            {guaranteeResolution === 'SIN_GARANTIA' ? (
              <p className={styles.summaryLine}>Sin garantía (conductor de la empresa): se continúa al cierre sin montos de garantía.</p>
            ) : depositSettled ? (
              <p className={styles.summaryLine}>La garantía ya estaba liquidada: se continúa al cierre sin devolver dinero al cliente.</p>
            ) : guaranteeResolution === 'RETENER_TODO' ? (
              <p className={styles.summaryLine}>
                Se retendrán <strong>{money(retained)}</strong> y se devolverán <strong>{money(0)}</strong>.
                {pendingBalanceForDialog > 0
                  ? ` El cliente queda con un saldo pendiente de ${money(pendingBalanceForDialog)}.`
                  : ''}
              </p>
            ) : (
              <p className={styles.summaryLine}>
                Se devolverán <strong>{money(refund)}</strong> al cliente
                {retained > 0 ? ` y se retendrán ${money(retained)}` : ''}. Esta acción es irreversible.
              </p>
            )}
            <div className={styles.modalActions}>
              <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={handleConfirm} loading={busy} disabled={busy}>
                {guaranteeResolution === 'SIN_GARANTIA' || depositSettled
                  ? 'Continuar'
                  : guaranteeResolution === 'RETENER_TODO'
                    ? 'Confirmar retención'
                    : `Confirmar ${money(refund)}`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ReturnFlowShell>
  );
}
