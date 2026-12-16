import { describe, it, expect } from 'vitest';
import {
  emptyPaymentDraft,
  hasPaymentErrors,
  PAYMENT_METHODS,
  toGuaranteePaymentBody,
  toRentPaymentBody,
  validatePaymentDraft,
} from './payment-proof';

const validVoucher = () => new File(['img'], 'voucher.png', { type: 'image/png' });

describe('validatePaymentDraft', () => {
  it.each(PAYMENT_METHODS)('exige voucher adjunto con cualquier método (%s)', (method) => {
    const draft = { ...emptyPaymentDraft('450.00'), method, operationNumber: 'OP-1', file: null };
    const errors = validatePaymentDraft(draft, { requireAmount: true });
    expect(errors.file).toMatch(/Adjunta el comprobante/i);
    expect(hasPaymentErrors(errors)).toBe(true);
  });

  it('permite EFECTIVO sin número de operación cuando tiene voucher adjunto', () => {
    const draft = { ...emptyPaymentDraft('450.00'), method: 'EFECTIVO' as const, operationNumber: '', file: validVoucher() };
    const errors = validatePaymentDraft(draft, { requireAmount: true });
    expect(errors).toEqual({});
    expect(hasPaymentErrors(errors)).toBe(false);
  });

  it.each(PAYMENT_METHODS.filter((m) => m !== 'EFECTIVO'))(
    'exige número de operación cuando el método no es EFECTIVO (%s)',
    (method) => {
      const draft = { ...emptyPaymentDraft('450.00'), method, operationNumber: '   ', file: validVoucher() };
      const errors = validatePaymentDraft(draft, { requireAmount: true });
      expect(errors.operationNumber).toMatch(/número de operación/i);
      expect(errors.file).toBeUndefined();
      expect(hasPaymentErrors(errors)).toBe(true);
    },
  );
});

describe('toRentPaymentBody', () => {
  it('arma el cobro del alquiler con monto a 2 decimales y pagador titular, sin cuenta destino', () => {
    const draft = { ...emptyPaymentDraft('450'), operationNumber: ' OP-1 ' };
    const body = toRentPaymentBody(draft, 'Carlos Vega', 'doc-1');
    expect(body).toEqual({
      method: 'TRANSFERENCIA',
      amount: '450.00',
      currency: 'PEN',
      operationNumber: 'OP-1',
      payerName: 'Carlos Vega',
      voucherDocumentId: 'doc-1',
    });
    expect(body).not.toHaveProperty('destinationBankAccountId');
    expect(body).not.toHaveProperty('destinationBankName');
    expect(body).not.toHaveProperty('destinationAccountNumber');
  });

  it('con agente externo envía su nombre y documento; sin voucher lo omite', () => {
    const draft = {
      ...emptyPaymentDraft('100.5'),
      method: 'YAPE' as const,
      payerType: 'AGENTE_EXTERNO' as const,
      payerName: 'Luis Soto',
      payerDocumentNumber: '12345678',
    };
    const body = toRentPaymentBody(draft, 'Carlos Vega');
    expect(body).toEqual({
      method: 'YAPE',
      amount: '100.50',
      currency: 'PEN',
      payerName: 'Luis Soto',
      payerDocumentNumber: '12345678',
    });
    expect(body).not.toHaveProperty('destinationBankAccountId');
    expect(body).not.toHaveProperty('voucherDocumentId');
  });
});

describe('toGuaranteePaymentBody', () => {
  it('arma el pago de garantía sin campos de cuenta destino', () => {
    const draft = { ...emptyPaymentDraft(), operationNumber: 'OP-9' };
    const body = toGuaranteePaymentBody(draft, 'Carlos Vega', 'doc-2');
    expect(body).toEqual({
      method: 'TRANSFERENCIA',
      operationNumber: 'OP-9',
      payerName: 'Carlos Vega',
      payerIsExternalAgent: false,
      voucherDocumentId: 'doc-2',
    });
    expect(body).not.toHaveProperty('destinationBankAccountId');
    expect(body).not.toHaveProperty('destinationBankName');
    expect(body).not.toHaveProperty('destinationAccountNumber');
  });

  it('fase 1: valida formato del nº de operación y máximo 2 decimales en el monto', () => {
    const base = { ...emptyPaymentDraft('450.123'), operationNumber: '#@', file: validVoucher() };
    const errors = validatePaymentDraft(base, { requireAmount: true });
    expect(errors.amount).toMatch(/2 decimales/);
    expect(errors.operationNumber).toMatch(/entre 3 y 30 caracteres/);
  });

  it('pago dividido: el segundo medio exige monto menor al total y nº de operación distinto', () => {
    const draft = {
      ...emptyPaymentDraft('450.00'),
      operationNumber: 'OP-100',
      file: validVoucher(),
      secondary: { method: 'TRANSFERENCIA' as const, amount: '450.00', operationNumber: 'op-100', file: validVoucher() },
    };
    const errors = validatePaymentDraft(draft, { requireAmount: true });
    expect(errors.secondaryAmount).toMatch(/menor que el total/);
    expect(errors.secondaryOperationNumber).toMatch(/propio número de operación/);
    const ok = validatePaymentDraft(
      { ...draft, secondary: { ...draft.secondary, amount: '150.00', operationNumber: 'OP-200' } },
      { requireAmount: true },
    );
    expect(ok.secondaryAmount).toBeUndefined();
    expect(ok.secondaryOperationNumber).toBeUndefined();
  });
});
