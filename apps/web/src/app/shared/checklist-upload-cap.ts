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

export interface FileTypePartition<T extends { type: string }> {
  validFiles: T[];
  invalidCount: number;
  typeError: string | null;
}

/**
 * H-N20 (10-dic-2026): valida el tipo MIME ANTES de aplicar el tope de cantidad,
 * para no mostrar «Se subieron N de M: el tope es 3» cuando los archivos no son del tipo esperado.
 */
export function partitionFilesByMimeType<T extends { type: string }>(
  files: readonly T[],
  allowedMimeTypes: readonly string[],
  invalidMessage: string,
): FileTypePartition<T> {
  const validFiles: T[] = [];
  let invalidCount = 0;
  for (const file of files) {
    if (allowedMimeTypes.includes(file.type)) {
      validFiles.push(file);
    } else {
      invalidCount += 1;
    }
  }
  return {
    validFiles,
    invalidCount,
    typeError: invalidCount > 0 ? invalidMessage : null,
  };
}
