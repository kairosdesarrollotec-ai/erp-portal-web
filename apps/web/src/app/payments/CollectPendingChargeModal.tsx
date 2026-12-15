import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Button, NumericInput } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { describeApiError } from '../shared/errors/api-error-message';
import { UploadHint } from '../shared/UploadHint';
import { getUploadRule, validateFileAgainstRule } from '../shared/upload-rules';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentMethod,
} from '../shared/payment-proof';
import { uploadPaymentVoucher } from '../rentals/stage3-voucher';
import { formatCurrency, formatPendingChargeConceptLabel } from './payment-domain';
import { collectPendingCharge, type PendingChargeItem } from './payments-client';
import styles from './RegisterAdjustmentDialog.module.css';

interface CollectPendingChargeModalProps {
  charge: PendingChargeItem;
  context: { companyId: string; branchId: string };
  onSuccess: (updated: PendingChargeItem) => void;
  onCancel: () => void;
}

/**
 * C5 Ronda 4 (11-dic-2026): modal «Registrar cobro» para cargos pendientes de devolución.
 * Exige voucher obligatorio (también en efectivo), Nº de operación para medios distintos de efectivo,
 * bloquea montos mayores al saldo pendiente y usa Idempotency-Key estable ante reintentos.
 */
export function CollectPendingChargeModal({
  charge,
  context,
  onSuccess,
  onCancel,
}: CollectPendingChargeModalProps) {
  const maxAmount = charge.saldoPendiente ?? charge.monto;
  const [method, setMethod] = useState<PaymentMethod>('TRANSFERENCIA');
  const [amountInput, setAmountInput] = useState(maxAmount.toFixed(2));
  const [operationNumber, setOperationNumber] = useState('');
  const [payerName, setPayerName] = useState(charge.clientName ?? '');
  const [payerDocumentNumber, setPayerDocumentNumber] = useState('');
  const [voucherFile, setVoucherFile] = useState<File | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const uploadedVoucherRef = useRef<{ file: File; id: string } | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const parsedAmount = Number(amountInput);
  const amountValid = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= maxAmount + 0.005;
  const requiresOperationNumber = method !== 'EFECTIVO';
  const operationValid = !requiresOperationNumber || operationNumber.trim().length > 0;
  const canSubmit = !busy && amountValid && operationValid && voucherFile !== null;

  const amountError =
    amountInput.trim().length > 0 && !amountValid
      ? parsedAmount > maxAmount
        ? `No puedes cobrar más del saldo pendiente (${formatCurrency(maxAmount, charge.moneda)}).`
        : 'Ingresa un monto mayor a cero.'
      : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !voucherFile) return;

    setBusy(true);
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) {
        setError('Tu sesión expiró. Vuelve a iniciar sesión e intenta de nuevo.');
        return;
      }
      const idToken = await user.getIdToken();

      let voucherDocumentId: string;
      if (uploadedVoucherRef.current && uploadedVoucherRef.current.file === voucherFile) {
        voucherDocumentId = uploadedVoucherRef.current.id;
      } else {
        const uploadedId = await uploadPaymentVoucher({
          idToken,
          rentalId: charge.rentalId,
          companyId: context.companyId,
          branchId: context.branchId,
          file: voucherFile,
        });
        if (!uploadedId) {
          setError('No pudimos subir el voucher de pago. Intenta de nuevo.');
          return;
        }
        voucherDocumentId = uploadedId;
        uploadedVoucherRef.current = { file: voucherFile, id: voucherDocumentId };
      }

      const updated = await collectPendingCharge(
        idToken,
        charge.id,
        context.companyId,
        context.branchId,
        {
          method,
          amount: Math.round(parsedAmount * 100) / 100,
          operationNumber: operationNumber.trim() || undefined,
          payerName: payerName.trim() || undefined,
          payerDocumentNumber: payerDocumentNumber.trim() || undefined,
          voucherDocumentId,
        },
        idempotencyKeyRef.current,
      );
      onSuccess(updated);
    } catch (err) {
      setError(describeApiError(err, 'No pudimos registrar el cobro del cargo pendiente. Intenta de nuevo.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content
          className={styles.card}
          aria-labelledby="collect-charge-title"
          data-testid="collect-pending-charge-modal"
        >
          <Dialog.Title id="collect-charge-title" className={styles.title}>
            Registrar cobro de cargo pendiente
          </Dialog.Title>
          <p className={styles.immutabilityNote}>
            {charge.clientName}
            {charge.vehiclePlate ? ` · ${charge.vehiclePlate}` : ''} ·{' '}
            {formatPendingChargeConceptLabel(charge.concepto, charge.conceptoLabel)} — Pendiente:{' '}
            <strong>{formatCurrency(maxAmount, charge.moneda)}</strong>
          </p>

          <form onSubmit={(e) => void handleSubmit(e)} noValidate>
            <div className={styles.field}>
              <label htmlFor="collect-amount" className={styles.label}>
                Monto a cobrar ({charge.moneda}) <span aria-hidden="true">*</span>
              </label>
              <NumericInput
                id="collect-amount"
                decimal
                maxDecimals={2}
                min={0.01}
                className={`${styles.input} ${amountError ? styles.inputError : ''}`}
                value={amountInput}
                onValueChange={setAmountInput}
                disabled={busy}
              />
              {amountError && (
                <p className={styles.fieldError} role="alert" data-testid="collect-amount-error">
                  {amountError}
                </p>
              )}
            </div>

            <div className={styles.field}>
              <label htmlFor="collect-method" className={styles.label}>
                Medio de pago <span aria-hidden="true">*</span>
              </label>
              <select
                id="collect-method"
                className={styles.input}
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                disabled={busy}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="collect-operation" className={styles.label}>
                Nº de operación {requiresOperationNumber ? <span aria-hidden="true">*</span> : '(opcional)'}
              </label>
              <input
                id="collect-operation"
                type="text"
                maxLength={100}
                placeholder={requiresOperationNumber ? 'Ej. OP-20261211-001' : 'Opcional para efectivo'}
                className={styles.input}
                value={operationNumber}
                onChange={(e) => setOperationNumber(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="collect-payer" className={styles.label}>
                Nombre de quien paga
              </label>
              <input
                id="collect-payer"
                type="text"
                maxLength={200}
                className={styles.input}
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="collect-payer-doc" className={styles.label}>
                Documento de quien paga (opcional)
              </label>
              <input
                id="collect-payer-doc"
                type="text"
                maxLength={40}
                className={styles.input}
                value={payerDocumentNumber}
                onChange={(e) => setPayerDocumentNumber(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="collect-voucher" className={styles.label}>
                Voucher de pago (obligatorio, incluso en efectivo) <span aria-hidden="true">*</span>{' '}
                <UploadHint category="PAYMENT_VOUCHER" />
              </label>
              <input
                id="collect-voucher"
                type="file"
                accept={getUploadRule('PAYMENT_VOUCHER').accept}
                className={styles.input}
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  if (file) {
                    const validationErr = validateFileAgainstRule(file, 'PAYMENT_VOUCHER');
                    if (validationErr) {
                      setVoucherError(validationErr);
                      setVoucherFile(null);
                      uploadedVoucherRef.current = null;
                      return;
                    }
                  }
                  setVoucherError(null);
                  setVoucherFile(file);
                  if (file !== uploadedVoucherRef.current?.file) {
                    uploadedVoucherRef.current = null;
                  }
                }}
                disabled={busy}
                data-testid="collect-voucher-input"
              />
              {voucherError && (
                <p className={styles.fieldError} role="alert" data-testid="collect-voucher-error">
                  {voucherError}
                </p>
              )}
              {voucherFile && <p className={styles.immutabilityNote}>Archivo seleccionado: {voucherFile.name}</p>}
            </div>

            {error && (
              <p className={styles.errorBanner} role="alert" data-testid="collect-submit-error">
                {error}
              </p>
            )}

            <div className={styles.actions}>
              <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!canSubmit} data-testid="collect-confirm-btn">
                {busy ? 'Registrando cobro…' : 'Confirmar cobro'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
