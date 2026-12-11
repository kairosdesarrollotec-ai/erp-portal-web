/**
 * Zonas de evidencia de alquiler que NO cuentan para las 35 fotos ni los 3 videos del checklist de entrega (paso 4):
 * las del paso 2 (ALCOHOL_TEST, MTC), paso 3 (BIOMETRIC_SHEET, RENIEC_RECORD) y RNC (FUEL_LEVEL, ODOMETER).
 */
import type { RentalEvidenceResponse, RentalEvidenceZone } from './rentals-client';
import { NON_CHECKLIST_ZONES } from '../shared/checklist-upload-cap';

export const NON_CHECKLIST_EVIDENCE_ZONES: readonly RentalEvidenceZone[] = [
  ...NON_CHECKLIST_ZONES,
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
