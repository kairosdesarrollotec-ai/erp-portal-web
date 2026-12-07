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
}: Stage3RentPaymentSectionProps) {
  return (
    <fieldset className={styles.fieldset} data-testid="rent-payment-section">
      <legend>Pago del alquiler</legend>
      {suggestedAmount != null && (
        <p className={styles.fieldHint} data-testid="rent-suggested">
          Alquiler según el expediente: {formatPen(suggestedAmount)}. El monto cobrado no puede ser menor al exigido.
        </p>
      )}
      <PaymentProofFields draft={draft} onChange={onChange} errors={errors} requireAmount testId="rent-payment-proof-form" />
    </fieldset>
  );
}
