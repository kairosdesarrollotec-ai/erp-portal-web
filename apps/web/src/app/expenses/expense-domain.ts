import type { components } from '../../api/expenses.generated';
import { limaToday } from '../shared/lima-time';

/** Reglas de Gastos (BR-GAS-001..011, expenses.yaml 0.2.1) en funciones puras, sin dependencias de pantalla. */
export type ExpenseStatus = components['schemas']['ExpenseStatus'];
export type ExpenseCategoryGroup = components['schemas']['ExpenseCategoryGroup'];
export type ExpensePaymentMethod = components['schemas']['ExpensePaymentMethod'];
export type VoucherContentType = components['schemas']['RequestExpenseVoucherUploadUrlRequest']['contentType'];

export const EXPENSE_STATUS_LABELS: Record<ExpenseStatus, string> = { ACTIVE: 'Vigente', VOIDED: 'Anulado' };

export const CATEGORY_GROUPS: readonly ExpenseCategoryGroup[] = ['SERVICIOS_BASICOS', 'MANTENIMIENTO_VEHICULO', 'OTROS'];
export const CATEGORY_GROUP_LABELS: Record<ExpenseCategoryGroup, string> = {
  SERVICIOS_BASICOS: 'Servicios básicos',
  MANTENIMIENTO_VEHICULO: 'Mantenimiento de vehículos',
  OTROS: 'Otros',
};

export const PAYMENT_METHODS: readonly ExpensePaymentMethod[] = ['TRANSFERENCIA', 'DEPOSITO', 'PLIN', 'YAPE', 'EFECTIVO', 'POS'];
export const PAYMENT_METHOD_LABELS: Record<ExpensePaymentMethod, string> = {
  TRANSFERENCIA: 'Transferencia',
  DEPOSITO: 'Depósito',
  PLIN: 'Plin',
  YAPE: 'Yape',
  EFECTIVO: 'Efectivo',
  POS: 'POS',
};

export const DESCRIPTION_MIN = 5;
export const DESCRIPTION_MAX = 500;
export const VOID_REASON_MIN = 5;
/** Tope del comprobante: 12 MB (cabecera `x-goog-content-length-range: 1,12582912`). */
export const MAX_VOUCHER_BYTES = 12 * 1024 * 1024;
export const VOUCHER_TYPES: readonly VoucherContentType[] = ['image/jpeg', 'image/png', 'application/pdf'];
export const VOUCHER_ACCEPT = VOUCHER_TYPES.join(',');

const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 });
export function formatPen(value: number): string {
  return money.format(value);
}

/** Una categoría exige vehículo si su grupo es Mantenimiento o el backend lo marca (BR-GAS-005). */
export function categoryRequiresVehicle(category: { group: ExpenseCategoryGroup; requiresVehicle: boolean } | undefined): boolean {
  return Boolean(category && (category.requiresVehicle || category.group === 'MANTENIMIENTO_VEHICULO'));
}

/** Monto > 0 con a lo sumo 2 decimales (BR-GAS-002). Devuelve error en español o null. */
export function validateAmount(raw: string): string | null {
  const text = raw.trim().replace(',', '.');
  if (!text) return 'Ingresa el monto.';
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return 'El monto debe ser un número con hasta 2 decimales.';
  if (Number(text) <= 0) return 'El monto debe ser mayor que cero.';
  return null;
}

export function parseAmount(raw: string): number {
  return Math.round(Number(raw.trim().replace(',', '.')) * 100) / 100;
}

/** La fecha no puede ser futura respecto al día de Lima (BR-GAS-003). */
export function validateExpenseDate(value: string, today: string = limaToday()): string | null {
  if (!value) return 'Selecciona la fecha del gasto.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'La fecha no es válida.';
  if (value > today) return 'La fecha del gasto no puede ser futura (día de Lima).';
  return null;
}

export function validateDescription(raw: string): string | null {
  const length = raw.trim().length;
  if (length < DESCRIPTION_MIN) return `La descripción debe tener al menos ${DESCRIPTION_MIN} caracteres.`;
  if (length > DESCRIPTION_MAX) return `La descripción admite hasta ${DESCRIPTION_MAX} caracteres.`;
  return null;
}

export function validateVoidReason(raw: string): string | null {
  return raw.trim().length < VOID_REASON_MIN ? `El motivo debe tener al menos ${VOID_REASON_MIN} caracteres.` : null;
}

/** Validación del comprobante en el cliente: JPEG, PNG o PDF, máximo 12 MB (BR-GAS-004). */
export function validateVoucherFile(file: { type: string; size: number } | null): string | null {
  if (!file) return 'Adjunta el comprobante del gasto.';
  if (!VOUCHER_TYPES.includes(file.type as VoucherContentType)) return 'El comprobante debe ser una imagen JPEG, PNG o un PDF.';
  if (file.size <= 0) return 'El archivo del comprobante está vacío.';
  if (file.size > MAX_VOUCHER_BYTES) return 'El comprobante supera el máximo de 12 MB.';
  return null;
}

/** Código sugerido para una categoría nueva: MAYÚSCULAS sin tildes, separado por guion bajo (p. ej. TALLER_MECANICO). */
export function suggestCategoryCode(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function validateCategoryName(raw: string): string | null {
  const length = raw.trim().length;
  if (length < 2) return 'El nombre debe tener al menos 2 caracteres.';
  if (length > 80) return 'El nombre admite hasta 80 caracteres.';
  return null;
}
