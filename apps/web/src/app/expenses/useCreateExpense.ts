import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createExpense, type Expense } from './expenses-client';
import { uploadVoucher, type VoucherUploadResult } from './voucher-upload';
import { parseAmount } from './expense-domain';
import { describeExpenseError, describeVoucherError } from './expense-errors';
import { expenseKeys, getIdToken } from './expense-queries';
import type { ExpenseFormValues } from './expense-form-validation';

export type SubmitPhase = 'idle' | 'uploading' | 'saving';

/**
 * Flujo de GAS-02 en tres pasos: URL firmada -> PUT con los headers devueltos -> POST /expenses con el documentId.
 * Si el PUT ya se hizo y solo falla el guardado, el reintento reutiliza el mismo documentId e Idempotency-Key
 * (no vuelve a subir el archivo ni duplica el gasto). Un 422/503 en la subida permite reintentar.
 */
export function useCreateExpense(context: { companyId: string; branchId: string } | null) {
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<SubmitPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const uploaded = useRef<{ file: File; result: VoucherUploadResult } | null>(null);
  const idempotencyKey = useRef<string>(crypto.randomUUID());

  async function submit(values: ExpenseFormValues): Promise<Expense | null> {
    if (!context || !values.voucher) return null;
    setError(null);
    setVoucherError(null);
    try {
      const idToken = await getIdToken();
      let voucher = uploaded.current && uploaded.current.file === values.voucher ? uploaded.current.result : null;
      if (!voucher) {
        setPhase('uploading');
        try {
          voucher = await uploadVoucher(idToken, context, values.voucher);
        } catch (err) {
          setVoucherError(describeVoucherError(err));
          setPhase('idle');
          return null;
        }
        uploaded.current = { file: values.voucher, result: voucher };
      }
      setPhase('saving');
      const created = await createExpense(
        idToken,
        {
          companyId: context.companyId,
          branchId: context.branchId,
          categoryId: values.categoryId,
          amount: parseAmount(values.amount),
          expenseDate: values.expenseDate,
          description: values.description.trim(),
          voucherDocumentId: voucher.documentId,
          voucherFileType: voucher.contentType,
          ...(values.provider.trim() ? { provider: values.provider.trim() } : {}),
          ...(values.paymentMethod ? { paymentMethod: values.paymentMethod } : {}),
          ...(values.operationNumber.trim() ? { operationNumber: values.operationNumber.trim() } : {}),
          ...(values.vehicleId ? { vehicleId: values.vehicleId } : {}),
        },
        idempotencyKey.current,
      );
      await queryClient.invalidateQueries({ queryKey: expenseKeys.all });
      return created;
    } catch (err) {
      setError(describeExpenseError(err, 'No pudimos registrar el gasto. Intenta de nuevo.'));
      return null;
    } finally {
      setPhase('idle');
    }
  }

  /** Cambiar el archivo descarta la subida previa y el error de comprobante. */
  function resetVoucher() {
    uploaded.current = null;
    setVoucherError(null);
  }

  return { submit, phase, busy: phase !== 'idle', error, voucherError, resetVoucher };
}
