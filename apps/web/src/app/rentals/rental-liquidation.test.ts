import { describe, expect, it } from 'vitest';
import { resolveRentalLiquidation } from './rental-liquidation';

describe('resolveRentalLiquidation', () => {
  it('lee los cuatro montos del API desde payments.deposit', () => {
    const r = resolveRentalLiquidation({
      payments: { deposit: { guaranteeAmount: 400, retainedAmount: 100, refundedAmount: 300, extraToCollect: 0 } },
    });
    expect(r).toEqual({ guaranteeAmount: 400, retainedAmount: 100, refundedAmount: 300, extraToCollect: 0 });
  });

  it('cae a returnClosure y a costs.finalTotal para el monto devuelto', () => {
    expect(resolveRentalLiquidation({ returnClosure: { retainedAmount: 50 }, costs: { finalTotal: 350 } })).toMatchObject({
      retainedAmount: 50,
      refundedAmount: 350,
    });
    expect(resolveRentalLiquidation({ payments: { deposit: { returnedAmount: 120 } } }).refundedAmount).toBe(120);
  });

  it('devuelve null (nunca 0) cuando la devolución aún no está liquidada', () => {
    expect(resolveRentalLiquidation({ costs: {}, payments: { deposit: null }, returnClosure: null })).toEqual({
      guaranteeAmount: null,
      retainedAmount: null,
      refundedAmount: null,
      extraToCollect: null,
    });
  });

  it('respeta el 0 cuando la garantía se retuvo por completo', () => {
    expect(
      resolveRentalLiquidation({ payments: { deposit: { guaranteeAmount: 400, retainedAmount: 400, refundedAmount: 0 } } }).refundedAmount,
    ).toBe(0);
  });
});
