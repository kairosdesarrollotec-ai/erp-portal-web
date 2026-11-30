import { describe, it, expect } from 'vitest';
import {
  destinationAccountError,
  emptyPaymentDraft,
  requiresDestinationAccount,
  toGuaranteePaymentBody,
  toRentPaymentBody,
} from './payment-proof';

describe('cuenta destino (Ola 2)', () => {
  it('solo transferencia y depósito exigen cuenta destino', () => {
    expect(requiresDestinationAccount('TRANSFERENCIA')).toBe(true);
    expect(requiresDestinationAccount('DEPOSITO')).toBe(true);
    for (const m of ['PLIN', 'YAPE', 'EFECTIVO', 'POS'] as const) expect(requiresDestinationAccount(m)).toBe(false);
  });

  it('destinationAccountError avisa solo si el método la exige y no se eligió', () => {
    expect(destinationAccountError('TRANSFERENCIA', '')).toBe('Selecciona la cuenta bancaria destino.');
    expect(destinationAccountError('TRANSFERENCIA', 'acc-1')).toBeUndefined();
    expect(destinationAccountError('EFECTIVO', '')).toBeUndefined();
  });
});

describe('toRentPaymentBody', () => {
  it('arma el cobro del alquiler con monto a 2 decimales, pagador titular y cuenta destino', () => {
    const draft = { ...emptyPaymentDraft('450'), operationNumber: ' OP-1 ' };
    expect(toRentPaymentBody(draft, 'Carlos Vega', 'doc-1', 'acc-2')).toEqual({
      method: 'TRANSFERENCIA',
      amount: '450.00',
      currency: 'PEN',
      operationNumber: 'OP-1',
      payerName: 'Carlos Vega',
      destinationBankAccountId: 'acc-2',
      voucherDocumentId: 'doc-1',
    });
  });

  it('con agente externo envía su nombre y documento; sin cuenta ni voucher los omite', () => {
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

describe('toGuaranteePaymentBody con cuenta destino', () => {
  it('incluye destinationBankAccountId solo cuando se elige', () => {
    const draft = { ...emptyPaymentDraft(), operationNumber: 'OP-9' };
    expect(toGuaranteePaymentBody(draft, 'Carlos Vega', 'doc-2', 'acc-1')).toMatchObject({ destinationBankAccountId: 'acc-1' });
    expect(toGuaranteePaymentBody(draft, 'Carlos Vega', 'doc-2')).not.toHaveProperty('destinationBankAccountId');
  });
});
