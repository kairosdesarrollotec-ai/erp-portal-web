import type { ReservationStatus } from './reservation-status';
import { authenticatedFetch } from '../../api/auth-fetch';
import { formatLimaTime } from '../shared/lima-time';
import { heldByDraftMessage } from './hold-countdown';
import { formatMissingRequirementsList } from './reservation-requirements';
import { reservationsApiClient } from '../../api/reservations-api-client';
import type { ReservationPaymentBody } from '../shared/payment-proof';

export type {
  ReservationSummary,
  SaleResolution,
  ReservationDocumentType,
  ReservationDocumentContentType,
  ReservationDocumentRecord,
  ReservationReminderResponse,
  AirportServiceResponse,
} from './reservations-client-types';
import type {
  ReservationSummary,
  ReservationDocumentType,
  ReservationDocumentContentType,
  ReservationDocumentRecord,
  AirportServiceResponse,
} from './reservations-client-types';

/** Error HTTP de lectura (GET) — expone el status para distinguir 401/403/404/5xx (TDD-RES-001.md finding #7). */
export class ReservationApiError extends Error {
  readonly name = 'ReservationApiError';
  constructor(public readonly status: number) {
    super(`Error HTTP ${status} al consultar reservas`);
  }
}

/** Cuerpo `problem+json` que el backend devuelve en 409/422 (TDD-RES-001.md 11.4). */
export class ReservationCommandError extends Error {
  constructor(
    public readonly status: number,
    public readonly problem: {
      code?: string;
      detail?: string;
      missingRequirements?: string[];
      missingRequirementLabels?: string[];
      missingDocuments?: string[];
      heldUntil?: string;
    } | null,
  ) {
    super(problem?.detail ?? `La operacion no se pudo completar (${status})`);
  }

  /** 412 / RESERVATION_VERSION_CONFLICT: la reserva cambió (If-Match) y hay que recargarla. */
  get isVersionConflict(): boolean {
    return this.status === 412 || this.problem?.code === 'RESERVATION_VERSION_CONFLICT';
  }

  /** 409 / VEHICLE_NOT_AVAILABLE: el vehículo ya está ocupado para las fechas de la reserva. */
  get isVehicleUnavailable(): boolean {
    return this.problem?.code === 'VEHICLE_NOT_AVAILABLE';
  }

  /** T5 - 409 / VEHICLE_HELD_BY_DRAFT: otro borrador retiene el vehículo hasta `heldUntil`. */
  get isVehicleHeldByDraft(): boolean {
    return this.problem?.code === 'VEHICLE_HELD_BY_DRAFT';
  }
}

export const VEHICLE_NOT_AVAILABLE_MESSAGE =
  'Este vehículo ya está ocupado para estas fechas. Elige otro vehículo u otras fechas.';

