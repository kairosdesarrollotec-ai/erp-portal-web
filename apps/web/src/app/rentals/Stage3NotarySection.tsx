import { Button } from '../../design-system';
import { NOTARY_RESULT_LABELS, RENTAL_STATUS_LABELS } from './rental-status';
import type { NotaryEvaluationResponse, RentalResponse } from './rentals-client';
import { Stage3IdentityFields } from './Stage3IdentityFields';
import { Stage3AttachmentSection } from './Stage3AttachmentSection';
import { Stage3ResponsibilityDocument } from './Stage3ResponsibilityDocument';
import { Stage3NotaryScheduleBlock, type NotaryScheduleControls } from './Stage3NotaryScheduleBlock';
import { canUploadStep3 } from './stage3-attachments';
import {
  IDENTITY_ATTACHMENT_ZONE,
  IDENTITY_MODE_LABELS,
  isIdentityDataReady,
  isReniecProhibitedVehicle,
  type IdentityDraft,
} from './stage3-reniec';
import type { Stage3Attachments } from './useStage3Attachments';
import styles from './RentalStageForms.module.css';

/** DEC-ALQ-THIRDPATH-001 / BR-ALQ-004: explicaciones de resultados de matriz. */
const NOTARY_RESULT_EXPLANATIONS: Record<string, string> = {
  MANDATORY: 'Vehículo de alto riesgo: el trámite notarial es obligatorio y no admite excepción.',
  NOTARY_STANDARD:
    'La notaría atiende en la fecha y hora elegidas: se hace el trámite notarial con la garantía estándar de Flota. Ser cliente nuevo no duplica la garantía.',
  DOUBLE_DEPOSIT:
    'El horario del cliente no coincide con el de la notaría: el alquiler sin notaría exige el doble de la garantía estándar, verificación RENIEC, documento de responsabilidad firmado y la autorización de Gerencia.',
  THIRD_PATH_ELIGIBLE:
    'Cliente antiguo con verificación de identidad favorable (biométrica o RENIEC) y vehículo de menor costo: puede firmar el documento de responsabilidad en lugar de ir a notaría, sin duplicar la garantía. Requiere la aprobación de Gerencia.',
  MANUAL_REVIEW:
    'Cliente antiguo sin verificación biométrica registrada: la matriz no es determinista. Gerencia decide; si verificas la biometría puedes volver a evaluar.',
};

interface Stage3NotarySectionProps {
  rental: RentalResponse;
  /** C2 (10-dic-2026): alquiler con conductor de la empresa (sin garantía); oculta textos de doble depósito. */
  noDeposit?: boolean;
  evaluating: boolean;
  evaluation: NotaryEvaluationResponse | null;
  needsException: boolean;
  identity: IdentityDraft;
  onIdentityChange: (val: IdentityDraft) => void;
  attachments: Stage3Attachments;
  canApproveNotaryException: boolean;
  justification: string;
  busy: boolean;
  onEvaluate: () => void;
  onJustificationChange: (val: string) => void;
  onApproveException: () => void;
  /** Bloque F4 (15-dic-2026): horario de la notaría y fecha/hora de atención. Opcional para no romper usos previos. */
  notarySchedule?: NotaryScheduleControls;
  /** Error del servidor al evaluar la notaría; se muestra junto al botón para que no pase desapercibido. */
  evaluateError?: string | null;
  /** Datos para subir el documento de responsabilidad firmado (tercera vía / doble garantía). */
  responsibilityDoc?: { companyId?: string; branchId?: string; getIdToken: () => Promise<string> };
}

