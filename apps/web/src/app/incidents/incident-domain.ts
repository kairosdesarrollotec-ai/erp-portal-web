import type { components } from '../../api/incidents.generated';

/** Catalogos del contrato incidents.yaml (erp-api-local/packages/contracts/openapi). */
export type IncidentType = components['schemas']['IncidentType'];
export type IncidentSeverity = components['schemas']['IncidentSeverity'];
export type IncidentStatus = components['schemas']['IncidentStatus'];
export type IncidentActionKind = components['schemas']['IncidentActionEntry']['kind'];

export const INCIDENT_TYPES: readonly IncidentType[] = [
  'KEY_LOSS',
  'CRASH_OR_DAMAGE',
  'TRAFFIC_FINE_OR_INTERVENTION',
  'TOWING',
  'OTHER',
  'UNAUTHORIZED_DRIVER',
];
export const INCIDENT_SEVERITIES: readonly IncidentSeverity[] = ['LEVE', 'MODERADA', 'GRAVE'];
export const INCIDENT_STATUSES: readonly IncidentStatus[] = ['ABIERTA', 'CERRADA', 'VIA_LEGAL'];

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  KEY_LOSS: 'Pérdida de llave',
  CRASH_OR_DAMAGE: 'Choque o daño',
  TRAFFIC_FINE_OR_INTERVENTION: 'Papeleta o intervención',
  TOWING: 'Remolque',
  OTHER: 'Otro',
  UNAUTHORIZED_DRIVER: 'Conductor no autorizado',
};

export const INCIDENT_SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  LEVE: 'Leve',
  MODERADA: 'Moderada',
  GRAVE: 'Grave',
};

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  ABIERTA: 'Abierta',
  CERRADA: 'Cerrada',
  VIA_LEGAL: 'Vía legal',
};

export const INCIDENT_ACTION_LABELS: Record<IncidentActionKind, string> = {
  REPORTED: 'Incidencia reportada',
  ACTION: 'Acción tomada',
  RESOLVED: 'Resuelta',
  CLOSED: 'Cerrada',
  REFERRED_LEGAL: 'Derivada a vía legal',
};

export const MAX_TEXT_LENGTH = 2000;

/**
 * INC-01 / O-40 / O-66: "Resolver" directo en la fila SOLO para pérdida de llaves (KEY_LOSS) LEVE en estado ABIERTA.
 * El servidor rechaza resolver desde la bandeja las incidencias que no son leves: esas se cierran desde el detalle.
 */
export function canResolveDirect(incident: { type?: IncidentType; severity?: IncidentSeverity; status: IncidentStatus }): boolean {
  return incident.type === 'KEY_LOSS' && incident.severity === 'LEVE' && incident.status === 'ABIERTA';
}

/** Codigo legible del expediente: `rentalCode` del backend o, si falta, solo "Alquiler" (nunca un fragmento de UUID). */
export function rentalLabel(incident: { rentalId: string; rentalCode?: string | null }): string {
  return incident.rentalCode ?? 'Alquiler';
}

/** O-40: Evita mostrar UUIDs/UIDs crudos al usuario; muestra 'Tú' si es el usuario en sesión o 'Personal asignado'. */
export function shortUserId(userId: string, currentUserId?: string | null): string {
  if (currentUserId && userId === currentUserId) return 'Tú';
  return 'Personal asignado';
}

/** UNAUTHORIZED_DRIVER solo admite severidad GRAVE (422 INCIDENT_SEVERITY_NOT_ALLOWED_FOR_TYPE). */
export function forcedSeverityForType(type: IncidentType | ''): IncidentSeverity | null {
  return type === 'UNAUTHORIZED_DRIVER' ? 'GRAVE' : null;
}

/** Resolver/cerrar/derivar a via legal es decision exclusiva de Gerencia para este tipo. */
export function requiresManagementDecision(type: IncidentType | ''): boolean {
  return type === 'UNAUTHORIZED_DRIVER';
}

/** Texto del resultado estructurado de la decision (mismo criterio que el historial del backend). */
export function describeDecisionOutcome(outcome: { retainGuarantee: boolean; terminateContract: boolean }): string {
  const guarantee = outcome.retainGuarantee ? 'se retiene la garantía' : 'no se retiene la garantía';
  const contract = outcome.terminateContract ? 'se resuelve el contrato' : 'se mantiene el contrato';
  return `${guarantee}; ${contract}`;
}

export const UNAUTHORIZED_DRIVER_NOTICE =
  'La decisión (retener garantía, resolver el contrato o ninguna) la toma Gerencia caso por caso. Registrarla no tiene consecuencias automáticas.';
