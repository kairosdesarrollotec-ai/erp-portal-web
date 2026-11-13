import { describe, it, expect } from 'vitest';
import {
  MAX_VOUCHER_BYTES,
  categoryRequiresVehicle,
  formatPen,
  parseAmount,
  suggestCategoryCode,
  validateAmount,
  validateDescription,
  validateExpenseDate,
  validateVoidReason,
  validateVoucherFile,
} from './expense-domain';

describe('expense-domain (BR-GAS)', () => {
  it('BR-GAS-002: monto mayor que cero con hasta 2 decimales', () => {
    expect(validateAmount('')).toMatch(/Ingresa el monto/);
    expect(validateAmount('0')).toMatch(/mayor que cero/);
    expect(validateAmount('0.00')).toMatch(/mayor que cero/);
    expect(validateAmount('-5')).toMatch(/hasta 2 decimales/);
    expect(validateAmount('10.123')).toMatch(/hasta 2 decimales/);
    expect(validateAmount('abc')).toMatch(/hasta 2 decimales/);
    expect(validateAmount('180.50')).toBeNull();
    expect(validateAmount('180,5')).toBeNull();
    expect(validateAmount('7')).toBeNull();
  });

  it('parseAmount normaliza coma y redondea a 2 decimales', () => {
    expect(parseAmount('180,5')).toBe(180.5);
    expect(parseAmount(' 12.30 ')).toBe(12.3);
  });

  it('BR-GAS-003: la fecha no puede ser futura (día de Lima)', () => {
    expect(validateExpenseDate('', '2026-11-04')).toMatch(/Selecciona/);
    expect(validateExpenseDate('2026-11-05', '2026-11-04')).toMatch(/futura/);
    expect(validateExpenseDate('2026-11-04', '2026-11-04')).toBeNull();
    expect(validateExpenseDate('2026-10-01', '2026-11-04')).toBeNull();
  });

  it('descripción de 5 a 500 caracteres', () => {
    expect(validateDescription('abcd')).toMatch(/al menos 5/);
    expect(validateDescription('    abc  ')).toMatch(/al menos 5/);
    expect(validateDescription('abcde')).toBeNull();
    expect(validateDescription('a'.repeat(500))).toBeNull();
    expect(validateDescription('a'.repeat(501))).toMatch(/500/);
  });

  it('BR-GAS-006: motivo de anulación de al menos 5 caracteres', () => {
    expect(validateVoidReason('  ab ')).toMatch(/al menos 5/);
    expect(validateVoidReason('error de monto')).toBeNull();
  });

  it('BR-GAS-004: comprobante obligatorio, JPEG/PNG/PDF y máximo 12 MB', () => {
    expect(validateVoucherFile(null)).toMatch(/Adjunta/);
    expect(validateVoucherFile({ type: 'image/gif', size: 100 })).toMatch(/JPEG, PNG o un PDF/);
    expect(validateVoucherFile({ type: 'application/pdf', size: 0 })).toMatch(/vacío/);
    expect(validateVoucherFile({ type: 'image/png', size: MAX_VOUCHER_BYTES + 1 })).toMatch(/12 MB/);
    expect(validateVoucherFile({ type: 'image/jpeg', size: MAX_VOUCHER_BYTES })).toBeNull();
    expect(validateVoucherFile({ type: 'application/pdf', size: 1024 })).toBeNull();
  });

  it('BR-GAS-005: el grupo Mantenimiento (o requiresVehicle) exige vehículo', () => {
    expect(categoryRequiresVehicle(undefined)).toBe(false);
    expect(categoryRequiresVehicle({ group: 'SERVICIOS_BASICOS', requiresVehicle: false })).toBe(false);
    expect(categoryRequiresVehicle({ group: 'MANTENIMIENTO_VEHICULO', requiresVehicle: false })).toBe(true);
    expect(categoryRequiresVehicle({ group: 'OTROS', requiresVehicle: true })).toBe(true);
  });

  it('formatPen usa soles con 2 decimales', () => {
    expect(formatPen(180.5)).toMatch(/S\/\s?180\.50/);
  });

  it('suggestCategoryCode quita tildes y separa con guion bajo', () => {
    expect(suggestCategoryCode('Taller mecánico y mano de obra')).toBe('TALLER_MECANICO_Y_MANO_DE_OBRA');
    expect(suggestCategoryCode('  Envío de repuestos ')).toBe('ENVIO_DE_REPUESTOS');
  });
});
