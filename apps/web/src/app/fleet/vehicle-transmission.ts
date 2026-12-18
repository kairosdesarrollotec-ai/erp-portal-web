import type { VehicleTransmission } from './fleet-client';

export const TRANSMISSION_OPTIONS: { value: VehicleTransmission; label: string }[] = [
  { value: 'MANUAL', label: 'Mecánica' },
  { value: 'AUTOMATIC', label: 'Automática' },
];

export function formatTransmissionLabel(value: VehicleTransmission | null | undefined): string {
  if (value === 'MANUAL') return 'Mecánica';
  if (value === 'AUTOMATIC') return 'Automática';
  return 'Sin registrar';
}