export function Stage3NotarySection({
  rental,
  noDeposit = rental.depositRequired === false,
  evaluating,
  evaluation,
  needsException,
  identity,
  onIdentityChange,
  attachments,
  canApproveNotaryException,
  justification,
  busy,
  onEvaluate,
  onJustificationChange,
  onApproveException,
  notarySchedule,
  evaluateError = null,
  responsibilityDoc,
}: Stage3NotarySectionProps) {
  const reniecBlocked = isReniecProhibitedVehicle(rental.vehicleModel);
  // La zona del adjunto sigue a la modalidad evaluada; antes de evaluar, a la elegida en pantalla.
  const attachmentZone = IDENTITY_ATTACHMENT_ZONE[evaluation?.identityMode ?? identity.mode];
  const attachmentMissing = attachments.isMissing(IDENTITY_ATTACHMENT_ZONE[identity.mode]);
  // Con la notaría cerrada y un vehículo no prohibido, la modalidad «con notaría» no corresponde: se reprograma o se pide doble garantía (RENIEC).
  const notaryClosedBlocksEvaluation = Boolean(
    notarySchedule?.closed && !notarySchedule.vehicleProhibited && identity.mode === 'NOTARY',
  );
  const canEvaluate =
    isIdentityDataReady(identity, canApproveNotaryException) && !attachmentMissing && !notaryClosedBlocksEvaluation;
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
        {evaluation && (() => {
          // C2 (10-dic-2026): sin garantía (conductor de la empresa) no mostrar «Doble depósito de garantía».
          const hideDoubleDeposit = noDeposit && evaluation.result === 'DOUBLE_DEPOSIT';
          const badgeLabel = hideDoubleDeposit
            ? 'Sin garantía (conductor de la empresa)'
            : (NOTARY_RESULT_LABELS[evaluation.result] ?? evaluation.result);
          const explanationText = hideDoubleDeposit
            ? 'Con conductor de la empresa no aplica garantía ni doble depósito.'
            : NOTARY_RESULT_EXPLANATIONS[evaluation.result];
          const reasonText =
            hideDoubleDeposit && /doble\s+dep[oó]sito|garant[ií]a/i.test(evaluation.reason ?? '')
              ? 'Alquiler con conductor de la empresa: no se exige garantía.'
              : evaluation.reason;
          return (
          <>
            <span className={styles.statusBadge}>{badgeLabel}</span>
            <p className={styles.summaryLine}>{reasonText}</p>
            {explanationText && (
              <p className={styles.fieldHint} data-testid="notary-explanation">
                {explanationText}
              </p>
            )}
            {evaluation.previousRentalsCount != null && (
              <p className={styles.fieldHint} data-testid="notary-previous-rentals">
                Alquileres previos cerrados del cliente: {evaluation.previousRentalsCount}
                {evaluation.previousRentalsCount > 2 ? ' (cliente antiguo)' : ' (cliente nuevo: la tercera vía requiere más de 2)'}.
              </p>
            )}
            {evaluation.biometricVerified && (
              <p className={styles.fieldHint} data-testid="notary-biometric">
                Verificación biométrica favorable registrada{evaluation.biometricVerifiedBy ? ' por el personal' : ''}.
              </p>
            )}
            {evaluation.identityMode && (
              <p className={styles.fieldHint} data-testid="notary-identity-mode">
                Modalidad de verificación: {IDENTITY_MODE_LABELS[evaluation.identityMode]}.
              </p>
            )}
            {needsException && !evaluation.approvedBy && (
              <p className={styles.blockedNotice} role="status" data-testid="notary-pending-approval">
                Pendiente de aprobación de Gerencia para continuar.
              </p>
            )}
          </>
          );
        })()}
        {(!evaluation || (needsException && !evaluation.approvedBy)) && (
          <div data-testid="notary-evaluate-step">
            {notarySchedule && <Stage3NotaryScheduleBlock controls={notarySchedule} />}
            <Stage3IdentityFields
              identity={identity}
              onChange={onIdentityChange}
              disabled={evaluating}
              reniecBlocked={reniecBlocked}
              canApproveNotaryException={canApproveNotaryException}
              reniecRecordAttached={!attachmentMissing}
            />
            <div className={styles.modalActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={styles.retryButton}
                onClick={onEvaluate}
                disabled={evaluating || !canEvaluate || rental.status !== 'NOTARY_EVALUATION'}
                loading={evaluating}
              >
                {evaluating ? 'Guardando…' : evaluation ? 'Volver a evaluar' : 'Evaluar notaría'}
              </Button>
              {evaluateError && (
                <p className={styles.alertRed} role="alert" data-testid="notary-evaluate-error">
                  {evaluateError}
                </p>
              )}
              {rental.status !== 'NOTARY_EVALUATION' && (
                <span className={styles.fieldHint} data-testid="notary-not-applicable">
                  La evaluación notarial ya no corresponde en esta etapa del alquiler ({RENTAL_STATUS_LABELS[rental.status] ?? rental.status}).
                </span>
              )}
            </div>
          </div>
        )}
        {notaryClosedBlocksEvaluation && (
          <p className={styles.alertRed} data-testid="notary-closed-blocks-evaluation">
            La notaría no atiende en el horario elegido: reprograma la atención o solicita la doble garantía (modalidad RENIEC) para poder evaluar.
          </p>
        )}
        {attachmentMissing && (
          <p className={styles.fieldHint} data-testid="stage3-attachment-required">
            El adjunto de la modalidad elegida es obligatorio para evaluar.
          </p>
        )}
        <Stage3AttachmentSection
          zone={attachmentZone}
          attachments={attachments}
          canUpload={canUploadStep3(rental.status)}
        />
        {responsibilityDoc &&
          (identity.mode === 'RENIEC' ||
            evaluation?.result === 'THIRD_PATH_ELIGIBLE' ||
            evaluation?.result === 'DOUBLE_DEPOSIT') && (
            <Stage3ResponsibilityDocument
              rentalId={rental.id}
              companyId={responsibilityDoc.companyId}
              branchId={responsibilityDoc.branchId}
              getIdToken={responsibilityDoc.getIdToken}
              canUpload={canUploadStep3(rental.status)}
            />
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
