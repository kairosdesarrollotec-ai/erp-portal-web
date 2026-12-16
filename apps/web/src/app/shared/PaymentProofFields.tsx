import { NumericInput } from '../../design-system';
import { UploadHint } from './UploadHint';
import { getUploadRule } from './upload-rules';
import {
  emptySecondaryPaymentDraft,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
  type PaymentProofDraft,
  type PaymentProofErrors,
  type PaymentProofRules,
  type SecondaryPaymentDraft,
} from './payment-proof';
import styles from './PaymentProofForm.module.css';

export interface PaymentProofFieldsProps extends PaymentProofRules {
  draft: PaymentProofDraft;
  onChange: (next: PaymentProofDraft) => void;
  /** Errores a mostrar (el padre decide cuando: normalmente tras el primer intento de envio). */
  errors?: PaymentProofErrors;
  disabled?: boolean;
  /** Prefijo para ids/etiquetas cuando hay mas de un formulario en pantalla. */
  idPrefix?: string;
  /** data-testid del formulario; el paso 3 de alquiler muestra dos (garantia y alquiler). */
  testId?: string;
}

/**
 * Campos del pago verificado por comprobante (decision 22-oct #8): metodo (TRANSFERENCIA, DEPOSITO, PLIN, YAPE,
 * EFECTIVO, POS), nº de operacion, pagador y comprobante adjunto. Componente controlado; lo usan la reserva (RES-04)
 * y la garantia del alquiler (ENTREGA-03).
 */
