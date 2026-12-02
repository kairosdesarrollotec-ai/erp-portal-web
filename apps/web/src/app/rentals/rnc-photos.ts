/**
 * Fotos obligatorias del RNC (Formato 06) en el paso 4 de la entrega y en el checklist de devolución.
 *
 * El API exige FUEL_AND_ODOMETER_PHOTOS_REQUIRED en POST /fleet/vehicles/{id}/operational-records:
 * acepta la foto como URL dentro de `data` o, si el RNC va ligado al proceso
 * (processType RENTAL/RETURN + processId), como evidencia en las zonas FUEL_LEVEL y ODOMETER.
 * La web usa la segunda vía: sube cada foto como evidencia del proceso y exige ambas antes de registrar.
 */
import type { RentalEvidenceZone } from './rentals-client';

export type RncPhotoZone = Extract<RentalEvidenceZone, 'FUEL_LEVEL' | 'ODOMETER'>;

export interface RncEvidenceLike {
  type: string;
  zone: string;
}

export const RNC_PHOTO_SLOTS: readonly { zone: RncPhotoZone; label: string; guide: string }[] = [
  {
    zone: 'FUEL_LEVEL',
    label: 'Foto del nivel de combustible',
    guide: 'Tablero encendido con la aguja o las barras del combustible bien visibles.',
  },
  {
    zone: 'ODOMETER',
    label: 'Foto del odómetro',
    guide: 'Tablero encendido con el kilometraje total legible.',
  },
];

export function countRncPhotos(evidence: readonly RncEvidenceLike[], zone: RncPhotoZone): number {
  return evidence.filter((e) => e.type === 'PHOTO' && e.zone === zone).length;
}

/** Zonas RNC que aún no tienen ninguna foto registrada en el servidor. */
export function missingRncPhotoZones(evidence: readonly RncEvidenceLike[]): RncPhotoZone[] {
  return RNC_PHOTO_SLOTS.filter((s) => countRncPhotos(evidence, s.zone) === 0).map((s) => s.zone);
}

export function describeMissingRncPhotos(missing: readonly RncPhotoZone[]): string | null {
  if (!missing.length) return null;
  const names = missing.map((z) => (z === 'FUEL_LEVEL' ? 'del nivel de combustible' : 'del odómetro'));
  return `Falta la foto ${names.join(' y la foto ')} (obligatoria en el registro RNC).`;
}
