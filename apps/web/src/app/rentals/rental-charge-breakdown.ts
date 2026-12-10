import { formatPen } from './guarantee-breakdown';

/**
 * Punto 12 / H-P1b (10-dic-2026): línea de cobro del alquiler (alquiler base,
 * servicio de conductor de la empresa y reserva aplicada).
 */
export interface RentalChargeBreakdownLine {
  concepto: 'ALQUILER' | 'SERVICIO_CONDUCTOR' | 'RESERVA_APLICADA' | string;
  label: string;
  dailyRate: number | null;
  days: number | null;
  subtotal: number;
  currency: string;
}

export interface BuildChargeBreakdownSummaryInput {
  apiSummaryText?: string | null;
  apiLines?: readonly RentalChargeBreakdownLine[] | null;
  rentalSubtotal?: number | null;
  driverDailyRate?: number | null;
  driverDays?: number | null;
  driverSubtotal?: number | null;
  reservationDiscount?: number | null;
  totalLabel?: 'Total' | 'Total cobrado';
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Formatea un resumen unificado idéntico al del backend:
 * «Alquiler S/ 600.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Reserva aplicada − S/ X · Total S/ 760.00»
 */
export function formatRentalChargeBreakdown(input: BuildChargeBreakdownSummaryInput): string | null {
  if (input.apiSummaryText && input.apiSummaryText.trim().length > 0) {
    return input.apiSummaryText.trim();
  }

  const totalLabel = input.totalLabel ?? 'Total';

  if (input.apiLines && input.apiLines.length > 0) {
    const parts: string[] = [];
    let total = 0;
    for (const line of input.apiLines) {
      total += Number(line.subtotal) || 0;
      if (line.concepto === 'ALQUILER') {
        parts.push(`Alquiler ${formatPen(line.subtotal)}`);
      } else if (line.concepto === 'SERVICIO_CONDUCTOR') {
        const detail =
          line.dailyRate != null && line.days != null
            ? ` (${formatPen(line.dailyRate)} × ${line.days} ${line.days === 1 ? 'día' : 'días'})`
            : '';
        parts.push(`Servicio de conductor ${formatPen(line.subtotal)}${detail}`);
      } else if (line.concepto === 'RESERVA_APLICADA') {
        const abs = Math.abs(line.subtotal);
        if (abs > 0) parts.push(`Reserva aplicada − ${formatPen(abs)}`);
      } else {
        parts.push(`${line.label} ${formatPen(line.subtotal)}`);
      }
    }
    if (parts.length === 0) return null;
    parts.push(`${totalLabel} ${formatPen(Math.max(0, round2(total)))}`);
    return parts.join(' · ');
  }

  const base = typeof input.rentalSubtotal === 'number' && Number.isFinite(input.rentalSubtotal) ? round2(input.rentalSubtotal) : null;
  const days = typeof input.driverDays === 'number' && input.driverDays > 0 ? Math.round(input.driverDays) : null;
  const rate = typeof input.driverDailyRate === 'number' && input.driverDailyRate > 0 ? round2(input.driverDailyRate) : null;
  const driverSub =
    typeof input.driverSubtotal === 'number' && input.driverSubtotal > 0
      ? round2(input.driverSubtotal)
      : rate != null && days != null
        ? round2(rate * days)
        : 0;
  const discount = typeof input.reservationDiscount === 'number' && input.reservationDiscount > 0 ? round2(input.reservationDiscount) : 0;

  if (base === null && driverSub <= 0) return null;

  const parts: string[] = [];
  if (base !== null) parts.push(`Alquiler ${formatPen(base)}`);
  if (driverSub > 0) {
    const detail =
      rate != null && days != null
        ? ` (${formatPen(rate)} × ${days} ${days === 1 ? 'día' : 'días'})`
        : '';
    parts.push(`Servicio de conductor ${formatPen(driverSub)}${detail}`);
  }
  if (discount > 0) {
    parts.push(`Reserva aplicada − ${formatPen(discount)}`);
  }
  const total = Math.max(0, round2((base ?? 0) + driverSub - discount));
  parts.push(`${totalLabel} ${formatPen(total)}`);
  return parts.join(' · ');
}

/** Calcula días de alquiler a partir de startAt y expectedEndAt (mínimo 1 día). */
export function computeRentalDaysFromWindow(startAt?: string | null, expectedEndAt?: string | null): number | null {
  if (!startAt || !expectedEndAt) return null;
  const s = new Date(startAt).getTime();
  const e = new Date(expectedEndAt).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 1;
  return Math.max(1, Math.ceil((e - s) / (24 * 60 * 60 * 1000)));
}
