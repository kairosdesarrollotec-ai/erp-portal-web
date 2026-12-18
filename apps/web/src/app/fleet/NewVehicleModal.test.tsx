import { describe, expect, it } from 'vitest';
import { vehicleSchema } from './vehicle-form-schema';

describe('NewVehicleModal - vehicleSchema validation (DEC-FLT-FUEL-001)', () => {
  const baseValid = {
    plate: 'ABC-123',
    brand: 'Toyota',
    model: 'Yaris',
    year: '2023',
    color: 'Blanco',
    category: 'Sedan',
    status: 'AVAILABLE' as const,
    dailyRate: '150',
    depositMinimum: '500',
    passengerCapacity: '5',
    seatCount: '5',
    fuelPenaltyPerLine: '35',
    fuelMaxLines: '16',
  };

  it('valida exitosamente cuando fuelPenaltyPerLine es un número positivo', () => {
    const result = vehicleSchema.safeParse(baseValid);
    expect(result.success).toBe(true);
  });

  it('falla cuando fuelPenaltyPerLine está vacío', () => {
    const result = vehicleSchema.safeParse({ ...baseValid, fuelPenaltyPerLine: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('El precio por línea de combustible es obligatorio.');
    }
  });

  it('falla cuando fuelPenaltyPerLine es cero o negativo', () => {
    const zeroResult = vehicleSchema.safeParse({ ...baseValid, fuelPenaltyPerLine: '0' });
    expect(zeroResult.success).toBe(false);
    if (!zeroResult.success) {
      expect(zeroResult.error.issues[0].message).toBe('La multa por línea faltante debe ser un monto mayor a 0.');
    }

    const negResult = vehicleSchema.safeParse({ ...baseValid, fuelPenaltyPerLine: '-10' });
    expect(negResult.success).toBe(false);
    if (!negResult.success) {
      expect(negResult.error.issues[0].message).toBe('La multa por línea faltante debe ser un monto mayor a 0.');
    }
  });

  it('exige el máximo de líneas del medidor (entero entre 1 y 64)', () => {
    const empty = vehicleSchema.safeParse({ ...baseValid, fuelMaxLines: '' });
    expect(empty.success).toBe(false);
    if (!empty.success) {
      expect(empty.error.issues[0].message).toBe('El máximo de líneas del medidor de combustible es obligatorio.');
    }
    for (const bad of ['0', '65', '8.5', '-4', 'abc']) {
      expect(vehicleSchema.safeParse({ ...baseValid, fuelMaxLines: bad }).success).toBe(false);
    }
    for (const ok of ['1', '8', '12', '16', '64']) {
      expect(vehicleSchema.safeParse({ ...baseValid, fuelMaxLines: ok }).success).toBe(true);
    }
  });

  it('la transmisión es opcional en el esquema (se exige al crear desde el formulario) y solo admite MANUAL o AUTOMATIC', () => {
    expect(vehicleSchema.safeParse(baseValid).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseValid, transmission: '' }).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseValid, transmission: 'MANUAL' }).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseValid, transmission: 'AUTOMATIC' }).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseValid, transmission: 'CVT' }).success).toBe(false);
  });
});
