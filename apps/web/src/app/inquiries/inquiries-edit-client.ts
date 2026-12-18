import { inquiriesApiClient } from '../../api/inquiries-api-client';
import type { components } from '../../api/inquiries.generated';
import { InquiryCommandError, type InquirySummary, type RequestedTransmission } from './inquiries-client';
import type { InquiryChannel } from './inquiry-status';

type UpdateInquiryBody = components['schemas']['UpdateInquiryRequest'];

/** Campos editables de `PATCH /inquiries/:id` (T11); todos opcionales: solo se envían los que cambian. */
type NullableOptionalKeys = 'contactName' | 'contactPhone' | 'inquiryDetails' | 'travelStartDate' | 'partySize';
export type UpdateInquiryFields = Omit<UpdateInquiryBody, 'companyId' | 'branchId' | NullableOptionalKeys> & {
  /** `null` explícito borra el campo (T4); ausente = no cambia. */
  destinationId?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  inquiryDetails?: string | null;
  travelStartDate?: string | null;
  partySize?: number | null;
  /** `null` = sin preferencia de transmisión; ausente = no cambia. */
  requestedTransmission?: RequestedTransmission | null;
};

/**
 * T11 - edita una consulta abierta (SOLO_PRECIO, REGISTRADA o COTIZADA). La versión viaja en `If-Match`.
 * Errores: 400 DESTINATION_REQUIRED / INVALID_ESTIMATED_DAYS, 403 ROLE_NOT_ALLOWED, 404 INQUIRY_NOT_FOUND /
 * CUSTOMER_NOT_FOUND, 412 INQUIRY_VERSION_CONFLICT, 422 INQUIRY_NOT_TRANSITIONABLE / CUSTOMER_BLOCKED.
 */
export async function updateInquiry(
  idToken: string,
  id: string,
  version: number,
  companyId: string,
  branchId: string,
  fields: UpdateInquiryFields,
): Promise<InquirySummary> {
  const { data, error, response } = await inquiriesApiClient.PATCH('/inquiries/{id}', {
    params: { path: { id }, header: { 'If-Match': `"${version}"`, 'Idempotency-Key': crypto.randomUUID() } },
    headers: { Authorization: `Bearer ${idToken}` },
    body: { companyId, branchId, ...fields } as unknown as components['schemas']['UpdateInquiryRequest'],
  });
  if (error || !data) {
    const problem = (error as unknown as { code?: string; detail?: string; message?: string | string[] } | null) ?? null;
    throw new InquiryCommandError(response.status, problem);
  }
  return data as unknown as InquirySummary;
}

const EDIT_ERROR_MESSAGES: Record<string, string> = {
  DESTINATION_REQUIRED: 'El destino no puede quedar vacío.',
  INVALID_ESTIMATED_DAYS: 'Los días estimados deben ser un número entero mayor que cero.',
  ROLE_NOT_ALLOWED: 'Tu rol no tiene permiso para editar consultas.',
  INQUIRY_NOT_FOUND: 'La consulta ya no existe en esta empresa y sede. Vuelve a la bandeja de consultas.',
  CUSTOMER_NOT_FOUND: 'El cliente indicado no existe en esta empresa.',
  INQUIRY_VERSION_CONFLICT: 'La consulta cambió mientras la editabas. Recarga la pantalla e inténtalo de nuevo.',
  INQUIRY_NOT_TRANSITIONABLE:
    'Esta consulta ya no se puede editar: está convertida, cerrada o cancelada. Recarga para ver su estado actual.',
  CUSTOMER_BLOCKED: 'El cliente está en estado ROJO y no se atiende en ningún proceso. Elige otro cliente.',
};

/** Mensaje en español para un error de `updateInquiry`; sin traducción usa el detalle del API o el texto de respaldo. */
export function describeInquiryEditError(error: unknown, fallback: string): string {
  if (error instanceof InquiryCommandError) {
    const code = error.problem?.code;
    if (code && EDIT_ERROR_MESSAGES[code]) return EDIT_ERROR_MESSAGES[code];
    if (error.status === 412) return EDIT_ERROR_MESSAGES.INQUIRY_VERSION_CONFLICT;
    return error.message || fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

/** Estados en los que el API permite editar (los terminales responden 422 INQUIRY_NOT_TRANSITIONABLE). */
export function isInquiryEditable(status: string): boolean {
  return status === 'SOLO_PRECIO' || status === 'REGISTRADA' || status === 'COTIZADA';
}

const trimOrEmpty = (value: string | null | undefined) => (value ?? '').trim();

/** Compara el formulario con la consulta cargada y devuelve solo los campos cambiados (PATCH parcial). */
export function buildInquiryChanges(
  inquiry: InquirySummary,
  form: {
    channel: string;
    destination: string;
    destinationId?: string | null;
    estimatedDays: string;
    travelStartDate: string;
    partySize: string;
    touristUse: boolean;
    isDirtRoad: boolean;
    /** '' = sin preferencia. Si no se informa, no se compara. */
    requestedTransmission?: string;
    contactName: string;
    contactPhone: string;
    inquiryDetails: string;
  },
): UpdateInquiryFields {
  const changes: UpdateInquiryFields = {};
  if (form.channel && form.channel !== (inquiry.channel ?? '')) changes.channel = form.channel as InquiryChannel;
  if (form.destination.trim() !== trimOrEmpty(inquiry.destination)) changes.destination = form.destination.trim();
  if (form.destinationId !== undefined && (form.destinationId ?? null) !== (inquiry.destinationId ?? null)) {
    changes.destinationId = form.destinationId ?? null;
  }
  if (form.estimatedDays.trim() !== '' && Number(form.estimatedDays) !== inquiry.estimatedDays) {
    changes.estimatedDays = Number(form.estimatedDays);
  }
  const previousStart = (inquiry.travelStartDate ?? '').slice(0, 10);
  if (form.travelStartDate && form.travelStartDate !== previousStart) changes.travelStartDate = form.travelStartDate;
  else if (!form.travelStartDate && previousStart) changes.travelStartDate = null;
  const partyText = form.partySize.trim();
  if (partyText !== '' && Number(partyText) !== (inquiry.partySize ?? null)) changes.partySize = Number(partyText);
  else if (partyText === '' && inquiry.partySize != null) changes.partySize = null;
  if (form.touristUse !== inquiry.touristUse) changes.touristUse = form.touristUse;
  if (form.isDirtRoad !== Boolean(inquiry.isDirtRoad)) changes.isDirtRoad = form.isDirtRoad;
  if (form.requestedTransmission !== undefined) {
    const next = (form.requestedTransmission || null) as RequestedTransmission | null;
    if (next !== (inquiry.requestedTransmission ?? null)) changes.requestedTransmission = next;
  }
  const text = (value: string, previous: string | null | undefined): string | null | undefined => {
    const next = value.trim();
    if (next === trimOrEmpty(previous)) return undefined;
    return next === '' ? null : next;
  };
  const name = text(form.contactName, inquiry.contactName);
  if (name !== undefined) changes.contactName = name;
  const phone = text(form.contactPhone, inquiry.contactPhone);
  if (phone !== undefined) changes.contactPhone = phone;
  const details = text(form.inquiryDetails, inquiry.inquiryDetails);
  if (details !== undefined) changes.inquiryDetails = details;
  return changes;
}
