import { formatPen } from './guarantee-breakdown';
import { Button } from '../../design-system';
import styles from './RentalStageForms.module.css';

interface Stage3ConfirmModalProps {
  confirmOpen: boolean;
  noDeposit: boolean;
  driverRateTrim: string;
  canSetDriverRate: boolean;
  breakdown: { total: number; credit: number; toCollect: number };
  /** Ola 2: monto del alquiler que se cobra en este mismo paso. */
  rentAmount: number | null;
  /** W1: con conductor de la empresa, reserva descontada del alquiler. */
  rentReservationDiscount?: number;
  /** Punto 12 (10-dic-2026): desglose unificado (alquiler + servicio de conductor − reserva = total). */
  chargeBreakdownSummary?: string | null;
  busy: boolean;
  onClose: () => void;
  onFormalize: () => void;
}

export function Stage3ConfirmModal({
  confirmOpen,
  noDeposit,
  driverRateTrim,
  canSetDriverRate,
  breakdown,
  rentAmount,
  rentReservationDiscount = 0,
  chargeBreakdownSummary,
  busy,
  onClose,
  onFormalize,
}: Stage3ConfirmModalProps) {
  if (!confirmOpen) return null;

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true">
      <div className={styles.modalCard}>
        <p className={styles.modalTitle}>¿Formalizar el contrato?</p>
        <p className={styles.summaryLine}>Esta acción es irreversible y no se puede deshacer.</p>
        {chargeBreakdownSummary && (
          <p className={styles.summaryLine} data-testid="confirm-charge-breakdown">
            <strong>Desglose:</strong> {chargeBreakdownSummary}
          </p>
        )}
        {rentAmount != null && (
          <p className={styles.summaryLine} data-testid="confirm-rent-amount">
            Cobro del alquiler: {formatPen(rentAmount)}
            {rentReservationDiscount > 0 ? ` (reserva descontada: ${formatPen(rentReservationDiscount)})` : ''}.
          </p>
        )}
        {noDeposit ? (
          <>
            <p className={styles.summaryLine}>Con conductor de la empresa no se cobra garantía.</p>
            <p className={styles.summaryLine} data-testid="confirm-driver-rate">
              {driverRateTrim && canSetDriverRate
                ? `Servicio de conductor: tarifa diaria ${formatPen(parseFloat(driverRateTrim))} (se guarda al formalizar).`
                : 'Servicio de conductor: tarifa diaria sin digitar (obligatoria para terminar el alquiler).'}
            </p>
          </>
        ) : (
          <p className={styles.summaryLine}>
            Garantía total {formatPen(breakdown.total)}; reserva aplicada {formatPen(breakdown.credit)}; a cobrar ahora{' '}
            {formatPen(breakdown.toCollect)}.
          </p>
        )}
        <div className={styles.modalActions}>
          <Button
            type="button"
            variant="secondary"
            className={styles.secondaryButton}
            onClick={onClose}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            className={styles.dangerButton}
            onClick={onFormalize}
            disabled={busy}
            loading={busy}
          >
            Formalizar
          </Button>
        </div>
      </div>
    </div>
  );
}
