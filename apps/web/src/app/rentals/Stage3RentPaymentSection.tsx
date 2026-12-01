import { PaymentProofFields } from '../shared/PaymentProofFields';
import { DestinationAccountSelect } from '../shared/DestinationAccountSelect';
import { requiresDestinationAccount } from '../shared/payment-proof';
import type { PaymentProofDraft, PaymentProofErrors } from '../shared/payment-proof';
import type { CompanyBankAccount } from './rentals-client';
import { formatPen } from './guarantee-breakdown';
import styles from './RentalStageForms.module.css';

interface Stage3RentPaymentSectionProps {
  draft: PaymentProofDraft;
  onChange: (draft: PaymentProofDraft) => void;
  errors: PaymentProofErrors;
  /** Monto del alquiler según el expediente (días × tarifa); solo orienta, el servidor valida el mínimo. */
  suggestedAmount: number | null;
  accounts: CompanyBankAccount[];
  accountsLoading: boolean;
  accountsFailed: boolean;
  accountId: string;
  onAccountChange: (accountId: string) => void;
  accountError?: string;
}

/**
 * Ola 2 (30-nov): el alquiler se cobra en el mismo paso que la garantía, con su propio monto, método, comprobante y
 * cuenta destino (suele ser otra cuenta distinta a la de la garantía). El API exige este pago para formalizar.
 */
export function Stage3RentPaymentSection({
  draft,
  onChange,
  errors,
  suggestedAmount,
  accounts,
  accountsLoading,
  accountsFailed,
  accountId,
  onAccountChange,
  accountError,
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
      {requiresDestinationAccount(draft.method) && (
        <DestinationAccountSelect
          label="Cuenta destino del alquiler"
          accounts={accounts}
          loading={accountsLoading}
          loadFailed={accountsFailed}
          value={accountId}
          onChange={onAccountChange}
          error={accountError}
        />
      )}
    </fieldset>
  );
}
