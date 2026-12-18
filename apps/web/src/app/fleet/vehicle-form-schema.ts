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
  // Pedido de Fiorella (18-dic-2026): '' = sin elegir. Es obligatoria al crear (se valida en el modal) y opcional al editar.
  transmission: z.enum(['', 'MANUAL', 'AUTOMATIC']).optional(),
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
  // Backlog #64/#79 (16-dic-2026): datos que pide la plantilla del contrato (solo Gerencia los edita).
  chassisSerial: z.string().max(40, 'La serie/chasis admite hasta 40 caracteres.').optional(),
  engineNumber: z.string().max(40, 'El número de motor admite hasta 40 caracteres.').optional(),
  bodyType: z.string().max(60, 'La carrocería admite hasta 60 caracteres.').optional(),
  internalCode: z.string().max(20, 'El código interno admite hasta 20 caracteres.').optional(),
  initialOdometerKm: z.string().optional().refine((v) => !v || (Number.isInteger(Number(v)) && Number(v) >= 0), {
    message: 'El kilometraje inicial debe ser un entero mayor o igual a 0.',
  }),
  washPrice: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'El precio de lavado debe ser un monto mayor o igual a 0.',
  }),
  extensionRate1To3Hours: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa de ampliación (1 a 3 h) debe ser un monto mayor o igual a 0.',
  }),
  extensionRate4To5Hours: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa de ampliación (4 a 5 h) debe ser un monto mayor o igual a 0.',
  }),
  kmPerDay: z.string().optional().refine((v) => !v || (Number.isInteger(Number(v)) && Number(v) >= 0), {
    message: 'Los km por día deben ser un entero mayor o igual a 0.',
  }),
  kmPenaltyPerKm: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La penalidad por km debe ser un monto mayor o igual a 0.',
  }),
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
