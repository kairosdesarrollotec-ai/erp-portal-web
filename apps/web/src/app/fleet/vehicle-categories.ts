export type VehicleCategoryCode =
  | 'SEDAN'
  | 'SUV'
  | 'PICKUP'
  | 'HATCHBACK'
  | 'VAN'
  | 'MINIVAN'
  | 'COMPACTO'
  | 'MULTIPROPOSITO';

export interface VehicleCategoryOption {
  value: VehicleCategoryCode;
  label: string;
}

/**
 * Bloque G (15-dic-2026): fuente única de tipos/categorías de vehículo en la web.
 * Códigos en mayúsculas sin tilde; etiquetas exactas en español (incluye «Miniván»).
 */
export const VEHICLE_CATEGORIES: readonly VehicleCategoryOption[] = [
  { value: 'SEDAN', label: 'Sedán' },
  { value: 'SUV', label: 'SUV' },
  { value: 'PICKUP', label: 'Pick-up' },
  { value: 'HATCHBACK', label: 'Hatchback' },
  { value: 'VAN', label: 'Van' },
  { value: 'MINIVAN', label: 'Miniván' },
  { value: 'COMPACTO', label: 'Compacto' },
  { value: 'MULTIPROPOSITO', label: 'Multipropósito' },
];

const CATEGORY_LABEL_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  VEHICLE_CATEGORIES.map((c) => [c.value, c.label]),
);

export function formatVehicleCategoryLabel(category?: string | null): string {
  const trimmed = category?.trim();
  if (!trimmed) return '—';
  return CATEGORY_LABEL_MAP[trimmed.toUpperCase()] ?? trimmed;
}
