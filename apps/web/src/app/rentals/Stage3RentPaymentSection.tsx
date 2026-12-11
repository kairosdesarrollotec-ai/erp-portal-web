import { PaymentProofFields } from '../shared/PaymentProofFields';
import type { PaymentProofDraft, PaymentProofErrors } from '../shared/payment-proof';
import { formatPen } from './guarantee-breakdown';
import styles from './RentalStageForms.module.css';

interface Stage3RentPaymentSectionProps {
  draft: PaymentProofDraft;
  onChange: (draft: PaymentProofDraft) => void;
  errors: PaymentProofErrors;
  /** Monto base del alquiler según el expediente (días × tarifa). */
  suggestedAmount: number | null;
  /** Total sugerido final (alquiler + servicio de conductor − reserva aplicada). */
  totalSuggestedAmount?: number | null;
  /** Punto 12 (10-dic-2026): línea unificada con alquiler, servicio de conductor, reserva y total. */
  breakdownSummary?: string | null;
  /** Con conductor de la empresa (sin garantía), la reserva pagada se descuenta del alquiler. */
  reservationDiscountAmount?: number;
}

/**
 * Ola 2 (30-nov) + Punto 12 (10-dic): el alquiler (más servicio de conductor si aplica) se cobra en el
 * mismo paso que la garantía, con su propio monto, método y comprobante.
 */
export function Stage3RentPaymentSection({
  draft,
  onChange,
  errors,
  suggestedAmount,
  totalSuggestedAmount,
  breakdownSummary,
  reservationDiscountAmount = 0,
}: Stage3RentPaymentSectionProps) {
  const hasDiscount = reservationDiscountAmount > 0;
  const effectiveTotal =
    totalSuggestedAmount != null
      ? totalSuggestedAmount
      : suggestedAmount != null && hasDiscount
        ? Math.max(0, Math.round((suggestedAmount - reservationDiscountAmount) * 100) / 100)
        : suggestedAmount;

  return (
    <fieldset className={styles.fieldset} data-testid="rent-payment-section">
      <legend>Pago del alquiler</legend>
      {breakdownSummary && (
        <p className={styles.summaryLine} data-testid="rent-charge-breakdown">
          <strong>Desglose:</strong> {breakdownSummary}
        </p>
      )}
      {effectiveTotal != null && !hasDiscount && !breakdownSummary && (
        <p className={styles.fieldHint} data-testid="rent-suggested">
          Alquiler según el expediente: {formatPen(effectiveTotal)}. El monto cobrado no puede ser menor al exigido.
        </p>
      )}
      {effectiveTotal != null && !hasDiscount && breakdownSummary && (
        <p className={styles.fieldHint} data-testid="rent-suggested">
          Total esperado a cobrar: {formatPen(effectiveTotal)}. El monto cobrado no puede ser menor al exigido.
        </p>
      )}
      {hasDiscount && (
        <dl className={styles.summaryLine} aria-label="Descuento de reserva en alquiler" data-testid="rent-reservation-discount">
          {suggestedAmount != null && (
            <div><dt>Alquiler según el expediente</dt><dd>{formatPen(suggestedAmount)}</dd></div>
          )}
          <div><dt>Reserva aplicada al alquiler</dt><dd>- {formatPen(reservationDiscountAmount)}</dd></div>
          {effectiveTotal != null && (
            <div><dt>Diferencia a cobrar de alquiler</dt><dd>{formatPen(effectiveTotal)}</dd></div>
          )}
        </dl>
      )}
      <PaymentProofFields draft={draft} onChange={onChange} errors={errors} requireAmount testId="rent-payment-proof-form" />
    </fieldset>
  );
}