/** RES-01 - bandeja de reservas (TDD-RES-001.md 11, GET /reservations). */
export async function listReservations(
  idToken: string,
  companyId: string,
  branchId: string,
  status?: ReservationStatus,
): Promise<ReservationSummary[]> {
  const { data, error, response } = await reservationsApiClient.GET('/reservations', {
    params: {
      query: {
        companyId,
        branchId,
        ...(status ? { status } : {}),
      },
    },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new ReservationApiError(response.status);
  return data as unknown as ReservationSummary[];
}

/** RES-04/RES-05 - detalle de una reserva. */
export async function getReservation(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<ReservationSummary> {
  const { data, error, response } = await reservationsApiClient.GET('/reservations/{id}', {
    params: { path: { id }, query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new ReservationApiError(response.status);
  return data as unknown as ReservationSummary;
}

/**
 * Decision 22-oct (#8): el pago de la reserva se verifica con el comprobante. Ademas del scope se envian
 * monto pagado, metodo, nº de operacion, pagador y `voucherDocumentId` (`payment`). El comprobante ya fue subido y
 * registrado como documento PAYMENT_VOUCHER antes de llamar a este comando. El monto REQUERIDO y la version de politica
 * los lee el backend (no se envian); `amount` es lo realmente pagado (menor -> 422 INVALID_DEPOSIT_AMOUNT).
 */
export function registerPayment(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  payment?: ReservationPaymentBody,
): Promise<ReservationSummary> {
  if (!payment) return Promise.reject(new ReservationCommandError(422, { code: 'PAYMENT_REQUIRED', detail: 'Completa los datos del pago antes de registrarlo.' }));
  return reservationsApiClient
    .POST('/reservations/{id}/commands/register-payment', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
      body: { companyId, branchId, ...payment },
    })
    .then(({ data, error, response }) => {
      if (error || !data) {
        const problem =
          (error as unknown as {
            code?: string;
            detail?: string;
            missingRequirements?: string[];
            missingDocuments?: string[];
          } | null) ?? null;
        throw new ReservationCommandError(response.status, problem);
      }
      return data as unknown as ReservationSummary;
    });
}

export function registerDocuments(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
): Promise<ReservationSummary> {
  return reservationsApiClient
    .POST('/reservations/{id}/commands/register-documents', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
      body: { companyId, branchId },
    })
    .then(({ data, error, response }) => {
      if (error || !data) {
        const problem =
          (error as unknown as {
            code?: string;
            detail?: string;
            missingRequirements?: string[];
            missingDocuments?: string[];
          } | null) ?? null;
        throw new ReservationCommandError(response.status, problem);
      }
      return data as unknown as ReservationSummary;
    });
}

export function confirmReservation(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
): Promise<ReservationSummary> {
  return reservationsApiClient
    .POST('/reservations/{id}/commands/confirm', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
      body: { companyId, branchId },
    })
    .then(({ data, error, response }) => {
      if (error || !data) {
        const problem =
          (error as unknown as {
            code?: string;
            detail?: string;
            missingRequirements?: string[];
            missingDocuments?: string[];
          } | null) ?? null;
        throw new ReservationCommandError(response.status, problem);
      }
      return data as unknown as ReservationSummary;
    });
}

export function cancelReservation(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  reason: 'CUSTOMER_REQUESTED_CHANGE' | 'NO_SHOW',
  note?: string,
): Promise<ReservationSummary> {
  return reservationsApiClient
    .POST('/reservations/{id}/commands/cancel', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
      body: { companyId, branchId, reason, note } as { companyId: string; branchId: string; reason: 'CUSTOMER_REQUESTED_CHANGE' | 'NO_SHOW'; note?: string },
    })
    .then(({ data, error, response }) => {
      if (error || !data) {
        const problem =
          (error as unknown as {
            code?: string;
            detail?: string;
            missingRequirements?: string[];
            missingDocuments?: string[];
          } | null) ?? null;
        throw new ReservationCommandError(response.status, problem);
      }
      return data as unknown as ReservationSummary;
    });
}

export class GcsDocumentUploadError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export async function requestReservationDocumentUploadSession(
  idToken: string,
  reservationId: string,
  companyId: string,
  branchId: string,
  documentType: ReservationDocumentType,
  contentType: ReservationDocumentContentType,
  contentLength: number,
): Promise<{ uploadUrl: string; objectUrl: string }> {
  const { data, error, response } = await reservationsApiClient.POST('/reservations/{id}/documents/upload-url', {
    params: { path: { id: reservationId } },
    headers: { Authorization: `Bearer ${idToken}` },
    body: { companyId, branchId, documentType, contentType, contentLength } as never,
  });
  if (error || !data) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new ReservationCommandError(response.status, problem);
  }
  return data as unknown as { uploadUrl: string; objectUrl: string };
}

export async function uploadReservationFileToGcs(uploadUrl: string, file: File): Promise<void> {
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!res.ok) {
    throw new GcsDocumentUploadError(`Error al subir el archivo a GCS (${res.status})`, res.status);
  }
}

