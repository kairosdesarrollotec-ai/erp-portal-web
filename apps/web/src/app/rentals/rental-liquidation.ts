/**
 * Liquidación de la garantía tal como la entrega el API (rentals.yaml / returns.yaml, ronda 2):
 * `guaranteeAmount`, `retainedAmount`, `refundedAmount` y `extraToCollect`.
 * Se leen primero de `payments.deposit`, luego de `returnClosure` y, para el monto devuelto,
 * de `costs.finalTotal` (que el API iguala a `refundedAmount` en devoluciones cerradas).
 * `null` significa «aún sin liquidar» y nunca se muestra como cero.
 */
export interface RentalLiquidation {
  guaranteeAmount: number | null;
  retainedAmount: number | null;
  refundedAmount: number | null;
  extraToCollect: number | null;
}

type AmountBag = object | null | undefined;

function pick(sources: AmountBag[], key: string): number | null {
  for (const source of sources) {
    const value = (source as Record<string, unknown> | null | undefined)?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
}

export function resolveRentalLiquidation(file: {
  costs?: AmountBag;
  payments?: { deposit?: AmountBag } | null;
  returnClosure?: AmountBag;
}): RentalLiquidation {
  const sources: AmountBag[] = [file.payments?.deposit, file.returnClosure, file.costs];
  return {
    guaranteeAmount: pick(sources, 'guaranteeAmount'),
    retainedAmount: pick(sources, 'retainedAmount'),
    refundedAmount: pick(sources, 'refundedAmount') ?? pick(sources, 'returnedAmount') ?? pick([file.costs], 'finalTotal'),
    extraToCollect: pick(sources, 'extraToCollect'),
  };
}
