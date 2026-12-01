import { useState } from 'react';
import { Button } from '../../design-system';
import { CONTRACT_VOID_REASON_MIN_LENGTH } from './rentals-contract-client';
import styles from './RentalStageForms.module.css';

interface Props {
  correlativeNumber: string;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

/** REQ-VR-23: confirmacion de anulacion del numero de contrato, con motivo obligatorio (minimo 5 caracteres). */
export function ContractVoidModal({ correlativeNumber, busy, error, onCancel, onConfirm }: Props) {
  const [reason, setReason] = useState('');
  const reasonOk = reason.trim().length >= CONTRACT_VOID_REASON_MIN_LENGTH;

  return (
    <div className={styles.modalOverlay} role="presentation">
      <div className={styles.modalCard} role="dialog" aria-modal="true" aria-labelledby="contract-void-title">
        <h2 id="contract-void-title" className={styles.modalTitle}>
          Anular número de contrato
        </h2>
        <p className={styles.fieldHint}>
          Vas a anular el número <strong>{correlativeNumber}</strong>. Queda registrado como anulado y no se reutiliza.
          Esta acción no se puede deshacer.
        </p>
        <label className={styles.fieldLabel}>
          Motivo de la anulación
          <textarea
            className={styles.textarea}
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            data-testid="contract-void-reason"
          />
          {!reasonOk && (
            <span className={styles.fieldHint}>Escribe al menos {CONTRACT_VOID_REASON_MIN_LENGTH} caracteres.</span>
          )}
        </label>
        {error && (
          <p className={styles.evidenceError} role="alert">
            {error}
          </p>
        )}
        <div className={styles.modalActions}>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={() => onConfirm(reason)} disabled={!reasonOk || busy} data-testid="contract-void-confirm">
            {busy ? 'Anulando…' : 'Confirmar anulación'}
          </Button>
        </div>
      </div>
    </div>
  );
}