export async function recordReservationDocument(
  idToken: string,
  reservationId: string,
  companyId: string,
  branchId: string,
  documentType: ReservationDocumentType,
  objectUrl: string,
): Promise<ReservationDocumentRecord> {
  const { data, error, response } = await reservationsApiClient.POST('/reservations/{id}/documents', {
    params: { path: { id: reservationId } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, documentType, objectUrl } as never,
  });
  if (error || !data) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new ReservationCommandError(response.status, problem);
  }
  return data as unknown as ReservationDocumentRecord;
}

/** W6: lista los documentos adjuntos a una reserva (GET /reservations/{id}/documents). */
export async function listReservationDocuments(
  idToken: string,
  reservationId: string,
  companyId: string,
  branchId: string,
): Promise<ReservationDocumentRecord[]> {
  const { data, error, response } = await reservationsApiClient.GET('/reservations/{id}/documents', {
    params: { path: { id: reservationId }, query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new ReservationApiError(response.status);
  return data as unknown as ReservationDocumentRecord[];
}

/** Mensajes en español por código de error de negocio de RES-06/07/08 (se usa el `detail` del back si viene). */
export const RESERVATION_ERROR_MESSAGES: Record<string, string> = {
  INVALID_SPLIT_PAYMENT:
    'El pago dividido no es válido: el segundo monto debe ser mayor que 0 y menor que el total, y cada medio de pago debe tener su propio número de operación.',
  OPERATION_NUMBER_ALREADY_USED:
    'Ese número de operación ya fue registrado en otro pago. Verifica el voucher e ingresa el número correcto.',
  ROLE_NOT_ALLOWED: 'Tu rol no tiene permiso para realizar esta acción.',
  RESERVATION_STATE_CONFLICT: 'La reserva ya no está en un estado que permita esta acción. Recarga para ver su estado actual.',
  VEHICLE_NOT_AVAILABLE: VEHICLE_NOT_AVAILABLE_MESSAGE,
  SALE_RESOLUTION_ALREADY_OPEN: 'Esta reserva ya tiene una venta pendiente de resolver.',
  ALTERNATIVE_VEHICLE_INVALID: 'El vehículo alternativo no es válido (mismo vehículo, otra sede o no está disponible). Elige otro.',
  ALTERNATIVE_VEHICLE_REQUIRED: 'Elige un vehículo alternativo para aceptar la oferta.',
  RESERVATION_VERSION_CONFLICT: 'La reserva cambió mientras trabajabas. Recarga para ver la versión actual.',
  INVALID_CANCEL_REASON:
    'Motivo de cancelación no válido: solo se permite cambio solicitado por el cliente o no presentación. La venta del vehículo se resuelve desde "Registrar venta".',
  IF_MATCH_REQUIRED: 'No se pudo verificar la versión de la reserva. Recarga e intenta de nuevo.',
  RESERVATION_EXCEEDS_GUARANTEE:
    'El monto de la reserva no puede superar la garantía del vehículo. No existe saldo a favor: elige otro vehículo o revisa la política de reserva.',
  INVALID_DEPOSIT_AMOUNT: 'El monto del pago no es válido. Revisa el monto de la reserva e inténtalo de nuevo.',
  HOLD_EXTENSION_LIMIT_EXCEEDED: 'Tope de 60 min alcanzado: el bloqueo presencial ya no se puede ampliar.',
  REASON_REQUIRED: 'Indica el motivo de la ampliación (mínimo 5 caracteres).',
  RESERVATION_START_NOT_REACHED:
    'Todavía no llegó la fecha pactada de la reserva: solo se puede continuar con el alquiler el día pactado.',
  RESERVATION_START_DATE_PASSED:
    'La fecha pactada de la reserva ya pasó. Si el cliente se presentó, indica el motivo de la llegada tardía para continuar con el alquiler; si no se presentó, aplica el protocolo de no-show.',
  RESERVATION_NO_SHOW_TOO_EARLY:
    'Todavía no se puede registrar el no-show: solo después de que termine el día pactado de la reserva (hora de Lima).',
  RESERVATION_CANCEL_NOTE_REQUIRED: 'Indica el motivo de la cancelación (mínimo 5 caracteres).',
  RESERVATION_NOT_CONFIRMED:
    'La reserva ya no está confirmada (cambió de estado o ya se convirtió en alquiler). Recarga para ver su estado actual.',
  RESERVATION_NOT_FOUND: 'La reserva no existe en esta empresa y sede.',
  CUSTOMER_BLOCKED: 'El cliente está en estado ROJO: no se le puede iniciar un alquiler.',
  INQUIRY_CONVERSION_REQUIRED:
    'La reserva solo se crea desde una Consulta (botón "Reservar este vehículo" en su detalle).',
  RESERVATION_REQUIREMENTS_NOT_MET:
    'Para confirmar una reserva remota se requiere el video 360° del vehículo y el documento de aceptación firmado (BR-RES-005, SC-RES-007).',
};

/** Codigos cuyo mensaje de negocio (decisiones 22-oct) prevalece sobre el `detail` tecnico del backend. */
const PREFERRED_MESSAGE_CODES = new Set([
  'RESERVATION_EXCEEDS_GUARANTEE',
  'INVALID_DEPOSIT_AMOUNT',
  'RESERVATION_START_NOT_REACHED',
  'RESERVATION_START_DATE_PASSED',
  'INQUIRY_CONVERSION_REQUIRED',
  'RESERVATION_REQUIREMENTS_NOT_MET',
  'HOLD_EXTENSION_LIMIT_EXCEEDED',
  'REASON_REQUIRED',
  'INVALID_SPLIT_PAYMENT',
  'OPERATION_NUMBER_ALREADY_USED',
]);

export function describeReservationError(error: ReservationCommandError): string {
  const code = error.problem?.code;
  if (error.isVehicleHeldByDraft) return heldByDraftMessage(error.problem?.heldUntil, formatLimaTime);
  if (code === 'REQUIREMENTS_INCOMPLETE') {
    const labels = error.problem?.missingRequirementLabels;
    if (labels && labels.length > 0) {
      return `Faltan requisitos para confirmar la reserva: ${labels.join(', ')}.`;
    }
    const missing = [
      ...(error.problem?.missingRequirements ?? []),
      ...(error.problem?.missingDocuments ?? []),
    ];
    if (missing.length > 0) {
      return `Faltan requisitos para confirmar la reserva: ${formatMissingRequirementsList(missing)}.`;
    }
    return error.problem?.detail?.trim() || 'Faltan requisitos obligatorios para confirmar la reserva.';
  }
  if (code && PREFERRED_MESSAGE_CODES.has(code)) return RESERVATION_ERROR_MESSAGES[code];
  return (
    error.problem?.detail?.trim() ||
    (error.problem?.code ? RESERVATION_ERROR_MESSAGES[error.problem.code] : undefined) ||
    'No se pudo completar la operación. Intenta de nuevo.'
  );
}

function commandError(
  version: number,
  error: unknown,
  status: number,
): never {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  throw new ReservationCommandError(status, (error as { code?: string; detail?: string } | null) ?? null);
}

/** RES-07 - Gerencia/Administración registra la venta del vehículo reservado (CONFIRMED -> PENDING_SALE_RESOLUTION). */
export function flagVehicleSale(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  opts: { alternativeVehicleId?: string; note?: string } = {},
  idempotencyKey = crypto.randomUUID(),
): Promise<ReservationSummary> {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  return reservationsApiClient
    .POST('/reservations/{id}/commands/flag-sale', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey },
      body: { companyId, branchId, alternativeVehicleId: opts.alternativeVehicleId, note: opts.note },
    })
    .then(({ data, error, response }) => {
      if (error || !data) commandError(version, error, response.status);
      return data as unknown as ReservationSummary;
    });
}

/**
 * RES-06 - cambia el vehículo de una reserva en borrador (POST .../commands/change-vehicle).
 * Limpia documentsCompletedAt y conserva el pago. Errores: 409 RESERVATION_STATE_CONFLICT / VEHICLE_NOT_AVAILABLE,
 * 412 RESERVATION_VERSION_CONFLICT, 422 ALTERNATIVE_VEHICLE_INVALID, 428 IF_MATCH_REQUIRED, 403 ROLE_NOT_ALLOWED.
 */
export function changeReservationVehicle(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  vehicleId: string,
  idempotencyKey = crypto.randomUUID(),
): Promise<ReservationSummary> {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  return reservationsApiClient
    .POST('/reservations/{id}/commands/change-vehicle', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey },
      body: { companyId, branchId, vehicleId },
    })
    .then(({ data, error, response }) => {
      if (error || !data) commandError(version, error, response.status);
      return data as unknown as ReservationSummary;
    });
}

