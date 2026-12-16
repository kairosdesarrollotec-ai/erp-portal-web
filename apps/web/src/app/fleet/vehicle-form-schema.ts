import { z } from 'zod';

export const vehicleSchema = z.object({
  plate: z.string(),
  brand: z.string().min(1, 'La marca es obligatoria.'),
  model: z.string().min(1, 'El modelo es obligatorio.'),
  year: z.string().refine(
    (v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1950 && Number(v) <= 2100),
    { message: 'Ingrese un año válido entre 1950 y 2100.' },
  ),
  color: z.string(),
  category: z.string(),
  status: z.enum(['AVAILABLE', 'RENTED', 'MAINTENANCE', 'OUT_OF_SERVICE']),
  dailyRate: z.string().refine((v) => v === '' || (Number(v) > 0 && !isNaN(Number(v))), {
    message: 'La tarifa diaria debe ser mayor a 0.',
  }),
  depositMinimum: z.string().refine((v) => v === '' || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La garantía debe ser un monto mayor o igual a 0.',
  }),
  passengerCapacity: z.string().refine(
    (v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 60),
    { message: 'La capacidad de pasajeros debe ser un entero entre 1 y 60.' },
  ),
  seatCount: z.string().refine(
    (v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 60),
    { message: 'Los asientos deben ser un entero entre 1 y 60.' },
  ),
  suitableForTrocha: z.boolean().optional(),
  rateNormal: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa Normal debe ser un monto mayor o igual a 0.',
  }),
  ratePlus: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa Plus debe ser un monto mayor o igual a 0.',
  }),
  rateLibre: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa Libre debe ser un monto mayor o igual a 0.',
  }),
  // DEC-FLT-FUEL-001 (07-nov-2026): el precio por línea de combustible es obligatorio al crear y editar.
  fuelPenaltyPerLine: z
    .string()
    .min(1, 'El precio por línea de combustible es obligatorio.')
    .refine((v) => Number(v) > 0 && !isNaN(Number(v)), {
      message: 'La multa por línea faltante debe ser un monto mayor a 0.',
    }),
  // Decisión 04-dic-2026: el máximo de líneas del medidor de combustible es dato de cada vehículo (RNC: 0 a este máximo).
  fuelMaxLines: z
    .string()
    .min(1, 'El máximo de líneas del medidor de combustible es obligatorio.')
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 64, {
      message: 'El máximo de líneas debe ser un entero entre 1 y 64.',
    }),
});

export type VehicleFormValues = z.infer<typeof vehicleSchema>;
