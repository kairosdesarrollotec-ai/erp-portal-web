import { authenticatedFetch } from '../../api/auth-fetch';
import { FleetApiError } from './fleet-client';

/** Backlog #64 — documentos del vehículo (tarjeta de propiedad, SOAT, revisión técnica). */
export type VehicleDocumentType = 'PROPERTY_CARD' | 'SOAT' | 'TECHNICAL_REVIEW';
export type VehicleDocumentStatus = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'FALTANTE';
export type VehicleDocumentsStatus = 'AL_DIA' | 'POR_VENCER' | 'VENCIDO' | 'INCOMPLETO';

export const VEHICLE_DOCUMENT_TYPES: readonly VehicleDocumentType[] = ['PROPERTY_CARD', 'SOAT', 'TECHNICAL_REVIEW'];

export const VEHICLE_DOCUMENT_LABELS: Record<VehicleDocumentType, string> = {
  PROPERTY_CARD: 'Tarjeta de propiedad',
  SOAT: 'SOAT',
  TECHNICAL_REVIEW: 'Revisión técnica',
};

/** SOAT y revisión técnica exigen fecha de vencimiento; la tarjeta de propiedad no. */
export function documentRequiresExpiry(type: VehicleDocumentType): boolean {
  return type === 'SOAT' || type === 'TECHNICAL_REVIEW';
}

export const VEHICLE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const VEHICLE_DOCUMENT_CONTENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export type VehicleDocumentContentType = (typeof VEHICLE_DOCUMENT_CONTENT_TYPES)[number];
export const VEHICLE_DOCUMENT_FORMAT_HINT = '(PDF, JPG, PNG o WEBP, máx. 10 MB)';

export interface VehicleDocumentItem {
  type: VehicleDocumentType;
  status: VehicleDocumentStatus;
  expiresAt: string | null;
  daysToExpire: number | null;
  fileUrl: string | null;
  contentType: string | null;
  fileName: string | null;
  updatedAt: string | null;
  updatedByEmail: string | null;
}

export interface VehicleDocumentsResponse {
  items: VehicleDocumentItem[];
}

export interface VehicleDocumentUploadSession {
  uploadUrl: string;
  objectUrl: string;
}

/** Empresa y sede: el API las exige en el cuerpo (POST/PUT) y en la query (GET), como el resto de Flota. */
export interface VehicleDocumentScope {
  companyId: string;
  branchId: string;
}

export interface SaveVehicleDocumentBody {
  objectUrl: string;
  contentType: string;
  fileName?: string;
  expiresAt?: string;
}

/** Lee `documentsStatus` de un ítem de la lista de flota (aún no está en el cliente generado). */
export function readDocumentsStatus(vehicle: unknown): VehicleDocumentsStatus | null {
  const value = (vehicle as { documentsStatus?: unknown } | null)?.documentsStatus;
  return value === 'AL_DIA' || value === 'POR_VENCER' || value === 'VENCIDO' || value === 'INCOMPLETO' ? value : null;
}

/** Valida tipo y tamaño antes de pedir la sesión de subida. Devuelve el mensaje o `null` si es válido. */
export function validateVehicleDocumentFile(file: { type: string; size: number }): string | null {
  if (!(VEHICLE_DOCUMENT_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    return 'El archivo debe ser PDF, JPG, PNG o WEBP.';
  }
  if (file.size <= 0) return 'El archivo está vacío.';
  if (file.size > VEHICLE_DOCUMENT_MAX_BYTES) return 'El archivo supera el máximo de 10 MB.';
  return null;
}

const ERROR_BY_CODE: Record<string, string> = {
  VEHICLE_DOCUMENT_EXPIRY_REQUIRED: 'Indica la fecha de vencimiento del documento.',
  VEHICLE_DOCUMENT_EXPIRY_INVALID: 'La fecha de vencimiento no es válida.',
  VEHICLE_DOCUMENT_FILE_INVALID: 'El archivo debe ser PDF, JPG, PNG o WEBP de hasta 10 MB.',
  VEHICLE_DOCUMENT_TYPE_INVALID: 'El tipo de documento no es válido.',
  VEHICLE_DOCUMENT_VERSION_CONFLICT: 'Otra persona actualizó este documento. Recarga la lista e inténtalo de nuevo.',
  VEHICLE_DOCUMENT_EXPIRED: 'El documento está vencido.',
  VEHICLE_NOT_FOUND: 'El vehículo ya no existe en esta empresa y sede.',
};

/** Texto en español para un error del API de documentos. */
export function describeVehicleDocumentError(status: number, code: string | undefined): string {
  if (code && ERROR_BY_CODE[code]) return ERROR_BY_CODE[code];
  if (status === 403) return 'Tu rol no tiene permiso para esta acción sobre los documentos del vehículo.';
  if (status === 404) return 'No se encontró el vehículo o el documento.';
  if (status === 413) return 'El archivo supera el máximo de 10 MB.';
  if (status === 422 || status === 400) return 'Los datos del documento no son válidos. Revisa el archivo y la fecha.';
  return `No se pudo completar la operación con el documento (${status}).`;
}

function baseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
}

async function readCode(response: Response): Promise<string | undefined> {
  try {
    return ((await response.json()) as { code?: string }).code;
  } catch {
    return undefined;
  }
}

async function request<T>(idToken: string, path: string, init: { method: string; body?: unknown; idempotencyKey?: string }): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${idToken}`, Accept: 'application/json' };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (init.idempotencyKey) headers['Idempotency-Key'] = init.idempotencyKey;
  const response = await authenticatedFetch(`${baseUrl()}${path}`, {
    method: init.method,
    headers,
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  if (!response.ok) {
    throw new FleetApiError(describeVehicleDocumentError(response.status, await readCode(response)), response.status);
  }
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    return undefined as T;
  }
}

/** GET /fleet/vehicles/:vehicleId/documents — siempre trae los 3 tipos. */
export function listVehicleDocuments(
  idToken: string,
  vehicleId: string,
  scope: VehicleDocumentScope,
): Promise<VehicleDocumentsResponse> {
  const search = new URLSearchParams({ companyId: scope.companyId, branchId: scope.branchId }).toString();
  return request(idToken, `/fleet/vehicles/${encodeURIComponent(vehicleId)}/documents?${search}`, { method: 'GET' });
}

/** POST /fleet/vehicles/:vehicleId/documents/upload-session — luego PUT del archivo a `uploadUrl`. */
export function requestVehicleDocumentUploadSession(
  idToken: string,
  vehicleId: string,
  body: VehicleDocumentScope & { type: VehicleDocumentType; contentType: string; sizeBytes: number },
): Promise<VehicleDocumentUploadSession> {
  return request(idToken, `/fleet/vehicles/${encodeURIComponent(vehicleId)}/documents/upload-session`, { method: 'POST', body });
}

/** PUT /fleet/vehicles/:vehicleId/documents/:type — registra o reemplaza el documento. */
export function saveVehicleDocument(
  idToken: string,
  vehicleId: string,
  type: VehicleDocumentType,
  body: VehicleDocumentScope & SaveVehicleDocumentBody,
  idempotencyKey: string = crypto.randomUUID(),
): Promise<void> {
  return request(idToken, `/fleet/vehicles/${encodeURIComponent(vehicleId)}/documents/${type}`, {
    method: 'PUT',
    body,
    idempotencyKey,
  });
}