/** RES-07 - resolución de la venta: ACCEPT_ALTERNATIVE (vuelve a DRAFT) o REJECT (CANCELLED + reembolso pendiente). */
export function resolveVehicleSale(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  decision: 'ACCEPT_ALTERNATIVE' | 'REJECT',
  opts: { alternativeVehicleId?: string; note?: string } = {},
  idempotencyKey = crypto.randomUUID(),
): Promise<ReservationSummary> {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  return reservationsApiClient
    .POST('/reservations/{id}/commands/resolve-sale', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey },
      body: { companyId, branchId, decision, alternativeVehicleId: opts.alternativeVehicleId, note: opts.note },
    })
    .then(({ data, error, response }) => {
      if (error || !data) commandError(version, error, response.status);
      return data as unknown as ReservationSummary;
    });
}

/** C4 - Confirmar transferencia de reembolso por venta del vehículo rechazado (POST .../commands/confirm-sale-refund-transfer). */
export function confirmSaleRefundTransfer(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  transferVoucher: string,
  transferredAt?: string,
  idempotencyKey = crypto.randomUUID(),
): Promise<ReservationSummary> {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  return reservationsApiClient
    .POST('/reservations/{id}/commands/confirm-sale-refund-transfer', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey },
      body: { companyId, branchId, transferVoucher, transferredAt: transferredAt ?? new Date().toISOString() },
    })
    .then(({ data, error, response }) => {
      if (error || !data) commandError(version, error, response.status);
      return data as unknown as ReservationSummary;
    });
}

