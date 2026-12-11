import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../design-system';
import { useRentalWizard } from './useRentalWizard';
import { RentalWizardShell } from './RentalWizardShell';
import { completeDelivery, listRentalEvidence } from './rentals-client';
import { describeRentalError } from './rental-errors';
import { loadChecklistDraft, clearChecklistDraft } from './rental-checklist-draft';
import { ALCOHOL_RESULT_LABELS, NOTARY_RESULT_LABELS, rentalStageForStatus, rentalWizardPathForStatus } from './rental-status';
import { ContractNumberPanel } from './ContractNumberPanel';
import { useContractNumbering } from './useContractNumbering';
import { contractNumberLabel, resolveContractMetadata } from './contract-numbering';
import { formatOtherEvidenceBreakdown, summarizeEvidence } from '../shared/evidence-summary';
import { computeGuaranteeBreakdown, formatPen } from './guarantee-breakdown';
import { formatRentalChargeBreakdown } from './rental-charge-breakdown';
import styles from './RentalStageForms.module.css';

/**
 * ENTREGA-05 / ALQ-09 - Confirmacion de entrega. Resumen de solo lectura de las 4
 * etapas anteriores con link "Editar" por seccion, y boton "Confirmar
 * entrega" que ejecuta complete-delivery (accion irreversible) con los
 * datos capturados en ENTREGA-04.
 */