export function PaymentProofFields({
  draft,
  onChange,
  errors = {},
  disabled = false,
  requireAmount = false,
  externalAgentFields = false,
  testId = 'payment-proof-form',
}: PaymentProofFieldsProps) {
  const set = (patch: Partial<PaymentProofDraft>) => onChange({ ...draft, ...patch });
  const setSecondary = (patch: Partial<SecondaryPaymentDraft>) =>
    onChange({ ...draft, secondary: { ...(draft.secondary ?? emptySecondaryPaymentDraft()), ...patch } });
  const total = Number(draft.amount);
  const secondaryPart = draft.secondary ? Number(draft.secondary.amount) : NaN;
  const primaryPart =
    requireAmount && Number.isFinite(total) && Number.isFinite(secondaryPart) && secondaryPart > 0 ? total - secondaryPart : null;

  return (
    <div className={styles.form} data-testid={testId}>
      <label className={styles.label}>
        Método de pago
        <select
          className={styles.select}
          value={draft.method}
          disabled={disabled}
          onChange={(e) => set({ method: e.target.value as PaymentMethod })}
        >
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {PAYMENT_METHOD_LABELS[m]}
            </option>
          ))}
        </select>
      </label>

      {requireAmount && (
        <label className={styles.label}>
          Monto pagado (S/)
          <NumericInput
            className={styles.input}
            decimal
            min={0}
            value={draft.amount}
            disabled={disabled}
            onChange={(e) => set({ amount: e.target.value })}
            aria-invalid={Boolean(errors.amount)}
          />
          {errors.amount && <span className={styles.error}>{errors.amount}</span>}
        </label>
      )}

      <label className={styles.label}>
        {draft.method === 'EFECTIVO' ? 'Nº de recibo (opcional)' : 'Nº de operación'}
        <input
          className={styles.input}
          type="text"
          value={draft.operationNumber}
          disabled={disabled}
          onChange={(e) => set({ operationNumber: e.target.value })}
          aria-invalid={Boolean(errors.operationNumber)}
        />
        {errors.operationNumber && <span className={styles.error}>{errors.operationNumber}</span>}
      </label>

      <div className={styles.chips} role="group" aria-label="Pagador">
        <button
          type="button"
          disabled={disabled}
          aria-pressed={draft.payerType === 'TITULAR'}
          className={`${styles.chip} ${draft.payerType === 'TITULAR' ? styles.chipActive : ''}`}
          onClick={() => set({ payerType: 'TITULAR' })}
        >
          Paga el titular
        </button>
        <button
          type="button"
          disabled={disabled}
          aria-pressed={draft.payerType === 'AGENTE_EXTERNO'}
          className={`${styles.chip} ${draft.payerType === 'AGENTE_EXTERNO' ? styles.chipActive : ''}`}
          onClick={() => set({ payerType: 'AGENTE_EXTERNO' })}
        >
          Paga un agente externo
        </button>
      </div>
      {draft.payerType === 'AGENTE_EXTERNO' && (
        <>
          <label className={styles.label}>
            Nombre de quien paga
            <input
              className={styles.input}
              type="text"
              value={draft.payerName}
              disabled={disabled}
              onChange={(e) => set({ payerName: e.target.value })}
              aria-invalid={Boolean(errors.payerName)}
            />
            {errors.payerName && <span className={styles.error}>{errors.payerName}</span>}
          </label>
          {externalAgentFields && (
            <>
              <label className={styles.label}>
                Documento del agente externo
                <input
                  className={styles.input}
                  type="text"
                  value={draft.payerDocumentNumber}
                  disabled={disabled}
                  onChange={(e) => set({ payerDocumentNumber: e.target.value })}
                  aria-invalid={Boolean(errors.payerDocumentNumber)}
                />
                {errors.payerDocumentNumber && <span className={styles.error}>{errors.payerDocumentNumber}</span>}
              </label>
              <label className={styles.label}>
                <span>
                  <input
                    type="checkbox"
                    checked={draft.externalAgentVerified}
                    disabled={disabled}
                    onChange={(e) => set({ externalAgentVerified: e.target.checked })}
                  />{' '}
                  Verifiqué al agente externo (verificación adicional obligatoria)
                </span>
                {errors.externalAgentVerified && <span className={styles.error}>{errors.externalAgentVerified}</span>}
              </label>
            </>
          )}
        </>
      )}

      <label className={styles.label}>
        Comprobante de pago
        <input
          type="file"
          accept={getUploadRule('PAYMENT_VOUCHER').accept}
          disabled={disabled}
          onChange={(e) => set({ file: e.target.files?.[0] ?? null })}
        />
        <UploadHint category="PAYMENT_VOUCHER" className={styles.hint} />
        {draft.file && <span className={styles.hint}>{draft.file.name}</span>}
        {errors.file && <span className={styles.error}>{errors.file}</span>}
        <span className={styles.hint}>El pago se verifica con el envío del comprobante.</span>
      </label>

      {/* Pago dividido (16-dic-2026): un mismo pago con dos medios de pago. */}
      <label className={styles.label}>
        <span>
          <input
            type="checkbox"
            checked={draft.secondary !== null}
            disabled={disabled}
            data-testid="payment-split-toggle"
            onChange={(e) => onChange({ ...draft, secondary: e.target.checked ? emptySecondaryPaymentDraft() : null })}
          />{' '}
          Dividir este pago en dos medios de pago
        </span>
      </label>
      {draft.secondary && (
        <fieldset className={styles.form} data-testid="payment-split-fields">
          <legend>Segundo medio de pago</legend>
          {primaryPart !== null && (
            <span className={styles.hint} data-testid="payment-split-primary-part">
              Con el primer medio se paga S/ {primaryPart.toFixed(2)} (total − segundo medio).
            </span>
          )}
          <label className={styles.label}>
            Método de pago (segundo medio)
            <select
              className={styles.select}
              value={draft.secondary.method}
              disabled={disabled}
              onChange={(e) => setSecondary({ method: e.target.value as PaymentMethod })}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.label}>
            Monto con el segundo medio (S/)
            <NumericInput
              className={styles.input}
              decimal
              min={0}
              value={draft.secondary.amount}
              disabled={disabled}
              onChange={(e) => setSecondary({ amount: e.target.value })}
              aria-invalid={Boolean(errors.secondaryAmount)}
            />
            {errors.secondaryAmount && <span className={styles.error}>{errors.secondaryAmount}</span>}
          </label>
          <label className={styles.label}>
            {draft.secondary.method === 'EFECTIVO' ? 'Nº de recibo (opcional)' : 'Nº de operación (segundo medio)'}
            <input
              className={styles.input}
              type="text"
              value={draft.secondary.operationNumber}
              disabled={disabled}
              onChange={(e) => setSecondary({ operationNumber: e.target.value })}
              aria-invalid={Boolean(errors.secondaryOperationNumber)}
            />
            {errors.secondaryOperationNumber && <span className={styles.error}>{errors.secondaryOperationNumber}</span>}
          </label>
          <label className={styles.label}>
            Comprobante del segundo medio
            <input
              type="file"
              accept={getUploadRule('PAYMENT_VOUCHER').accept}
              disabled={disabled}
              onChange={(e) => setSecondary({ file: e.target.files?.[0] ?? null })}
            />
            <UploadHint category="PAYMENT_VOUCHER" className={styles.hint} />
            {draft.secondary.file && <span className={styles.hint}>{draft.secondary.file.name}</span>}
            {errors.secondaryFile && <span className={styles.error}>{errors.secondaryFile}</span>}
          </label>
        </fieldset>
      )}
    </div>
  );
}
