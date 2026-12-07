import type { RentalDepositResponse, ReservationCreditResponse } from './rentals-client';

export interface GuaranteeBreakdown {
  total: number;
  credit: number;
  toCollect: number;
}

/**
 * Lee si el crédito de reserva aplica según la respuesta de la API.
 * El contrato OpenAPI devuelve `applicable` (y `amount`); se mantiene `applied` / `creditAmount` como respaldo.
 */
export function isReservationCreditApplied(credit: ReservationCreditResponse | null | undefined): boolean {
  if (!credit) return false;
  if (typeof credit.applicable === 'boolean') return credit.applicable;
  return credit.applied === true;
}

/** Monto del crédito de reserva devuelto por la API (0 si no aplica). */
export function getReservationCreditAmount(credit: ReservationCreditResponse | null | undefined): number {
  if (!isReservationCreditApplied(credit)) return 0;
  const raw = credit?.amount ?? credit?.creditAmount;
  const parsed = raw != null ? parseFloat(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
}

/**
 * La reserva se traslada a la garantía; se cobra la diferencia.
 * Si el API ya devolvió el depósito con `reservationCreditAmount` y `amountCollected`, muestra esos valores tal cual
 * sin recalcular en la web. Antes de formalizar, presenta el desglose a partir del monto de garantía y `reservationCredit`.
 */
export function computeGuaranteeBreakdown(
  total: number | null,
  credit: ReservationCreditResponse | null,
  deposit?: RentalDepositResponse | null,
): GuaranteeBreakdown {
  if (deposit && deposit.reservationCreditAmount != null && deposit.amountCollected != null) {
    const depTotal = parseFloat(deposit.originalAmount);
    const depCredit = parseFloat(deposit.reservationCreditAmount);
    const depCollected = parseFloat(deposit.amountCollected);
    return {
      total: Number.isFinite(depTotal) ? depTotal : 0,
      credit: Number.isFinite(depCredit) ? depCredit : 0,
      toCollect: Number.isFinite(depCollected) ? depCollected : 0,
    };
  }
  const t = total != null && Number.isFinite(total) ? Math.round(total * 100) : 0;
  const c = Math.round(getReservationCreditAmount(credit) * 100);
  return {
    total: t / 100,
    credit: Math.min(c, t) / 100,
    toCollect: Math.max(t - c, 0) / 100,
  };
}

export function formatPen(n: number): string {
  return `S/ ${n.toFixed(2)}`;
}