export function Stage5ConfirmationScreen() {
  const { id, state, rental, context, getIdToken, setRental } = useRentalWizard();
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // REQ-VR-23: correlativo real del contrato (en vez de la referencia interna CONTRATO-<id>).
  const contractNumbering = useContractNumbering({ rentalId: id, context, getIdToken, enabled: !!rental?.contract });
  // D2 — sustituye useState/useCallback/useEffect (evita setState-in-effect warning)
  const { data: evidence = [] } = useQuery({
    queryKey: ['rental', id, 'evidence'] as const,
    queryFn: async () => {
      const idToken = await getIdToken();
      return listRentalEvidence(idToken, id, context!.companyId, context!.branchId);
    },
    enabled: !!context,
  });

  async function handleConfirm() {
    if (!rental || !context) return;
    setBusy(true);
    setError(null);
    try {
      const draft = loadChecklistDraft(id);
      const idToken = await getIdToken();
      const updated = await completeDelivery(
        idToken,
        id,
        context.companyId,
        context.branchId,
        rental.version,
        [draft.notes, draft.exceptionReason && `Excepción de tiempo: ${draft.exceptionReason}`]
          .filter(Boolean)
          .join(' | ') || undefined,
      );
      setRental(updated);
      clearChecklistDraft(id);
      setConfirmOpen(false);
      navigate('/alquileres', { state: context });
    } catch (err) {
      setError(describeRentalError(err, 'No pudimos confirmar la entrega. Intenta de nuevo.'));
    } finally {
      setBusy(false);
    }
  }

  // H-F1 (10-dic-2026): impedir acceso directo por URL a entrega-05 si el alquiler no alcanzó etapa 4 (contrato formalizado).
  const currentStage = rental ? rentalStageForStatus(rental.status) : null;
  const stageBlocked = currentStage !== null && currentStage < 4;
  useEffect(() => {
    if (!rental || !stageBlocked) return;
    navigate(rentalWizardPathForStatus(id, rental.status), {
      replace: true,
      state: {
        ...(context ?? {}),
        stageRedirectNotice: 'Completa primero las etapas anteriores antes de confirmar la entrega.',
      },
    });
  }, [rental, stageBlocked, id, context, navigate]);

  if (state === 'LOADING') return <p className={styles.statusText}>Cargando expediente…</p>;
  if (state === 'RECOVERABLE_ERROR' || state === 'NOT_FOUND' || !rental) {
    return <p className={styles.statusText}>No pudimos cargar el expediente. Intenta de nuevo.</p>;
  }
  if (stageBlocked) return <p className={styles.statusText}>Redirigiendo a la etapa actual…</p>;

  const contractMeta = rental.contract
    ? resolveContractMetadata(contractNumbering.entry, {
        contractNumber: rental.contract.contractNumber,
        contractStatus: rental.contract.contractStatus,
        contractPrintCount: rental.contract.contractPrintCount,
        contractLastPrintedAt: rental.contract.contractLastPrintedAt,
        contractVoidedAt: rental.contract.contractVoidedAt,
        contractVoidReason: rental.contract.contractVoidReason,
      })
    : null;
  const contractVoided = contractMeta?.contractStatus === 'VOIDED';
  // El API responde 422 CONTRACT_NUMBER_REQUIRED también cuando el contrato nunca se imprimió con número.
  const contractWithoutNumber = !!contractMeta && !contractVoided && !contractMeta.contractNumber;

  const draft = loadChecklistDraft(id);
  const evidenceSummary = summarizeEvidence({ evidence });
  const otherBreakdown = formatOtherEvidenceBreakdown(evidenceSummary.otherByType);

  return (
    <RentalWizardShell
      stage={5}
      title="Confirmación de entrega"
      onContinue={() => setConfirmOpen(true)}
      continueLabel="Confirmar entrega"
      continueDisabled={rental.alcoholTestResult !== 'FAVORABLE' || contractVoided || contractWithoutNumber}
      errorMessage={confirmOpen ? null : error}
      continueBusy={busy}
    >
      {rental.alcoholTestResult !== 'FAVORABLE' && (
        <p className={styles.blockedNotice} role="alert" data-testid="alcohol-required-notice">
          No se puede confirmar la entrega: el resultado del alcoholímetro debe estar registrado como favorable (etapa Validaciones).
        </p>
      )}

      {contractVoided && (
        <p className={styles.blockedNotice} role="alert" data-testid="contract-voided-notice">
          El contrato no tiene un número vigente. Emite un nuevo número para continuar.
        </p>
      )}

      {contractWithoutNumber && (
        <p className={styles.blockedNotice} role="alert" data-testid="contract-number-missing-notice">
          El contrato aún no tiene número. Usa «Imprimir contrato» en el bloque Garantía y contrato para asignarlo y poder confirmar la entrega.
        </p>
      )}

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>
          Cliente y documentos
          <a
            className={styles.editLink}
            href={`/alquileres/${id}/entrega-01`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/alquileres/${id}/entrega-01`, { state: context ?? undefined });
            }}
          >
            Editar
          </a>
        </p>
        <p className={styles.summaryLine}>
          {rental.customerName} ({rental.customerDocNumber})
        </p>
      </section>

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>
          Validaciones y alcoholímetro
          <a
            className={styles.editLink}
            href={`/alquileres/${id}/entrega-02`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/alquileres/${id}/entrega-02`, { state: context ?? undefined });
            }}
          >
            Editar
          </a>
        </p>
        <p className={styles.summaryLine}>Resultado: {rental.alcoholTestResult ? (ALCOHOL_RESULT_LABELS[rental.alcoholTestResult] ?? rental.alcoholTestResult) : 'pendiente'}</p>
      </section>

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>
          Garantía y contrato
          <a
            className={styles.editLink}
            href={`/alquileres/${id}/entrega-03`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/alquileres/${id}/entrega-03`, { state: context ?? undefined });
            }}
          >
            Editar
          </a>
        </p>
        <p className={styles.summaryLine}>
          Notaría:{' '}
          {rental.notaryEvaluation
            ? rental.depositRequired === false && rental.notaryEvaluation.result === 'DOUBLE_DEPOSIT'
              ? 'Sin garantía (conductor de la empresa)'
              : (NOTARY_RESULT_LABELS[rental.notaryEvaluation.result] ?? rental.notaryEvaluation.result)
            : 'sin evaluar'}{' '}
          · Contrato:{' '}
          {rental.contract ? contractNumberLabel(contractNumbering.entry, rental.contract.documentRef) : 'pendiente'} · Depósito:{' '}
          {rental.depositRequired === false
            ? 'sin garantía (conductor de la empresa)'
            : rental.deposit
              ? `${rental.deposit.originalAmount} ${rental.deposit.currency}`
              : 'pendiente'}
        </p>
        {rental.contract && (
          <ContractNumberPanel
            numbering={contractNumbering}
            metadata={{
              contractNumber: rental.contract.contractNumber,
              contractStatus: rental.contract.contractStatus,
              contractPrintCount: rental.contract.contractPrintCount,
              contractLastPrintedAt: rental.contract.contractLastPrintedAt,
              contractVoidedAt: rental.contract.contractVoidedAt,
              contractVoidReason: rental.contract.contractVoidReason,
            }}
          />
        )}
        {rental.depositRequired !== false && rental.deposit && (() => {
          // N2: garantía total, reserva aplicada y lo cobrado ahora (la reserva es el anticipo de la garantía).
          const b = computeGuaranteeBreakdown(parseFloat(rental.deposit.originalAmount), rental.reservationCredit ?? null, rental.deposit);
          return (
            <p className={styles.summaryLine} data-testid="guarantee-breakdown">
              Garantía total: <strong>{formatPen(b.total)}</strong> · Reserva aplicada: <strong>{formatPen(b.credit)}</strong> · Cobrado en la entrega:{' '}
              <strong>{formatPen(b.toCollect)}</strong>
            </p>
          );
        })()}
        {(() => {
          const driverCharge = rental.companyDriverCharge;
          // C1 Ronda 4 (11-dic-2026): usa chargeBreakdown (lines, rentalSubtotal, companyDriverSubtotal, totalExpected)
          // devuelto por GET /rentals/:id sin recalcular ni omitir la línea del conductor.
          const summary = formatRentalChargeBreakdown({
            apiSummaryText: rental.chargeBreakdownSummary,
            apiBreakdown: rental.chargeBreakdown,
            driverDailyRate: driverCharge?.dailyRate ? Number(driverCharge.dailyRate) : null,
            driverDays: driverCharge?.days ?? null,
            driverSubtotal: driverCharge?.total ? Number(driverCharge.total) : null,
            totalLabel: 'Total cobrado',
          });
          return summary ? (
            <p className={styles.summaryLine} data-testid="stage5-charge-breakdown">
              <strong>Desglose de cobro:</strong> {summary}
            </p>
          ) : null;
        })()}
        {rental.depositRequired === false && (
          <p className={styles.summaryLine} data-testid="no-deposit-company-driver">
            Con conductor de la empresa no se cobra garantía.
          </p>
        )}
      </section>

      <section className={styles.reviewSection}>
        <p className={styles.reviewSectionTitle}>
          Checklist y evidencias
          <a
            className={styles.editLink}
            href={`/alquileres/${id}/entrega-04`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/alquileres/${id}/entrega-04`, { state: context ?? undefined });
            }}
          >
            Editar
          </a>
        </p>
        <p className={styles.summaryLine} data-testid="stage5-checklist-evidence">
          {evidenceSummary.checklistPhotoCount} fotos · {evidenceSummary.checklistVideoCount} videos (de 35 y 3)
          {evidenceSummary.isComplete ? ' · Recepción completa' : ''}
          {draft.exceptionReason ? ` · excepción de tiempo: ${draft.exceptionReason}` : ''}
        </p>
        {evidenceSummary.otherEvidenceCount > 0 && (
          <p className={styles.summaryLine} data-testid="stage5-other-evidence">
            Otras evidencias ({evidenceSummary.otherEvidenceCount})
            {otherBreakdown ? `: ${otherBreakdown}` : ''}
          </p>
        )}
      </section>

      {confirmOpen && (
        <div className={styles.modalOverlay} role="dialog" aria-modal="true">
          <div className={styles.modalCard}>
            <p className={styles.modalTitle}>¿Confirmar la entrega?</p>
            <p className={styles.summaryLine}>Esta acción es irreversible y activa el alquiler.</p>
            {error && (
              <p className={styles.blockedNotice} role="alert" data-testid="confirm-delivery-modal-error">
                {error}
              </p>
            )}
            <div className={styles.modalActions}>
              <Button
                variant="secondary"
                onClick={() => {
                  setConfirmOpen(false);
                }}
              >
                Cancelar
              </Button>
              <Button variant="danger" onClick={handleConfirm} disabled={busy}>
                Confirmar entrega
              </Button>
            </div>
          </div>
        </div>
      )}
    </RentalWizardShell>
  );
}
