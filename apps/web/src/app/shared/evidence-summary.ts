/**
 * W4 · Conteo separado de evidencias del checklist vehicular (35 fotos / 3 videos)
 * frente a «Otras evidencias» (alcoholímetro, MTC, biométrico, RENIEC, combustible, odómetro).
 */
import { isChecklistEvidenceZone, NON_CHECKLIST_ZONES } from './checklist-upload-cap';
import { EVIDENCE_ZONE_LABELS, evidenceZoneLabel } from './evidence-labels';
import { REQUIRED_EVIDENCE_PHOTOS, REQUIRED_EVIDENCE_VIDEOS } from './evidence-sync-state';

export const OTHER_EVIDENCE_LABELS: Record<string, string> = {
  ALCOHOL_TEST: EVIDENCE_ZONE_LABELS.ALCOHOL_TEST,
  MTC: EVIDENCE_ZONE_LABELS.MTC,
  BIOMETRIC_SHEET: EVIDENCE_ZONE_LABELS.BIOMETRIC_SHEET,
  RENIEC_RECORD: EVIDENCE_ZONE_LABELS.RENIEC_RECORD,
  FUEL_LEVEL: EVIDENCE_ZONE_LABELS.FUEL_LEVEL,
  ODOMETER: EVIDENCE_ZONE_LABELS.ODOMETER,
};

export interface EvidenceLikeItem {
  type: string;
  zone: string;
}

export interface OtherEvidenceEntry {
  zone: string;
  label: string;
  count: number;
}

export interface EvidenceSummary {
  checklistPhotoCount: number;
  checklistVideoCount: number;
  otherEvidenceCount: number;
  otherByType: OtherEvidenceEntry[];
  isComplete: boolean;
}

export interface SummarizeEvidenceInput {
  evidence?: readonly EvidenceLikeItem[] | null;
  checklistPhotoCount?: number | null;
  checklistVideoCount?: number | null;
  otherEvidenceCount?: number | null;
  otherEvidenceByZone?: Record<string, number> | null;
  fallbackPhotoCount?: number | null;
  fallbackVideoCount?: number | null;
}

function buildOtherByZoneFromItems(items: readonly EvidenceLikeItem[]): OtherEvidenceEntry[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (isChecklistEvidenceZone(item.zone)) continue;
    counts.set(item.zone, (counts.get(item.zone) ?? 0) + 1);
  }
  const orderedZones = [
    ...NON_CHECKLIST_ZONES,
    ...[...counts.keys()].filter((z) => !(NON_CHECKLIST_ZONES as readonly string[]).includes(z)),
  ];
  const entries: OtherEvidenceEntry[] = [];
  for (const zone of orderedZones) {
    const count = counts.get(zone) ?? 0;
    if (count > 0) {
      entries.push({ zone, label: evidenceZoneLabel(zone), count });
    }
  }
  return entries;
}

function buildOtherByZoneFromMap(map: Record<string, number>): OtherEvidenceEntry[] {
  const orderedZones = [
    ...NON_CHECKLIST_ZONES,
    ...Object.keys(map).filter((z) => !(NON_CHECKLIST_ZONES as readonly string[]).includes(z)),
  ];
  const entries: OtherEvidenceEntry[] = [];
  for (const zone of orderedZones) {
    const count = map[zone] ?? 0;
    if (count > 0) {
      entries.push({ zone, label: evidenceZoneLabel(zone), count });
    }
  }
  return entries;
}

export function summarizeEvidence(input: SummarizeEvidenceInput): EvidenceSummary {
  const items = input.evidence ?? null;
  const hasItems = items !== null;

  const clientPhotos = hasItems
    ? items.filter((e) => e.type === 'PHOTO' && isChecklistEvidenceZone(e.zone)).length
    : null;
  const clientVideos = hasItems
    ? items.filter((e) => e.type === 'VIDEO' && isChecklistEvidenceZone(e.zone)).length
    : null;
  const otherByType = input.otherEvidenceByZone
    ? buildOtherByZoneFromMap(input.otherEvidenceByZone)
    : hasItems
      ? buildOtherByZoneFromItems(items)
      : [];
  const clientOtherTotal = otherByType.reduce((sum, entry) => sum + entry.count, 0);

  const checklistPhotoCount =
    typeof input.checklistPhotoCount === 'number'
      ? input.checklistPhotoCount
      : (clientPhotos ?? input.fallbackPhotoCount ?? 0);

  const checklistVideoCount =
    typeof input.checklistVideoCount === 'number'
      ? input.checklistVideoCount
      : (clientVideos ?? input.fallbackVideoCount ?? 0);

  const otherEvidenceCount =
    typeof input.otherEvidenceCount === 'number'
      ? input.otherEvidenceCount
      : hasItems || input.otherEvidenceByZone
        ? clientOtherTotal
        : 0;

  return {
    checklistPhotoCount,
    checklistVideoCount,
    otherEvidenceCount,
    otherByType,
    isComplete:
      checklistPhotoCount >= REQUIRED_EVIDENCE_PHOTOS &&
      checklistVideoCount >= REQUIRED_EVIDENCE_VIDEOS,
  };
}

export function formatOtherEvidenceBreakdown(otherByType: readonly OtherEvidenceEntry[]): string {
  return otherByType.map((entry) => `${entry.label} (${entry.count})`).join(', ');
}
