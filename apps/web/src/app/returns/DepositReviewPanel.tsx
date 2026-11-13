import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../design-system';
import {
  completeDepositReview,
  getDepositReview,
  registerManualDeduction,
  type DepositReview,
  type ManualCheckAnswerInput,
  type ManualDeductionType,
  type ReturnResponse,
} from './returns-client';
import type { ManualCheckKey } from './returns-types';
import { describeReturnError, isStaleReturnError } from './return-errors';
import { formatPen } from './return-financial';
import { formatLimaDateTime } from '../shared/lima-time';
import { useReturnPermissions } from './return-permissions';
import type { ReturnsWorkContext } from './useWorkContextForReturns';
import styles from './ReturnForms.module.css';

interface Props {
  ret: ReturnResponse;
  context: ReturnsWorkContext | null;
  getIdToken: () => Promise<string>;
  reload: () => Promise<void>;
  /** Informa a la pantalla de garantía el estado vigente de la revisión (para bloquear/permitir la liberación y sumar descuentos). */
  onReviewChange?: (review: DepositReview | null) => void;
}

const AUTOMATIC_LABELS: Array<{ key: keyof Omit<DepositReview['automaticChecks'], 'allPassed' | 'details'>; label: string; notes: string }> = [
  { key: 'receptionComplete', label: 'Recepción física completa', notes: 'receptionNotes' },
  { key: 'receiptsValidated', label: 'Comprobantes de alquiler y garantía validados', notes: 'receiptsNotes' },
  { key: 'evidenceComplete', label: 'Evidencia de devolución completa', notes: 'evidenceNotes' },
  { key: 'noOpenIncidents', label: 'Sin incidencias abiertas', notes: 'incidentsNotes' },
  { key: 'damagesResolved', label: 'Daños resueltos', notes: 'damagesNotes' },
];

/** Cada punto manual de limpieza/llanta/otros se respalda con una deducción registrada de este tipo (BR-DEV-GAR-006). */
const DEDUCTION_FOR_CHECK: Partial<Record<ManualCheckKey, ManualDeductionType>> = {
  CLEANING: 'LIMPIEZA',
  TIRE: 'LLANTA',
  OTHER: 'OTROS',
};

const DEDUCTION_LABELS: Record<ManualDeductionType, string> = {
  LIMPIEZA: 'Limpieza',
  LLANTA: 'Llanta',
  OTROS: 'Otros',
};

type Answer = 'APPLIES' | 'NOT_APPLIES' | null;
const MANUAL_KEYS: ManualCheckKey[] = ['FUEL', 'LATE_RETURN', 'CLEANING', 'TIRE', 'OTHER'];

/**
 * REQ-VR-13 / BR-DEV-GAR-003..008 - Revisión previa de la garantía: puntos automáticos, puntos manuales (combustible,
 * retraso, limpieza, llanta, otros), descuentos manuales y plazo de 24 h. La garantía no se resuelve hasta que la revisión
 * está completada y conforme.
 */
