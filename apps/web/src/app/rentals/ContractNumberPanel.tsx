import { useState } from 'react';
import { Button } from '../../design-system';
import { usePermissions } from '../shared/usePermissions';
import { formatLimaDateTime } from '../shared/lima-time';
import { ContractVoidModal } from './ContractVoidModal';
import {
  CONTRACT_PRINT_TYPE_LABELS,
  CONTRACT_STATUS_LABELS,
  resolveContractMetadata,
  type ContractMetadataOverride,
} from './contract-numbering';
import type { ContractNumbering } from './useContractNumbering';
import styles from './RentalStageForms.module.css';

interface Props {
  numbering: ContractNumbering;
  /** WT1 · Metadatos del contrato provistos directamente por el alquiler o expediente (si el API ya los entrega). */
  metadata?: ContractMetadataOverride | null;
}

/**
 * REQ-VR-23 + WT1: correlativo del contrato por sede, estado (DRAFT/ISSUED/VOIDED),
 * visualización del PDF (Ver documento sin subir contador), impresión definitiva / reimpresión y anulación.
 */
export function ContractNumberPanel({ numbering, metadata }: Props) {
  const { can } = usePermissions();
  const {
    entry,
    load,
    lastPrint,
    busy,
    error,
    documentBusy,
    documentError,
    documentRetryable,
    print,
    viewDocument,
    voidNumber,
  } = numbering;
  const [confirmPrint, setConfirmPrint] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  const resolved = resolveContractMetadata(entry, metadata);
  const voided = resolved.contractStatus === 'VOIDED';
  const reprint = resolved.contractPrintCount > 0;
  const canVoid = can('RENTAL', 'FORMALIZE_CONTRACT') && !!entry && !voided;
  const definitiveLabel = reprint ? 'Reimpresión' : 'Imprimir contrato';
  const anyBusy = busy || documentBusy;

  async function onDefinitive() {
    setConfirmPrint(false);
    const printed = await print(false);
    if (printed && viewDocument) {
      await viewDocument();
    }
  }

  return (
    <div data-testid="contract-number-panel">
      <p className={styles.summaryLine}>
        Número de contrato:{' '}
        <strong data-testid="contract-number-value">{resolved.contractNumber ?? 'sin asignar'}</strong>
        {' · '}
        <span data-testid="contract-status-badge">{CONTRACT_STATUS_LABELS[resolved.contractStatus]}</span>
        {!resolved.contractNumber && load === 'READY' && ' (se asigna en la primera impresión definitiva)'}
        {voided && ' · ANULADO'}
        {(entry || resolved.contractPrintCount > 0) && (
          <span data-testid="contract-print-count">
            {' · '}impreso {resolved.contractPrintCount} {resolved.contractPrintCount === 1 ? 'vez' : 'veces'}
          </span>
        )}
      </p>
      {resolved.contractLastPrintedAt && (
        <p className={styles.fieldHint} data-testid="contract-last-printed-at">
          Última impresión: {formatLimaDateTime(resolved.contractLastPrintedAt)}
        </p>
      )}
      {voided && (resolved.contractVoidReason || resolved.contractVoidedAt) && (
        <p className={styles.fieldHint} data-testid="contract-void-info">
          {resolved.contractVoidReason ? `Motivo de la anulación: ${resolved.contractVoidReason}` : 'Contrato anulado'}
          {resolved.contractVoidedAt ? ` · Anulado el ${formatLimaDateTime(resolved.contractVoidedAt)}` : ''}
        </p>
      )}
      {load === 'ERROR' && !resolved.contractNumber && (
        <p className={styles.fieldHint} role="status">
          No pudimos consultar el número de contrato. Recarga la pantalla para volver a intentarlo.
        </p>
      )}
      {lastPrint && (
        <p className={styles.fieldHint} role="status" data-testid="contract-print-result">
          {CONTRACT_PRINT_TYPE_LABELS[lastPrint.printType]}
          {lastPrint.watermark ? ` · marca «${lastPrint.watermark}»` : ''}
          {lastPrint.correlativeNumber ? ` · ${lastPrint.correlativeNumber}` : ''} · {formatLimaDateTime(lastPrint.printedAt)}
        </p>
      )}
      {error && !voidOpen && (
        <p className={styles.evidenceError} role="alert">
          {error}
        </p>
      )}
      {documentError && !voidOpen && (
        <div className={styles.evidenceError} role="alert" data-testid="contract-document-error">
          <span>{documentError}</span>
          {documentRetryable && (
            <>
              {' '}
              <Button
                variant="secondary"
                size="sm"
                disabled={anyBusy}
                onClick={() => void viewDocument()}
                data-testid="contract-document-retry"
              >
                Reintentar
              </Button>
            </>
          )}
        </div>
      )}
      <div className={styles.modalActions}>
        <Button
          variant="secondary"
          onClick={() => void viewDocument()}
          disabled={anyBusy || voided}
          data-testid="contract-view-document"
        >
          {documentBusy ? 'Generando PDF…' : 'Ver documento'}
        </Button>
        <Button variant="secondary" onClick={() => void print(true)} disabled={anyBusy || voided} data-testid="contract-print-preview">
          Borrador
        </Button>
        <Button
          variant="secondary"
          onClick={() => (reprint ? void onDefinitive() : setConfirmPrint(true))}
          disabled={anyBusy || voided}
          data-testid="contract-print-definitive"
        >
          {definitiveLabel}
        </Button>
        {canVoid && (
          <Button variant="secondary" onClick={() => setVoidOpen(true)} disabled={anyBusy} data-testid="contract-void-btn">
            Anular número
          </Button>
        )}
      </div>

      {confirmPrint && (
        <div className={styles.modalOverlay} role="presentation">
          <div className={styles.modalCard} role="dialog" aria-modal="true" aria-labelledby="contract-print-title">
            <h2 id="contract-print-title" className={styles.modalTitle}>
              Imprimir contrato
            </h2>
            <p className={styles.fieldHint}>
              La impresión definitiva asigna el siguiente número correlativo de la sede y abre el documento PDF. Si solo
              quieres revisar el documento sin imprimir, usa «Ver documento».
            </p>
            <div className={styles.modalActions}>
              <Button variant="secondary" onClick={() => setConfirmPrint(false)}>
                Cancelar
              </Button>
              <Button onClick={() => void onDefinitive()} data-testid="contract-print-confirm">
                Imprimir y asignar número
              </Button>
            </div>
          </div>
        </div>
      )}

      {voidOpen && entry && (
        <ContractVoidModal
          correlativeNumber={entry.correlativeNumber}
          busy={busy}
          error={error}
          onCancel={() => setVoidOpen(false)}
          onConfirm={(reason) => void voidNumber(reason).then((ok) => ok && setVoidOpen(false))}
        />
      )}
    </div>
  );
}
