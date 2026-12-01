/**
 * Adjuntos obligatorios del paso 3 (rentals.yaml 1.18.0): hoja del biométrico (BIOMETRIC_SHEET, con notaría) y constancia
 * RENIEC (RENIEC_RECORD, sin notaría). Siempre `type: PHOTO` (nunca video), PDF o imagen, máximo 12 MB. Se admiten en
 * NOTARY_EVALUATION y CONTRACTING y no cuentan para las 35 fotos del checklist.
 */
import type { RentalEvidenceResponse, RentalEvidenceZone, RentalStatus } from './rentals-client';

export type Step3Zone = Extract<RentalEvidenceZone, 'BIOMETRIC_SHEET' | 'RENIEC_RECORD'>;

export const STEP3_ZONES: readonly Step3Zone[] = ['BIOMETRIC_SHEET', 'RENIEC_RECORD'];
export const STEP3_ATTACHMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const STEP3_ATTACHMENT_MAX_BYTES = 12 * 1024 * 1024;
export const STEP3_ATTACHMENT_ACCEPT = STEP3_ATTACHMENT_TYPES.join(',');
export const STEP3_UPLOAD_STATUSES: readonly RentalStatus[] = ['NOTARY_EVALUATION', 'CONTRACTING'];

export const STEP3_ZONE_LABELS: Record<Step3Zone, { label: string; guide: string; missing: string }> = {
  BIOMETRIC_SHEET: {
    label: 'Hoja del biométrico',
    guide: 'Hoja que entrega la notaría con la verificación biométrica del cliente (PDF o imagen, máx. 12 MB).',
    missing: 'Adjunta la hoja del biométrico antes de evaluar.',
  },
  RENIEC_RECORD: {
    label: 'Constancia RENIEC',
    guide: 'Captura de la app RENIEC con el resultado de la verificación (PDF o imagen, máx. 12 MB).',
    missing: 'Adjunta la constancia RENIEC antes de evaluar.',
  },
};

type EvidenceLike = Pick<RentalEvidenceResponse, 'zone'>;

export function isStep3Zone(zone: string): zone is Step3Zone {
  return (STEP3_ZONES as readonly string[]).includes(zone);
}

export function step3Evidence<T extends EvidenceLike>(evidence: readonly T[]): T[] {
  return evidence.filter((item) => isStep3Zone(item.zone));
}

/** Basta con que exista al menos una evidencia de la zona, aunque se haya subido antes (re-evaluación). */
export function hasZoneEvidence(evidence: readonly EvidenceLike[], zone: Step3Zone): boolean {
  return evidence.some((item) => item.zone === zone);
}

export function canUploadStep3(status: RentalStatus | string | undefined): boolean {
  return !!status && (STEP3_UPLOAD_STATUSES as readonly string[]).includes(status);
}

/** Mensaje en español si el archivo no cumple tipo o tamaño; null si es válido. */
export function validateStep3File(file: Pick<File, 'type' | 'size'>): string | null {
  if (!(STEP3_ATTACHMENT_TYPES as readonly string[]).includes(file.type)) {
    return 'El adjunto debe ser un PDF o una imagen (JPEG, PNG o WebP). No se admite video.';
  }
  if (file.size > STEP3_ATTACHMENT_MAX_BYTES) return 'El adjunto supera el tamaño máximo de 12 MB.';
  return null;
}
