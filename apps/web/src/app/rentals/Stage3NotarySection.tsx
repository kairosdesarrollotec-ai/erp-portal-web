import { Button } from '../../design-system';
import { NOTARY_RESULT_LABELS, RENTAL_STATUS_LABELS } from './rental-status';
import type { NotaryEvaluationResponse, RentalResponse } from './rentals-client';
import { isReniecOk, RENIEC_EXCEPTION_MIN_REASON, type ReniecVerification } from './stage3-reniec';
import styles from './RentalStageForms.module.css';

/** DEC-ALQ-THIRDPATH-001 / BR-ALQ-004: explicaciones de resultados de matriz. */
const NOTARY_RESULT_EXPLANATIONS: Record<string, string> = {
  MANDATORY: 'Vehículo de alto riesgo: el trámite notarial es obligatorio y no admite excepción.',
  DOUBLE_DEPOSIT:
    'No aplica la tercera vía: se exige el doble de la garantía base del vehículo (cliente con 2 o menos alquileres previos, o vehículo que no es de menor costo).',
  THIRD_PATH_ELIGIBLE:
    'Cliente antiguo con biometría favorable y vehículo de menor costo: puede firmar el documento de responsabilidad en lugar de ir a notaría, sin duplicar la garantía. Requiere la aprobación de Gerencia.',
  MANUAL_REVIEW:
    'Cliente antiguo sin verificación biométrica registrada: la matriz no es determinista. Gerencia decide; si verificas la biometría puedes volver a evaluar.',
};

interface Stage3NotarySectionProps {
  rental: RentalResponse;
  evaluating: boolean;
  evaluation: NotaryEvaluationResponse | null;
  needsException: boolean;
  biometricVerified: boolean;
  reniec: ReniecVerification;
  onReniecChange: (val: ReniecVerification) => void;
  canApproveNotaryException: boolean;
  justification: string;
  busy: boolean;
  onBiometricChange: (val: boolean) => void;
  onEvaluate: () => void;
  onJustificationChange: (val: string) => void;
  onApproveException: () => void;
}

export function Stage3NotarySection({
  rental,
  evaluating,
  evaluation,
  needsException,
  biometricVerified,
  reniec,
  onReniecChange,
  canApproveNotaryException,
  justification,
  busy,
  onBiometricChange,
  onEvaluate,
  onJustificationChange,
  onApproveException,
}: Stage3NotarySectionProps) {
  const reniecOk = isReniecOk(reniec, canApproveNotaryException);
  return (
    <>
      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>Evaluación notarial</p>
        {evaluating && <p className={styles.statusText}>Evaluando matriz notarial…</p>}
        {rental.vehicleThirdPathEligible && (
          <p className={styles.fieldHint} data-testid="vehicle-third-path-flag">
            Este vehículo está marcado por Gerencia como elegible para la tercera vía.
          </p>
        )}
        {evaluation && (
          <>
            <span className={styles.statusBadge}>{NOTARY_RESULT_LABELS[evaluation.result] ?? evaluation.result}</span>
            <p className={styles.summaryLine}>{evaluation.reason}</p>
            {NOTARY_RESULT_EXPLANATIONS[evaluation.result] && (
              <p className={styles.fieldHint} data-testid="notary-explanation">
                {NOTARY_RESULT_EXPLANATIONS[evaluation.result]}
              </p>
            )}
            {evaluation.previousRentalsCount != null && (
              <p className={styles.fieldHint} data-testid="notary-previous-rentals">
                Alquileres previos cerrados del cliente: {evaluation.previousRentalsCount}
                {evaluation.previousRentalsCount > 2 ? ' (cliente antiguo)' : ' (cliente nuevo: se necesitan más de 2)'}.
              </p>
            )}
            {evaluation.biometricVerified && (
              <p className={styles.fieldHint} data-testid="notary-biometric">
                Verificación biométrica favorable registrada{evaluation.biometricVerifiedBy ? ' por el personal' : ''}.
              </p>
            )}
            {needsException && !evaluation.approvedBy && (
              <p className={styles.blockedNotice} role="status" data-testid="notary-pending-approval">
                Pendiente de aprobación de Gerencia para continuar.
              </p>
            )}
          </>
        )}
        {(!evaluation || (needsException && !evaluation.approvedBy)) && (
          <div data-testid="notary-evaluate-step">
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={reniec.confirmed}
                disabled={evaluating}
                onChange={(e) => onReniecChange({ ...reniec, confirmed: e.target.checked })}
              />{' '}
              <span className={styles.keyText}>Consulta RENIEC verificada (datos del DNI)</span>
            </label>
            {canApproveNotaryException && !reniec.confirmed && (
              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={reniec.exception}
                  disabled={evaluating}
                  onChange={(e) => onReniecChange({ ...reniec, exception: e.target.checked })}
                />{' '}
                Excepción de Gerencia (solo RENIEC)
              </label>
            )}
            {canApproveNotaryException && !reniec.confirmed && reniec.exception && (
              <label className={styles.fieldLabel}>
                Motivo de la excepción (mín. {RENIEC_EXCEPTION_MIN_REASON} caracteres)
                <input
                  className={styles.input}
                  value={reniec.reason}
                  onChange={(e) => onReniecChange({ ...reniec, reason: e.target.value })}
                />
              </label>
            )}
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={biometricVerified}
                disabled={evaluating}
                onChange={(e) => onBiometricChange(e.target.checked)}
              />{' '}
              <span className={styles.keyText}>Verificación biométrica favorable</span>
            </label>
            <span className={`${styles.fieldHint} ${styles.keyText}`} data-testid="notary-biometric-warning">
              Marca solo si verificaste la biometría del cliente; queda registrada con tu usuario. Deben marcarse la biometría y RENIEC (o la excepción de Gerencia) antes de evaluar.
            </span>
            <div className={styles.modalActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={styles.retryButton}
                onClick={onEvaluate}
                disabled={evaluating || !biometricVerified || !reniecOk || rental.status !== 'NOTARY_EVALUATION'}
              >
                {evaluation ? 'Volver a evaluar' : 'Evaluar notaría'}
              </Button>
              {rental.status !== 'NOTARY_EVALUATION' && (
                <span className={styles.fieldHint} data-testid="notary-not-applicable">
                  La evaluación notarial ya no corresponde en esta etapa del alquiler ({RENTAL_STATUS_LABELS[rental.status] ?? rental.status}).
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {needsException && !evaluation?.approvedBy && (
        <fieldset className={styles.fieldset}>
          <legend>Excepción notarial</legend>
          <label className={styles.fieldLabel}>
            Motivo / justificación
            <textarea
              className={styles.textarea}
              value={justification}
              onChange={(e) => onJustificationChange(e.target.value)}
              rows={3}
            />
          </label>
          {canApproveNotaryException ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              className={styles.retryButton}
              onClick={onApproveException}
              disabled={busy}
            >
              Aprobar excepción
            </Button>
          ) : (
            <p className={styles.blockedNotice}>No tienes permiso para aprobar o rechazar esta excepción notarial.</p>
          )}
        </fieldset>
      )}
    </>
  );
}