export function DepositReviewPanel({ ret, context, getIdToken, reload, onReviewChange }: Props) {
  const { can } = useReturnPermissions();
  const [review, setReview] = useState<DepositReview | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [answers, setAnswers] = useState<Record<ManualCheckKey, Answer>>({
    FUEL: null,
    LATE_RETURN: null,
    CLEANING: null,
    TIRE: null,
    OTHER: null,
  });
  const [dedType, setDedType] = useState<ManualDeductionType>('LIMPIEZA');
  const [dedAmount, setDedAmount] = useState('');
  const [dedReason, setDedReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Puntos manuales que el usuario ya tocó: un refresco del servidor (p. ej. tras registrar un descuento) no debe pisar sus respuestas.
  const touched = useRef<Set<ManualCheckKey>>(new Set());
  // Descarta respuestas de consultas viejas que lleguen fuera de orden.
  const requestSeq = useRef(0);

  const companyId = context?.companyId;
  const branchId = context?.branchId;

  const refresh = useCallback(async () => {
    if (!companyId || !branchId) return;
    const seq = ++requestSeq.current;
    try {
      const idToken = await getIdToken();
      const result = await getDepositReview(idToken, ret.id, companyId, branchId);
      if (seq !== requestSeq.current) return;
      setReview(result);
      setLoadError(false);
      // Una revisión ya registrada manda sobre lo local; si no, se conservan las respuestas que el usuario va marcando.
      if (result.reviewed) touched.current.clear();
      setAnswers((prev) => {
        const next = { ...prev };
        for (const key of MANUAL_KEYS) {
          if (!touched.current.has(key)) next[key] = statusToAnswer(result, key);
        }
        return next;
      });
      onReviewChange?.(result);
    } catch {
      if (seq !== requestSeq.current) return;
      setLoadError(true);
      onReviewChange?.(null);
    }
    // onReviewChange es estable en la pantalla; no debe re-disparar la consulta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, branchId, getIdToken, ret.id, ret.version, ret.fuelPenalty?.amount, ret.manualLateCharge?.amount]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const closed = ret.status === 'CERRADA' || ret.status === 'CANCELADA' || ret.status === 'CIERRE_FINANCIERO';
  const canReview = can('REVIEW_DEPOSIT_RELEASE') && !closed;
  const canDeduct = can('CLOSE_FINANCIAL') && !closed;

  if (loadError) {
    return (
      <p className={`${styles.banner} ${styles.banner_error}`} role="alert" data-testid="deposit-review-load-error">
        No pudimos leer la revisión previa de la garantía. Intenta de nuevo en unos segundos.
      </p>
    );
  }
  if (!review) return null;
  if (!review.depositRequired) return null;

  const deductions = review.manualDeductions;
  const deductionTypesRegistered = new Set(deductions.map((d) => d.type));
  const allAnswered = Object.values(answers).every((a) => a !== null);
  const automaticOk = review.automaticChecks.allPassed;

  const dedAmountNum = Number(dedAmount);
  const dedAmountValid =
    dedAmount.trim() !== '' && Number.isFinite(dedAmountNum) && dedAmountNum > 0 && Math.round(dedAmountNum * 100) / 100 === dedAmountNum;
  const dedReasonValid = dedReason.trim().length >= 3;

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(describeReturnError(err, fallback));
      if (isStaleReturnError(err)) await reload();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddDeduction() {
    if (!companyId || !branchId || !dedAmountValid || !dedReasonValid) return;
    await run(async () => {
      const idToken = await getIdToken();
      await registerManualDeduction(idToken, ret.id, companyId, branchId, ret.version, {
        type: dedType,
        amount: dedAmountNum,
        reason: dedReason.trim(),
      });
      setDedAmount('');
      setDedReason('');
      await reload();
      await refresh();
    }, 'No pudimos registrar el descuento. Intenta de nuevo.');
  }

  async function handleComplete() {
    if (!companyId || !branchId || !review) return;
    const manualAnswers: ManualCheckAnswerInput[] = (Object.keys(answers) as ManualCheckKey[]).map((key) => {
      const applies = answers[key] === 'APPLIES';
      const check = review.manualChecks.find((c) => c.checkKey === key);
      const registered = key === 'FUEL' ? review.fuelPenaltyAmount : key === 'LATE_RETURN' ? review.manualLateChargeAmount : null;
      return { checkKey: key, applies, amount: applies ? (registered ?? check?.amount ?? null) : null, reason: check?.reason ?? null };
    });
    await run(async () => {
      const idToken = await getIdToken();
      await completeDepositReview(idToken, ret.id, companyId, branchId, ret.version, manualAnswers);
      touched.current.clear();
      await reload();
      await refresh();
    }, 'No pudimos completar la revisión. Intenta de nuevo.');
  }

  const setAnswer = (key: ManualCheckKey, value: Answer) => {
    touched.current.add(key);
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <section className={styles.lateChargePanel} aria-label="Revisión previa de garantía" data-testid="deposit-review-panel">
      <h2 className={styles.lateChargeHeading}>Revisión previa de garantía (REQ-VR-13)</h2>

      <p className={styles.summaryLine}>
        Garantía depositada: <strong>{formatPen(review.depositedAmount)}</strong>
        {review.contractDepositAmount !== review.depositedAmount ? ` (pactada en contrato: ${formatPen(review.contractDepositAmount)})` : ''}
      </p>
      {review.depositShortfall > 0 && (
        <p className={`${styles.banner} ${styles.banner_warning}`} role="status" data-testid="deposit-shortfall">
          La garantía depositada es menor que la pactada: faltan {formatPen(review.depositShortfall)}. El reembolso nunca supera lo
          depositado.
        </p>
      )}
      {review.remainingHours != null && !review.reviewed && (
        <p className={styles.summaryLine} data-testid="deposit-review-deadline">
          {review.remainingHours > 0
            ? `Plazo para resolver la garantía: ${Math.ceil(review.remainingHours)} h restantes de 24 h naturales.`
            : 'El plazo de 24 h para resolver la garantía ya venció: resuélvela de inmediato.'}
        </p>
      )}

      <h3 className={styles.summaryLine}>Puntos automáticos</h3>
      <ul data-testid="deposit-automatic-checks" style={{ margin: '0 0 0.75rem 1.25rem' }}>
        {AUTOMATIC_LABELS.map(({ key, label, notes }) => {
          const ok = review.automaticChecks[key];
          const note = (review.automaticChecks.details as Record<string, string | null | undefined> | undefined)?.[notes];
          return (
            <li key={key} data-testid={`auto-${key}`} data-ok={ok}>
              {ok ? '✓' : '✗'} {label}
              {!ok && note ? ` — ${note}` : ''}
            </li>
          );
        })}
      </ul>

      <h3 className={styles.summaryLine}>Puntos manuales</h3>
      <div data-testid="deposit-manual-checks">
        {review.manualChecks.map((check) => {
          const requiredType = DEDUCTION_FOR_CHECK[check.checkKey];
          const hasDeduction = requiredType ? deductionTypesRegistered.has(requiredType) : true;
          const autoAmount =
            check.checkKey === 'FUEL' ? review.fuelPenaltyAmount : check.checkKey === 'LATE_RETURN' ? review.manualLateChargeAmount : null;
          return (
            <fieldset key={check.checkKey} disabled={!canReview || busy} style={{ border: 'none', padding: 0, marginBottom: '0.5rem' }}>
              <legend className={styles.summaryLine}>
                {check.label}
                {autoAmount ? ` — registrado: ${formatPen(autoAmount)}` : ''}
              </legend>
              <label style={{ marginRight: '1rem' }}>
                <input
                  type="radio"
                  name={`manual-${check.checkKey}`}
                  checked={answers[check.checkKey] === 'APPLIES'}
                  onChange={() => setAnswer(check.checkKey, 'APPLIES')}
                  data-testid={`manual-${check.checkKey}-applies`}
                />{' '}
                Aplica
              </label>
              <label>
                <input
                  type="radio"
                  name={`manual-${check.checkKey}`}
                  checked={answers[check.checkKey] === 'NOT_APPLIES'}
                  onChange={() => setAnswer(check.checkKey, 'NOT_APPLIES')}
                  data-testid={`manual-${check.checkKey}-not-applies`}
                />{' '}
                No aplica
              </label>
              {answers[check.checkKey] === 'APPLIES' && requiredType && !hasDeduction && (
                <p className={`${styles.banner} ${styles.banner_warning}`} role="status">
                  Registra el descuento de {DEDUCTION_LABELS[requiredType].toLowerCase()} (monto y motivo) antes de completar la revisión.
                </p>
              )}
            </fieldset>
          );
        })}
      </div>

      <h3 className={styles.summaryLine}>Descuentos manuales</h3>
      {deductions.length === 0 ? (
        <p className={styles.summaryLine} data-testid="deposit-no-deductions">
          Sin descuentos manuales registrados.
        </p>
      ) : (
        <ul data-testid="deposit-deductions" style={{ margin: '0 0 0.75rem 1.25rem' }}>
          {deductions.map((d) => (
            <li key={d.id}>
              {DEDUCTION_LABELS[d.type]}: <strong>− {formatPen(d.amount)}</strong> — {d.reason}
            </li>
          ))}
        </ul>
      )}

      {canDeduct && (
        <div data-testid="deposit-deduction-form">
          <label className={styles.fieldLabel}>
            Concepto
            <select className={styles.input} value={dedType} onChange={(e) => setDedType(e.target.value as ManualDeductionType)} disabled={busy}>
              {(Object.keys(DEDUCTION_LABELS) as ManualDeductionType[]).map((t) => (
                <option key={t} value={t}>
                  {DEDUCTION_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.fieldLabel}>
            Monto (S/)
            <input
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              className={styles.input}
              value={dedAmount}
              onChange={(e) => setDedAmount(e.target.value)}
              disabled={busy}
              data-testid="deduction-amount"
            />
          </label>
          <label className={styles.fieldLabel}>
            Motivo (mínimo 3 caracteres)
            <input
              type="text"
              className={styles.input}
              value={dedReason}
              onChange={(e) => setDedReason(e.target.value)}
              disabled={busy}
              data-testid="deduction-reason"
            />
          </label>
          <Button type="button" variant="secondary" size="sm" onClick={handleAddDeduction} disabled={busy || !dedAmountValid || !dedReasonValid}>
            Registrar descuento
          </Button>
        </div>
      )}

      {error && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert" data-testid="deposit-review-error">
          {error}
        </p>
      )}

      {review.reviewed ? (
        <p className={`${styles.banner} ${review.canRelease ? styles.banner_success : styles.banner_warning}`} role="status" data-testid="deposit-review-status">
          Revisión completada
          {review.reviewerName ? ` por ${review.reviewerName}` : ''}
          {review.reviewedAt ? ` el ${formatLimaDateTime(review.reviewedAt)}` : ''}.{' '}
          {review.canRelease
            ? 'Todos los puntos están conformes: la garantía puede resolverse.'
            : 'Hay puntos que dejaron de estar conformes: corrígelos y vuelve a completar la revisión.'}
        </p>
      ) : (
        <p className={`${styles.banner} ${styles.banner_info}`} role="status" data-testid="deposit-review-status">
          Revisión pendiente: la garantía no se puede resolver hasta completarla.
        </p>
      )}

      {canReview && (!review.reviewed || !review.canRelease) && (
        <div>
          <Button type="button" onClick={handleComplete} loading={busy} disabled={busy || !allAnswered || !automaticOk} data-testid="complete-deposit-review">
            {review.reviewed ? 'Volver a completar la revisión' : 'Completar revisión previa'}
          </Button>
          {!automaticOk && <p className={styles.summaryLine}>Resuelve primero los puntos automáticos pendientes.</p>}
          {automaticOk && !allAnswered && <p className={styles.summaryLine}>Responde todos los puntos manuales para completar la revisión.</p>}
        </div>
      )}
      {!can('REVIEW_DEPOSIT_RELEASE') && !closed && (
        <p className={styles.blockedNotice}>Solo los roles con permiso de revisión de garantía pueden completarla.</p>
      )}
    </section>
  );
}

function statusToAnswer(review: DepositReview, key: ManualCheckKey): Answer {
  const status = review.manualChecks.find((c) => c.checkKey === key)?.status;
  return status === 'APPLIES' ? 'APPLIES' : status === 'NOT_APPLIES' ? 'NOT_APPLIES' : null;
}
