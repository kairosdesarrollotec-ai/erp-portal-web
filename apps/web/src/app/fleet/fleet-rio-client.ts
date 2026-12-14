import { authenticatedFetch } from '../../api/auth-fetch';
import { FleetApiError } from './fleet-client';

/** Estado de una observación RIO (Formato 05). */
export type RioObservationStatus = 'PENDIENTE' | 'SUBSANADA';
/** Gravedad asignada a la observación; `PENDIENTE_CLASIFICAR` es el valor por defecto del API. */
export type RioSeverityGrade = string;

/** Ítem de `GET /fleet/vehicles/{id}/rio` (T6). */
export interface VehicleRioItem {
  id: string;
  observations: string | null;
  detail: string | null;
  observationStatus: RioObservationStatus | null;
  severityGrade: RioSeverityGrade | null;
  sourceFormatType: string | null;
  sourceZone: string | null;
  sourceItem: string | null;
  processType: string | null;
  processId: string | null;
  subsanacionAction: string | null;
  subsanatedByEmail?: string | null;
  subsanatedByName: string | null;
  subsanatedAt: string | null;
  performedBy: string;
  performedByEmail?: string | null;
  performedByName?: string | null;
  performedAt: string;
  documentUrl: string | null;
}

export interface VehicleRioPage {
  items: VehicleRioItem[];
  hasMore: boolean;
  nextCursorPerformedAt: string | null;
  nextCursorId: string | null;
}

export interface VehicleRioFilters {
  processType?: string;
  from?: string;
  to?: string;
  severityGrade?: string;
  /** Omitido: el API trae PENDIENTE y SUBSANADA. */
  observationStatus?: RioObservationStatus;
}

export interface VehicleRioQuery extends VehicleRioFilters {
  companyId: string;
  branchId: string;
  limit?: number;
  cursorPerformedAt?: string;
  cursorId?: string;
}

const RIO_ERROR_MESSAGES: Record<string, string> = {
  INVALID_CURSOR: 'La paginación expiró. Vuelve a cargar la lista.',
  INVALID_DATE_RANGE: 'El rango de fechas no es válido: «Desde» debe ser anterior o igual a «Hasta».',
  VEHICLE_NOT_FOUND: 'El vehículo ya no existe en esta empresa y sede.',
};

/** Arma la query string omitiendo vacíos (el API trata ausente como «sin filtro»). */
export function buildRioSearch(query: VehicleRioQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value) !== '') params.set(key, String(value));
  }
  return params.toString();
}

/** Texto en español para un error de la lista RIO. */
export function describeRioError(status: number, code: string | undefined): string {
  if (code && RIO_ERROR_MESSAGES[code]) return RIO_ERROR_MESSAGES[code];
  if (status === 403) return 'Tu rol no tiene permiso para ver las observaciones del vehículo.';
  return `No se pudieron cargar las observaciones (${status}).`;
}

/** T6 - observaciones RIO de un vehículo, paginadas por cursor (`performedAt`, `id`). */
export async function listVehicleRio(idToken: string, vehicleId: string, query: VehicleRioQuery): Promise<VehicleRioPage> {
  const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
  const response = await authenticatedFetch(`${base}/fleet/vehicles/${vehicleId}/rio?${buildRioSearch(query)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}`, Accept: 'application/json' },
  });
  if (!response.ok) {
    let code: string | undefined;
    try {
      code = ((await response.json()) as { code?: string }).code;
    } catch {
      code = undefined;
    }
    throw new FleetApiError(describeRioError(response.status, code), response.status);
  }
  return (await response.json()) as VehicleRioPage;
}

export type RioSeverityTone = 'high' | 'mid' | 'low' | 'none';

/** Tono del badge de gravedad: sin inventar escalas, solo por palabra clave; sin clasificar va neutro. */
export function severityTone(grade: string | null): RioSeverityTone {
  const value = (grade ?? '').toUpperCase();
  if (!value || value === 'PENDIENTE_CLASIFICAR') return 'none';
  if (value.includes('GRAVE') || value.includes('CRITIC')) return 'high';
  if (value.includes('MODER') || value.includes('MEDI')) return 'mid';
  return 'low';
}
