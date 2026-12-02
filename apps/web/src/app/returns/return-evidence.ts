/**
 * DEV-04 / TR-08 - constantes de evidencia de retorno. Mismos minimos que el
 * checklist de entrega (ALQ-09): 35 fotos + 3 videos (PANTALLAS-V3-B-DEVOLUCION.md
 * DEV-04). Las 5 zonas son las mismas de la entrega para poder comparar en DEV-05.
 */
export const REQUIRED_PHOTOS = 35;
export const REQUIRED_VIDEOS = 3;
export const MAX_PHOTO_BYTES = 12 * 1024 * 1024; // mismo limite que Alquiler/Flota (SDD-00 16.5)
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // maximo del contrato returns.yaml (contentLength)

export interface ReturnZone {
  value: string;
  label: string;
}

export const RETURN_ZONES: readonly ReturnZone[] = [
  { value: 'FRONTAL', label: 'Frontal' },
  { value: 'LATERAL_IZQUIERDO', label: 'Lateral izquierdo' },
  { value: 'LATERAL_DERECHO', label: 'Lateral derecho' },
  { value: 'POSTERIOR', label: 'Posterior' },
  { value: 'INTERIOR', label: 'Interior' },
];

/** Zonas que NO cuentan dentro de las 35 fotos ni los 3 videos del checklist vehicular. */
export const NON_CHECKLIST_RETURN_ZONES: readonly string[] = [
  'ALCOHOL_TEST',
  'MTC',
  'BIOMETRIC_SHEET',
  'RENIEC_RECORD',
  'FUEL_LEVEL',
  'ODOMETER',
];

const EXTRA_ZONE_LABELS: Record<string, string> = {
  ALCOHOL_TEST: 'Alcoholímetro',
  MTC: 'MTC',
  BIOMETRIC_SHEET: 'Hoja biométrica',
  RENIEC_RECORD: 'Constancia RENIEC',
  FUEL_LEVEL: 'Nivel de combustible',
  ODOMETER: 'Odómetro',
};

export function isChecklistReturnZone(zone: string): boolean {
  return !NON_CHECKLIST_RETURN_ZONES.includes(zone);
}

export function countReturnChecklistPhotos(evidence: readonly { type: string; zone: string }[]): number {
  return evidence.filter((e) => e.type === 'PHOTO' && isChecklistReturnZone(e.zone)).length;
}

export function countReturnChecklistVideos(evidence: readonly { type: string; zone: string }[]): number {
  return evidence.filter((e) => e.type === 'VIDEO' && isChecklistReturnZone(e.zone)).length;
}

export function zoneLabel(value: string): string {
  return RETURN_ZONES.find((z) => z.value === value)?.label ?? EXTRA_ZONE_LABELS[value] ?? value;
}

export const PHOTO_TYPES = ['image/jpeg', 'image/webp'];
export const VIDEO_TYPES = ['video/mp4', 'video/webm'];

/** DEV-03 - zona fija de la foto de la prueba de alcoholímetro desfavorable (la exige el backend). */
export const ALCOHOL_TEST_EVIDENCE_ZONE = 'ALCOHOL_TEST';
