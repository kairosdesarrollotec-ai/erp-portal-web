import { PAYMENT_METHOD_LABELS, type PaymentMethod } from '../shared/payment-proof';

/**
 * Dominio de Pagos y Garantías (PAG-01/PAG-02).
 * Fuente: BDD-PAG-001, SDD-PAG-001, payments.yaml.
 */

export type DepositStatus = 'HELD' | 'RETURNED' | 'RETAINED' | 'PARTIALLY_RETAINED';
export type AdjustmentType = 'DISCOUNT' | 'FULL_RETENTION' | 'RELEASE' | 'IMMOBILIZATION_CHARGE';
export type PaymentMovementSource = 'RESERVATION' | 'GUARANTEE' | 'RENT' | 'PENDING_CHARGE';
export type PendingChargeStatus = 'PENDING' | 'PAID' | 'WAIVED';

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
  'PENDING_CHARGE',
];

export const PAYMENT_MOVEMENT_SOURCE_LABELS: Record<PaymentMovementSource, string> = {
  RESERVATION: 'Reserva',
  GUARANTEE: 'Garantía',
  RENT: 'Alquiler',
  PENDING_CHARGE: 'Cargo pendiente',
};

export const PENDING_CHARGE_STATUS_LABELS: Record<PendingChargeStatus, string> = {
  PENDING: 'Pendiente',
  PAID: 'Cobrado',
  WAIVED: 'Exonerado',
};

const PENDING_CHARGE_CONCEPT_LABELS: Record<string, string> = {
  MULTA_COMBUSTIBLE: 'Multa de combustible',
  DANOS: 'Daños',
  DAÑOS: 'Daños',
  RETRASO: 'Retraso',
  PARALIZACION: 'Paralización',
  EXCEDENTE_GARANTIA: 'Saldo tras retención de garantía',
};

export function formatPendingChargeConceptLabel(concept: string | null | undefined, apiLabel?: string | null): string {
  if (apiLabel && apiLabel.trim().length > 0) return apiLabel.trim();
  if (!concept) return 'Cargo adicional';
  return PENDING_CHARGE_CONCEPT_LABELS[concept.trim().toUpperCase()] ?? 'Cargo adicional';
}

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
