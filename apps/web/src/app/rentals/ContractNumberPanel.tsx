import { useState } from 'react';
import { Button } from '../../design-system';
import { usePermissions } from '../shared/usePermissions';
import { formatLimaDateTime } from '../shared/lima-time';
import { ContractVoidModal } from './ContractVoidModal';
import { CONTRACT_PRINT_TYPE_LABELS, contractNumberLabel, isContractReprint } from './contract-numbering';
import type { ContractNumbering } from './useContractNumbering';
import styles from './RentalStageForms.module.css';

interface Props {
  numbering: ContractNumbering;
}

/**
 * REQ-VR-23: numero de contrato por sede, impresion (Borrador / definitiva / Reimpresión) y anulacion del numero.
 * La primera impresion definitiva asigna el correlativo, por eso pide confirmacion. Anular exige RENTAL.FORMALIZE_CONTRACT.
 */
export function ContractNumberPanel({ numbering }: Props) {
  const { can } = usePermissions();
  const { entry, load, lastPrint, busy, error, print, voidNumber } = numbering;
  const [confirmPrint, setConfirmPrint] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);

  const reprint = isContractReprint(entry);
  const voided = entry?.isVoided === true;
  const canVoid = can('RENTAL', 'FORMALIZE_CONTRACT') && !!entry && !voided;
  const definitiveLabel = reprint ? 'Reimpresión' : 'Imprimir contrato';

  async function onDefinitive() {
    setConfirmPrint(false);
    await print(false);
  }

  return (
    <div data-testid="contract-number-panel">
      <p className={styles.summaryLine}>
        Número de contrato:{' '}
        <strong data-testid="contract-number-value">{contractNumberLabel(entry, 'sin asignar')}</strong>
        {!entry && load === 'READY' && ' (se asigna en la primera impresión definitiva)'}
        {voided && ' · ANULADO'}
        {entry && ` · impreso ${entry.printCount} ${entry.printCount === 1 ? 'vez' : 'veces'}`}
      </p>
      {voided && entry?.voidReason && (
        <p className={styles.fieldHint} data-testid="contract-void-info">
          Motivo de la anulación: {entry.voidReason}
        </p>
      )}
      {load === 'ERROR' && (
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
      <div className={styles.modalActions}>
        <Button variant="secondary" onClick={() => void print(true)} disabled={busy} data-testid="contract-print-preview">
          Borrador
        </Button>
        <Button
          variant="secondary"
          onClick={() => (reprint ? void onDefinitive() : setConfirmPrint(true))}
          disabled={busy || voided}
          data-testid="contract-print-definitive"
        >
          {definitiveLabel}
        </Button>
        {canVoid && (
          <Button variant="secondary" onClick={() => setVoidOpen(true)} disabled={busy} data-testid="contract-void-btn">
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
              La impresión definitiva asigna el siguiente número correlativo de la sede. Si solo quieres revisar el
              documento, usa «Borrador».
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
