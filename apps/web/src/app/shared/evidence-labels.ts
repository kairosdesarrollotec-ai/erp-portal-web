/**
 * H-N1b (10-dic-2026) · Mapa único de etiquetas en español para zonas y tipos de evidencia.
 * Se usa en Entrega 04, Devolución (checklist), botones de eliminación, aria-label,
 * resumen de Entrega 05 y Expediente digital. Nunca expone el enum crudo en pantalla.
 */

export const EVIDENCE_ZONE_LABELS: Readonly<Record<string, string>> = {
  FRONTAL: 'Frontal',
  LATERAL_IZQUIERDO: 'Lateral izquierdo',
  LATERAL_DERECHO: 'Lateral derecho',
  POSTERIOR: 'Posterior',
  INTERIOR: 'Interior',
  FUEL_LEVEL: 'Nivel de combustible',
  ODOMETER: 'Odómetro',
  ALCOHOL_TEST: 'Prueba de alcoholemia',
  MTC: 'Consulta MTC',
  BIOMETRIC_SHEET: 'Hoja biométrica',
  RENIEC_RECORD: 'Constancia RENIEC',
};

export const UNKNOWN_EVIDENCE_LABEL = 'Evidencia';

export function evidenceZoneLabel(zone: string | null | undefined, apiLabel?: string | null): string {
  const explicit = apiLabel?.trim();
  if (explicit) return explicit;
  const normalized = zone?.trim().toUpperCase();
  if (!normalized) return UNKNOWN_EVIDENCE_LABEL;
  return EVIDENCE_ZONE_LABELS[normalized] ?? UNKNOWN_EVIDENCE_LABEL;
}

export function evidenceTypeLabel(type: string | null | undefined): string {
  const normalized = type?.trim().toUpperCase();
  if (normalized === 'PHOTO') return 'Foto';
  if (normalized === 'VIDEO') return 'Video';
  return 'Evidencia';
}

export interface EvidenceLabelTarget {
  type: string;
  zone?: string | null;
  etiqueta?: string | null;
}

/** Etiqueta visible en listas: p. ej. «Foto · Nivel de combustible», «Video · Prueba de alcoholemia». */
export function formatEvidenceListLabel(item: EvidenceLabelTarget): string {
  return `${evidenceTypeLabel(item.type)} · ${evidenceZoneLabel(item.zone, item.etiqueta)}`;
}

/** Objetivo accesible para acciones: p. ej. «foto Nivel de combustible», «video Prueba de alcoholemia». */
export function formatEvidenceActionLabel(item: EvidenceLabelTarget): string {
  return `${evidenceTypeLabel(item.type).toLowerCase()} ${evidenceZoneLabel(item.zone, item.etiqueta)}`;
}