/** C3 - Recordatorio 3 horas antes (POST .../commands/register-reminder). */
export function registerReservationReminder(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  _channel: 'WHATSAPP' | 'EMAIL',
  _reminderType: 'HOURS_3_BEFORE',
  status: 'SENT' | 'FAILED',
  failureReason?: string,
  idempotencyKey = crypto.randomUUID(),
): Promise<ReservationSummary> {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  return reservationsApiClient
    .POST('/reservations/{id}/commands/register-reminder', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey },
      body: { companyId, branchId, result: status, note: failureReason },
    })
    .then(({ data, error, response }) => {
      if (error || !data) commandError(version, error, response.status);
      return data as unknown as ReservationSummary;
    });
}

/** C1 - Servicio de aeropuerto (POST .../commands/request-airport-service). */
export function requestReservationAirportService(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  scheduledAt: string,
  location: string,
  additionalAmount: string,
  notes?: string,
  idempotencyKey = crypto.randomUUID(),
): Promise<ReservationSummary> {
  if (version == null) {
    throw new ReservationCommandError(428, { code: 'IF_MATCH_REQUIRED', detail: 'Versión de reserva no disponible. Recarga e intenta de nuevo.' });
  }
  return reservationsApiClient
    .POST('/reservations/{id}/commands/request-airport-service', {
      params: { path: { id }, header: { 'If-Match': `"${version}"` } },
      headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey },
      body: { companyId, branchId, scheduledAt, location, additionalAmount, notes },
    })
    .then(({ data, error, response }) => {
      if (error || !data) commandError(version, error, response.status);
      return data as unknown as ReservationSummary;
    });
}

