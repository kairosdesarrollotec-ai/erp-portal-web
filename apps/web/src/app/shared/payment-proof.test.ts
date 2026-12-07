import { describe, it, expect } from 'vitest';
import {
  emptyPaymentDraft,
  toGuaranteePaymentBody,
  toRentPaymentBody,
} from './payment-proof';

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
});
