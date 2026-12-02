/**
 * W3 · Tope de subida múltiple para el checklist vehicular (entrega y devolución).
 *
 * Las zonas que no forman parte de las 35 fotos / 3 videos del checklist vehicular
 * (paso 2: ALCOHOL_TEST, MTC; paso 3: BIOMETRIC_SHEET, RENIEC_RECORD; RNC: FUEL_LEVEL, ODOMETER)
 * nunca se cuentan ni se recortan contra el tope del checklist.
 */
export const NON_CHECKLIST_ZONES = [
  'ALCOHOL_TEST',
  'MTC',
  'BIOMETRIC_SHEET',
  'RENIEC_RECORD',
  'FUEL_LEVEL',
  'ODOMETER',
] as const;

export function isChecklistEvidenceZone(zone: string): boolean {
  return !(NON_CHECKLIST_ZONES as readonly string[]).includes(zone);
}

export interface CappedUploadPlan<T> {
  accepted: T[];
  skippedCount: number;
  capNotice: string | null;
}

export function planCappedUpload<T>(params: {
  zone: string;
  files: readonly T[];
  currentChecklistCount: number;
  max: number;
}): CappedUploadPlan<T> {
  const { zone, files, currentChecklistCount, max } = params;
  if (!isChecklistEvidenceZone(zone)) {
    return { accepted: [...files], skippedCount: 0, capNotice: null };
  }
  const remaining = Math.max(0, max - Math.max(0, currentChecklistCount));
  const accepted = files.slice(0, remaining);
  const skippedCount = files.length - accepted.length;
  const capNotice =
    skippedCount > 0
      ? `Se subieron ${accepted.length} de ${files.length}: el tope es ${max}.`
      : null;
  return { accepted, skippedCount, capNotice };
}
