import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '../shared/payment-proof';

/**
 * Dominio de Pagos y Garantías (PAG-01/PAG-02).
 * Fuente: BDD-PAG-001, SDD-PAG-001, payments.yaml.
 */

export type DepositStatus = 'HELD' | 'RETURNED' | 'RETAINED' | 'PARTIALLY_RETAINED';
export type AdjustmentType = 'DISCOUNT' | 'FULL_RETENTION' | 'RELEASE' | 'IMMOBILIZATION_CHARGE';
export type PaymentMovementSource = 'RESERVATION' | 'GUARANTEE' | 'RENT';

export const DEPOSIT_STATUSES: readonly DepositStatus[] = [
  'HELD',
  'RETURNED',
  'RETAINED',
  'PARTIALLY_RETAINED',
];

export const DEPOSIT_STATUS_LABELS: Record<DepositStatus, string> = {
  HELD: 'En custodia',
  RETURNED: 'Devuelta',
  RETAINED: 'Retenida',
  PARTIALLY_RETAINED: 'Parcialmente retenida',
};

export const ADJUSTMENT_TYPE_LABELS: Record<AdjustmentType, string> = {
  DISCOUNT: 'Descuento sobre la garantía',
  FULL_RETENTION: 'Retención total',
  RELEASE: 'Liberación de fondos',
  IMMOBILIZATION_CHARGE: 'Cargo por inmovilización',
};

export const ADJUSTMENT_TYPES: readonly AdjustmentType[] = [
  'DISCOUNT',
  'FULL_RETENTION',
  'RELEASE',
  'IMMOBILIZATION_CHARGE',
];

export const PAYMENT_MOVEMENT_SOURCES: readonly PaymentMovementSource[] = [
  'RESERVATION',
  'GUARANTEE',
  'RENT',
];

export const PAYMENT_MOVEMENT_SOURCE_LABELS: Record<PaymentMovementSource, string> = {
  RESERVATION: 'Reserva',
  GUARANTEE: 'Garantía',
  RENT: 'Alquiler',
};

/** Estados terminales: no admiten más ajustes ni comandos. BR-PAG fuente: payments.yaml v0.1.0. */
export function isTerminalStatus(status: DepositStatus): boolean {
  return status === 'RETURNED' || status === 'RETAINED' || status === 'PARTIALLY_RETAINED';
}

/** Formato de moneda local (S/ para Perú). */
export function formatCurrency(amount: number | null | undefined, currency = 'PEN'): string {
  if (amount == null) return '—';
  const formatted = amount.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const code = (currency || 'PEN').toUpperCase();
  if (code === 'PEN') return `S/ ${formatted}`;
  if (code === 'USD') return `US$ ${formatted}`;
  return `${code} ${formatted}`;
}

export function formatPaymentMethodLabel(method: string | null | undefined): string {
  if (!method) return '—';
  const key = method.trim().toUpperCase() as PaymentMethod;
  return PAYMENT_METHOD_LABELS[key] ?? method;
}
