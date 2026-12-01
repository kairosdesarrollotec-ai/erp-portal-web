/**
 * Zonas de evidencia de alquiler que NO cuentan para las 35 fotos ni los 3 videos del checklist de entrega (paso 4):
 * las del paso 2 (ALCOHOL_TEST, MTC) y las del paso 3 (BIOMETRIC_SHEET, RENIEC_RECORD). rentals.yaml 1.18.0.
 */
import type { RentalEvidenceResponse, RentalEvidenceZone } from './rentals-client';

export const NON_CHECKLIST_EVIDENCE_ZONES: readonly RentalEvidenceZone[] = [
  'ALCOHOL_TEST',
  'MTC',
  'BIOMETRIC_SHEET',
  'RENIEC_RECORD',
];

type EvidenceLike = Pick<RentalEvidenceResponse, 'type' | 'zone'>;

/** true si la evidencia cuenta para el checklist de entrega (no es un adjunto de los pasos 2 o 3). */
export function countsForDeliveryChecklist(item: EvidenceLike): boolean {
  return !NON_CHECKLIST_EVIDENCE_ZONES.includes(item.zone);
}

export function countChecklistPhotos(evidence: readonly EvidenceLike[]): number {
  return evidence.filter((item) => item.type === 'PHOTO' && countsForDeliveryChecklist(item)).length;
}

export function countChecklistVideos(evidence: readonly EvidenceLike[]): number {
  return evidence.filter((item) => item.type === 'VIDEO' && countsForDeliveryChecklist(item)).length;
}
