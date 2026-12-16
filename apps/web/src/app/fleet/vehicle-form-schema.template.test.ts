import { describe, expect, it } from 'vitest';
import { vehicleSchema } from './vehicle-form-schema';

const base = {
  plate: 'ABC-123',
  brand: 'TOYOTA',
  model: 'HILUX',
  year: '2024',
  color: 'BLANCO',
  category: 'PICKUP',
  status: 'AVAILABLE' as const,
  dailyRate: '250',
  depositMinimum: '500',
  passengerCapacity: '5',
  seatCount: '5',
  fuelPenaltyPerLine: '35',
  fuelMaxLines: '16',
};

describe('vehicleSchema - datos de plantilla del contrato (#64/#79)', () => {
  it('acepta el formulario sin datos de plantilla (todos son opcionales)', () => {
    expect(vehicleSchema.safeParse(base).success).toBe(true);
  });

  it('acepta datos de plantilla válidos', () => {
    const result = vehicleSchema.safeParse({
      ...base,
      chassisSerial: 'JTFHX02P100123456',
      engineNumber: '1KD1234567',
      bodyType: 'Camioneta pickup',
      internalCode: 'V3',
      initialOdometerKm: '15250',
      washPrice: '25.50',
      extensionRate1To3Hours: '40',
      extensionRate4To5Hours: '80',
      kmPerDay: '200',
      kmPenaltyPerKm: '1.5',
    });
    expect(result.success).toBe(true);
  });

  it('rechaza kilometraje inicial negativo o decimal', () => {
    expect(vehicleSchema.safeParse({ ...base, initialOdometerKm: '-1' }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...base, initialOdometerKm: '10.5' }).success).toBe(false);
  });

  it('rechaza montos negativos y textos demasiado largos', () => {
    expect(vehicleSchema.safeParse({ ...base, washPrice: '-5' }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...base, internalCode: 'X'.repeat(21) }).success).toBe(false);
  });
});