export async function getReservationAirportService(
  idToken: string,
  id: string,
  _companyId: string,
  _branchId: string,
): Promise<AirportServiceResponse | null> {
  const { data, error, response } = await reservationsApiClient.GET('/reservations/{id}/airport-service', {
    params: { path: { id } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (response.status === 404) return null;
  if (error || !data) throw new ReservationApiError(response.status);
  return data as unknown as AirportServiceResponse;
}

/**
 * T5 - amplía el bloqueo de un borrador presencial (Front Office = permiso RESERVATION.CREATE, hasta 60 min totales). El endpoint aún no está en el
 * contrato generado, por eso va con `authenticatedFetch`. Errores: 409 VEHICLE_HELD_BY_DRAFT, 422 HOLD_EXTENSION_LIMIT_EXCEEDED.
 */
export async function extendReservationHold(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  reason: string,
): Promise<ReservationSummary> {
  const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
  const response = await authenticatedFetch(`${base}/reservations/${id}/hold/extend`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
      'If-Match': `"${version}"`,
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({ companyId, branchId, reason }),
  });
  if (!response.ok) {
    const problem = await response
      .json()
      .then((body) => body as { code?: string; detail?: string; heldUntil?: string })
      .catch(() => null);
    throw new ReservationCommandError(response.status, problem);
  }
  return (await response.json()) as ReservationSummary;
}

/**
 * Reunión 21-dic-2026 · GET /reservations/{id}/contract/document: PDF del contrato de reserva con los datos ya llenos
 * (solo lectura: no consume correlativos ni cambia el estado). Errores: 404 NO_ACTIVE_RESERVATION_CONTRACT_TEMPLATE,
 * 415 CONTRACT_TEMPLATE_FORMAT_UNSUPPORTED, 502 CONTRACT_TEMPLATE_STORAGE_ERROR (reintentable).
 */
export async function fetchReservationContractDocument(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<Blob> {
  const base = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
  const query = new URLSearchParams({ companyId, branchId }).toString();
  const response = await authenticatedFetch(`${base}/reservations/${encodeURIComponent(id)}/contract/document?${query}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}`, Accept: 'application/pdf' },
  });
  if (!response.ok) {
    const problem = await response
      .json()
      .then((body) => body as { code?: string; detail?: string })
      .catch(() => null);
    throw new ReservationCommandError(response.status, problem);
  }
  return response.blob();
}

export interface ReservationContractDocumentErrorInfo {
  message: string;
  retryable: boolean;
}

/** Traduce los errores del contrato de reserva imprimible al español. */
export function describeReservationContractDocumentError(err: unknown): ReservationContractDocumentErrorInfo {
  const status = (err as { status?: number } | null)?.status;
  const code = (err as { problem?: { code?: string } | null } | null)?.problem?.code;
  if (status === 404 && code === 'NO_ACTIVE_RESERVATION_CONTRACT_TEMPLATE') {
    return {
      message: 'No hay una plantilla de contrato de reserva activa. Pide a Gerencia que la cargue en Plantillas.',
      retryable: false,
    };
  }
  if (status === 404) return { message: 'No encontramos la reserva.', retryable: false };
  if (status === 415 || code === 'CONTRACT_TEMPLATE_FORMAT_UNSUPPORTED') {
    return { message: 'La plantilla de contrato de reserva está en Word; sube una plantilla en PDF.', retryable: false };
  }
  if (status === 403) return { message: 'No tienes permiso para imprimir el contrato de reserva.', retryable: false };
  if (status === 502 || code === 'CONTRACT_TEMPLATE_STORAGE_ERROR') {
    return { message: 'No pudimos obtener la plantilla del contrato de reserva. Intenta de nuevo.', retryable: true };
  }
  return { message: 'No pudimos generar el contrato de reserva. Intenta de nuevo.', retryable: true };
}
