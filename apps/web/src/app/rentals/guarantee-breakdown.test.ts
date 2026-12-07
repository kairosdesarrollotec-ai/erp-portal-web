import { describe, it, expect } from 'vitest';
import { computeGuaranteeBreakdown, isReservationCreditApplied } from './guarantee-breakdown';

const credit = (amount: string, applied = true) => ({
  reservationId: 'r', applied, reason: applied ? 'APPLIED' : 'RESERVATION_NOT_ACTIVE', creditAmount: amount, currency: 'PEN',
});

const apiCredit = (amount: string, applicable = true, reason = applicable ? 'APPLIED' : 'RESERVATION_NOT_ACTIVE') => ({
  reservationId: applicable ? 'r' : null, applicable, reason, amount, currency: 'PEN',
});

describe('computeGuaranteeBreakdown', () => {
  it('reserva estandar S/300 sobre S/1000', () => {
    expect(computeGuaranteeBreakdown(1000, credit('300.00'))).toEqual({ total: 1000, credit: 300, toCollect: 700 });
  });
  it('W1: lee el formato real del contrato OpenAPI (applicable + amount) con S/300 sobre S/800', () => {
    expect(isReservationCreditApplied(apiCredit('300.00', true))).toBe(true);
    expect(computeGuaranteeBreakdown(800, apiCredit('300.00', true))).toEqual({ total: 800, credit: 300, toCollect: 500 });
  });
  it('W1: cuando el API ya devuelve deposit.reservationCreditAmount y deposit.amountCollected los muestra sin recalcular', () => {
    expect(
      computeGuaranteeBreakdown(999, null, {
        id: 'dep-1',
        originalAmount: '800.00',
        currency: 'PEN',
        reservationCreditAmount: '300.00',
        amountCollected: '500.00',
        status: 'HELD',
        createdAt: '2026-12-07T00:00:00Z',
      }),
    ).toEqual({ total: 800, credit: 300, toCollect: 500 });
  });
  it('alquiler directo sin credito', () => {
    expect(computeGuaranteeBreakdown(1000, null)).toEqual({ total: 1000, credit: 0, toCollect: 1000 });
  });
  it('credito no aplicado (cancelada) cobra todo', () => {
    expect(computeGuaranteeBreakdown(1000, credit('300.00', false)).toCollect).toBe(1000);
    expect(computeGuaranteeBreakdown(1000, apiCredit('300.00', false)).toCollect).toBe(1000);
  });
  it('monto no estandar', () => {
    expect(computeGuaranteeBreakdown(1000, credit('450.00')).toCollect).toBe(550);
  });
  it('credito mayor que la garantia: el traslado se acota y no hay saldo a favor', () => {
    expect(computeGuaranteeBreakdown(200, credit('300.00'))).toEqual({ total: 200, credit: 200, toCollect: 0 });
  });
  it('sin monto digitado', () => {
    expect(computeGuaranteeBreakdown(null, credit('300.00')).toCollect).toBe(0);
  });
});
