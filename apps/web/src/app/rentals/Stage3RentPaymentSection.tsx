import { PaymentProofFields } from '../shared/PaymentProofFields';
import type { PaymentProofDraft, PaymentProofErrors } from '../shared/payment-proof';
import { formatPen } from './guarantee-breakdown';
import styles from './RentalStageForms.module.css';

interface Stage3RentPaymentSectionProps {
  draft: PaymentProofDraft;
  onChange: (draft: PaymentProofDraft) => void;
  errors: PaymentProofErrors;
  /** Monto del alquiler según el expediente (días × tarifa); solo orienta, el servidor valida el mínimo. */
  suggestedAmount: number | null;
  /** Con conductor de la empresa (sin garantía), la reserva pagada se descuenta del alquiler. */
  reservationDiscountAmount?: number;
}

/**
 * Ola 2 (30-nov): el alquiler se cobra en el mismo paso que la garantía, con su propio monto, método y comprobante.
 * El API exige este pago para formalizar.
 */
export function Stage3RentPaymentSection({
  draft,
  onChange,
  errors,
  suggestedAmount,
  reservationDiscountAmount = 0,
}: Stage3RentPaymentSectionProps) {
  const hasDiscount = reservationDiscountAmount > 0;
  const discountedSuggested =
    suggestedAmount != null && hasDiscount ? Math.max(0, Math.round((suggestedAmount - reservationDiscountAmount) * 100) / 100) : null;

  return (
    <fieldset className={styles.fieldset} data-testid="rent-payment-section">
      <legend>Pago del alquiler</legend>
      {suggestedAmount != null && !hasDiscount && (
        <p className={styles.fieldHint} data-testid="rent-suggested">
          Alquiler según el expediente: {formatPen(suggestedAmount)}. El monto cobrado no puede ser menor al exigido.
        </p>
      )}
      {hasDiscount && (
        <dl className={styles.summaryLine} aria-label="Descuento de reserva en alquiler" data-testid="rent-reservation-discount">
          {suggestedAmount != null && (
            <div><dt>Alquiler según el expediente</dt><dd>{formatPen(suggestedAmount)}</dd></div>
          )}
          <div><dt>Reserva aplicada al alquiler</dt><dd>- {formatPen(reservationDiscountAmount)}</dd></div>
          {discountedSuggested != null && (
            <div><dt>Diferencia a cobrar de alquiler</dt><dd>{formatPen(discountedSuggested)}</dd></div>
          )}
        </dl>
      )}
      <PaymentProofFields draft={draft} onChange={onChange} errors={errors} requireAmount testId="rent-payment-proof-form" />
    </fieldset>
  );
}
