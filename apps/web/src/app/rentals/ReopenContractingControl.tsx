import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../design-system';
import { usePermissions } from '../shared/usePermissions';
import { RentalCommandError } from './rentals-client';
import type { RentalResponse } from './rentals-client';
import { describeRentalError } from './rental-errors';
import { REOPEN_REASON_MIN_LENGTH, reopenContracting } from './rentals-reopen-client';
import styles from './RentalStageForms.module.css';

interface Props {
  rental: Pick<RentalResponse, 'id' | 'status' | 'version'>;
  context: { companyId: string; branchId: string } | null;
  getIdToken: () => Promise<string>;
}

/**
 * T9: «Reabrir contratación». Solo Gerencia (RENTAL.APPROVE_NOTARY_EXCEPTION) y solo con el contrato formalizado
 * (PENDING_DELIVERY, antes de entregar el vehiculo). Exige motivo; el API anula el numero de contrato, conserva
 * los pagos y devuelve el alquiler a la etapa 3 para firmar y tomar huella de nuevo.
 */
export function ReopenContractingControl({ rental, context, getIdToken }: Props) {
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!can('RENTAL', 'APPROVE_NOTARY_EXCEPTION') || rental.status !== 'PENDING_DELIVERY') return null;

  const reasonOk = reason.trim().length >= REOPEN_REASON_MIN_LENGTH;

  function close() {
    setOpen(false);
    setReason('');
    setError(null);
  }

  async function submit() {
    if (!context || !reasonOk) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      await reopenContracting(idToken, rental.id, context.companyId, context.branchId, rental.version, reason);
      navigate(`/alquileres/${rental.id}/entrega-03`, { state: context });
    } catch (err) {
      setError(
        err instanceof RentalCommandError
          ? describeRentalError(err, 'No pudimos reabrir la contratación. Intenta de nuevo.')
          : 'No pudimos reabrir la contratación. Intenta de nuevo.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} data-testid="reopen-contracting-btn">
        Reabrir contratación
      </Button>
      {open && (
        <div className={styles.modalOverlay} role="presentation">
          <div className={styles.modalCard} role="dialog" aria-modal="true" aria-labelledby="reopen-contracting-title">
            <h2 id="reopen-contracting-title" className={styles.modalTitle}>
              Reabrir contratación
            </h2>
            <p className={styles.fieldHint}>
              Se anula el número de contrato asignado, se conservan los pagos y el cliente deberá firmar y dar su huella
              otra vez. Solo es posible antes de entregar el vehículo.
            </p>
            <label className={styles.fieldLabel}>
              Motivo de la reapertura
              <textarea
                className={styles.textarea}
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="reopen-reason"
              />
              {!reasonOk && (
                <span className={styles.fieldHint}>Escribe al menos {REOPEN_REASON_MIN_LENGTH} caracteres.</span>
              )}
            </label>
            {error && (
              <p className={styles.evidenceError} role="alert">
                {error}
              </p>
            )}
            <div className={styles.modalActions}>
              <Button variant="secondary" onClick={close} disabled={busy}>
                Cancelar
              </Button>
              <Button onClick={() => void submit()} disabled={!reasonOk || busy} data-testid="reopen-confirm">
                {busy ? 'Reabriendo…' : 'Confirmar reapertura'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
