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

/** C1 Ronda 4 (11-dic-2026): forma real devuelta por GET /rentals/:id (`chargeBreakdown`). */
export interface RentalChargeBreakdownPayload {
  currency?: string | null;
  rentalSubtotal?: number | null;
  companyDriverSubtotal?: number | null;
  /** Compatibilidad con pruebas previas que enviaban `driverSubtotal` / `total`. */
  driverSubtotal?: number | null;
  reservationCreditApplied?: number | null;
  totalExpected?: number | null;
  total?: number | null;
  lines?: readonly RentalChargeBreakdownLine[] | null;
  summaryText?: string | null;
}

export interface BuildChargeBreakdownSummaryInput {
  apiSummaryText?: string | null;
  apiBreakdown?: RentalChargeBreakdownPayload | readonly RentalChargeBreakdownLine[] | null;
  apiLines?: readonly RentalChargeBreakdownLine[] | RentalChargeBreakdownPayload | null;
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

function extractApiBreakdown(
  source: RentalChargeBreakdownPayload | readonly RentalChargeBreakdownLine[] | null | undefined,
): {
  summaryText: string | null;
  lines: readonly RentalChargeBreakdownLine[] | null;
  rentalSubtotal: number | null;
  companyDriverSubtotal: number | null;
  reservationCreditApplied: number | null;
  totalExpected: number | null;
} {
  if (!source) {
    return {
      summaryText: null,
      lines: null,
      rentalSubtotal: null,
      companyDriverSubtotal: null,
      reservationCreditApplied: null,
      totalExpected: null,
    };
  }
  if (Array.isArray(source)) {
    return {
      summaryText: null,
      lines: source,
      rentalSubtotal: null,
      companyDriverSubtotal: null,
      reservationCreditApplied: null,
      totalExpected: null,
    };
  }
  const obj = source as RentalChargeBreakdownPayload;
  const driverVal = obj.companyDriverSubtotal ?? obj.driverSubtotal;
  const totalVal = obj.totalExpected ?? obj.total;
  return {
    summaryText: typeof obj.summaryText === 'string' && obj.summaryText.trim().length > 0 ? obj.summaryText.trim() : null,
    lines: Array.isArray(obj.lines) ? obj.lines : null,
    rentalSubtotal: typeof obj.rentalSubtotal === 'number' && Number.isFinite(obj.rentalSubtotal) ? obj.rentalSubtotal : null,
    companyDriverSubtotal: typeof driverVal === 'number' && Number.isFinite(driverVal) ? driverVal : null,
    reservationCreditApplied:
      typeof obj.reservationCreditApplied === 'number' && Number.isFinite(obj.reservationCreditApplied)
        ? obj.reservationCreditApplied
        : null,
    totalExpected: typeof totalVal === 'number' && Number.isFinite(totalVal) ? totalVal : null,
  };
}

/**
 * Formatea un resumen unificado idéntico al del backend:
 * «Alquiler S/ 600.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Reserva aplicada − S/ X · Total S/ 760.00»
 */
export function formatRentalChargeBreakdown(input: BuildChargeBreakdownSummaryInput): string | null {
  if (input.apiSummaryText && input.apiSummaryText.trim().length > 0) {
    return input.apiSummaryText.trim();
  }

  const fromBreakdown = extractApiBreakdown(input.apiBreakdown);
  const fromLines = extractApiBreakdown(input.apiLines);
  const resolvedSummaryText = fromBreakdown.summaryText ?? fromLines.summaryText;
  if (resolvedSummaryText) {
    return resolvedSummaryText;
  }

  const totalLabel = input.totalLabel ?? 'Total';
  const resolvedLines = fromBreakdown.lines ?? fromLines.lines;
  const apiTotalExpected = fromBreakdown.totalExpected ?? fromLines.totalExpected;

  if (resolvedLines && resolvedLines.length > 0) {
    const parts: string[] = [];
    let summed = 0;
    for (const line of resolvedLines) {
      summed += Number(line.subtotal) || 0;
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
    const resolvedTotal = apiTotalExpected !== null ? Math.max(0, round2(apiTotalExpected)) : Math.max(0, round2(summed));
    parts.push(`${totalLabel} ${formatPen(resolvedTotal)}`);
    return parts.join(' · ');
  }

  const fallbackBase = input.rentalSubtotal ?? fromBreakdown.rentalSubtotal ?? fromLines.rentalSubtotal;
  const base = typeof fallbackBase === 'number' && Number.isFinite(fallbackBase) ? round2(fallbackBase) : null;
  const days = typeof input.driverDays === 'number' && input.driverDays > 0 ? Math.round(input.driverDays) : null;
  const rate = typeof input.driverDailyRate === 'number' && input.driverDailyRate > 0 ? round2(input.driverDailyRate) : null;
  const apiDriverSub = fromBreakdown.companyDriverSubtotal ?? fromLines.companyDriverSubtotal;
  const driverSub =
    typeof apiDriverSub === 'number' && apiDriverSub > 0
      ? round2(apiDriverSub)
      : typeof input.driverSubtotal === 'number' && input.driverSubtotal > 0
        ? round2(input.driverSubtotal)
        : rate != null && days != null
          ? round2(rate * days)
          : 0;
  const apiDiscount = fromBreakdown.reservationCreditApplied ?? fromLines.reservationCreditApplied;
  const discount =
    typeof apiDiscount === 'number' && apiDiscount > 0
      ? round2(apiDiscount)
      : typeof input.reservationDiscount === 'number' && input.reservationDiscount > 0
        ? round2(input.reservationDiscount)
        : 0;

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
  const total =
    apiTotalExpected !== null
      ? Math.max(0, round2(apiTotalExpected))
      : Math.max(0, round2((base ?? 0) + driverSub - discount));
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
