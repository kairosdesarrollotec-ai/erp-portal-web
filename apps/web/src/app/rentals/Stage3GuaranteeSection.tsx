import { formatPen } from './guarantee-breakdown';
import { PaymentProofFields } from '../shared/PaymentProofFields';
import type { PaymentProofDraft, PaymentProofErrors } from '../shared/payment-proof';
import { DestinationAccountSelect } from '../shared/DestinationAccountSelect';
import { requiresDestinationAccount } from '../shared/payment-proof';
import type { CompanyBankAccount, RentalResponse, RentalRequiredGuarantee } from './rentals-client';
import styles from './RentalStageForms.module.css';

interface Stage3GuaranteeSectionProps {
  noDeposit: boolean;
  requiredGuarantee: RentalRequiredGuarantee | null;
  depositMinimum: number | null;
  paymentAmount: string;
  setPaymentAmountInput: (val: string) => void;
  depositBelowMinimum: boolean;
  requiredAmountNum: number | null;
  rental: RentalResponse;
  paymentAmountNum: number | null;
  breakdown: { total: number; credit: number; toCollect: number };
  needsPaymentProof: boolean;
  paymentDraft: PaymentProofDraft;
  setPaymentDraft: (draft: PaymentProofDraft) => void;
  paymentErrors: PaymentProofErrors;
  accounts: CompanyBankAccount[];
  accountsLoading: boolean;
  accountsFailed: boolean;
  destinationAccountId: string;
  onDestinationAccountChange: (accountId: string) => void;
  destinationAccountError?: string;
}

export function Stage3GuaranteeSection({
  noDeposit,
  requiredGuarantee,
  depositMinimum,
  paymentAmount,
  setPaymentAmountInput,
  depositBelowMinimum,
  requiredAmountNum,
  rental,
  paymentAmountNum,
  breakdown,
  needsPaymentProof,
  paymentDraft,
  setPaymentDraft,
  paymentErrors,
  accounts,
  accountsLoading,
  accountsFailed,
  destinationAccountId,
  onDestinationAccountChange,
  destinationAccountError,
}: Stage3GuaranteeSectionProps) {
  if (noDeposit) {
    return (
      <fieldset className={styles.fieldset} data-testid="no-deposit-company-driver">
        <legend>Garantía</legend>
        <p className={styles.summaryLine} role="status">Con conductor de la empresa no se cobra garantía.</p>
      </fieldset>
    );
  }

  return (
    <fieldset className={styles.fieldset} data-testid="guarantee-payment-section">
      <legend>Pago de garantía</legend>
      <label className={styles.fieldLabel}>
        Garantía total (PEN)
        {requiredGuarantee ? (
          <span className={styles.fieldHint} data-testid="required-guarantee">
            Garantía exigida: S/ {parseFloat(requiredGuarantee.amount).toFixed(2)}
            {requiredGuarantee.multiplier === 2
              ? ` (doble depósito: base S/ ${parseFloat(requiredGuarantee.baseAmount).toFixed(2)} x 2)`
              : ' (tarifa de Flota)'}
          </span>
        ) : (
          depositMinimum != null && <span className={styles.fieldHint}>Mínimo requerido: S/ {depositMinimum.toFixed(2)}</span>
        )}
        <input
          className={styles.input}
          type="number"
          min="0"
          step="0.01"
          value={paymentAmount}
          onChange={(e) => setPaymentAmountInput(e.target.value)}
          // 27-nov: con el campo enfocado, la rueda del mouse bajaba el monto (1000 → 999.99) sin que se notara.
          onWheel={(e) => e.currentTarget.blur()}
          aria-invalid={depositBelowMinimum}
        />
        {depositBelowMinimum && (
          <span className={styles.evidenceError}>
            El monto es inferior a la garantía exigida (S/ {requiredAmountNum!.toFixed(2)}).
          </span>
        )}
      </label>
      {rental.reservationCredit && !rental.reservationCredit.applied && (
        <p className={styles.fieldHint} role="status">
          La reserva de origen no traslada monto
          {rental.reservationCredit.reason === 'RESERVATION_NOT_ACTIVE' ? ' (fue cancelada o no está vigente)' : ''}
          {rental.reservationCredit.reason === 'PAYMENT_NOT_VALIDATED' ? ' (su pago no fue validado)' : ''}
          ; se cobra la garantía completa.
        </p>
      )}
      {paymentAmountNum != null && (
        <dl className={styles.summaryLine} aria-label="Desglose de la garantía" data-testid="guarantee-breakdown">
          <div><dt>Garantía total</dt><dd>{formatPen(breakdown.total)}</dd></div>
          <div><dt>Reserva aplicada</dt><dd>- {formatPen(breakdown.credit)}</dd></div>
          <div><dt>Diferencia a cobrar</dt><dd>{formatPen(breakdown.toCollect)}</dd></div>
        </dl>
      )}
      {paymentAmountNum != null && !needsPaymentProof && (
        <p className={styles.fieldHint} role="status">
          La reserva cubre toda la garantía: no hay cobro ni comprobante que registrar.
        </p>
      )}
      {needsPaymentProof && (
        <PaymentProofFields
          draft={paymentDraft}
          onChange={setPaymentDraft}
          errors={paymentErrors}
          externalAgentFields
        />
      )}
      {needsPaymentProof && requiresDestinationAccount(paymentDraft.method) && (
        <DestinationAccountSelect
          label="Cuenta destino de la garantía"
          accounts={accounts}
          loading={accountsLoading}
          loadFailed={accountsFailed}
          value={destinationAccountId}
          onChange={onDestinationAccountChange}
          error={destinationAccountError}
        />
      )}
    </fieldset>
  );
}
