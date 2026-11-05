import { returnsApiClient } from '../../api/returns-api-client';
import type {
  RegisterReminderInput,
  ReturnAlertItem,
  ReturnAlertType,
  ReturnReminder,
  ReturnReminderInboxItem,
  ReturnReminderStatus,
  ReturnResponse,
} from './returns-types';
import { ReturnApiError, ReturnCommandError } from './returns-client';

function authHeaders(idToken: string): Record<string, string> {
  return { Authorization: `Bearer ${idToken}` };
}

function commandHeaders(idToken: string, version?: number): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${idToken}`,
    'Idempotency-Key': crypto.randomUUID(),
  };
  if (version !== undefined) headers['If-Match'] = `"${version}"`;
  return headers;
}

export interface ResponsibilityTemplateResult {
  type: string;
  name: string;
  content: string;
  version: number;
  documentUrl?: string | null;
  documentFormat?: string | null;
}

/** PROP-015b / BR-DEV-009 — plantilla activa del documento de responsabilidad para firma del cliente. */
export async function getResponsibilityTemplate(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<ResponsibilityTemplateResult> {
  const { data, error, response } = await returnsApiClient.GET('/returns/{id}/responsibility-template', {
    params: { path: { id }, query: { companyId, branchId } },
    headers: authHeaders(idToken),
  });
  if (error || !data) {
    const errorBody = error as { message?: string | string[]; detail?: string } | undefined;
    const message = Array.isArray(errorBody?.message)
      ? errorBody?.message.join(', ')
      : errorBody?.message || errorBody?.detail;
    throw new ReturnApiError(response.status, message);
  }
  return data as unknown as ResponsibilityTemplateResult;
}

// --- DEV-01 / BR-DEV-004 - recordatorios (envio manual-asistido por WhatsApp) -----------------

/** DEV-01 - bandeja de recordatorios. Sin `status` el backend devuelve PENDING + FAILED, el mas urgente primero. */
export async function listReturnReminders(
  idToken: string,
  companyId: string,
  branchId: string,
  options: { status?: ReturnReminderStatus; limit?: number } = {},
): Promise<ReturnReminderInboxItem[]> {
  const { data, error, response } = await returnsApiClient.GET('/returns/reminders', {
    params: {
      query: {
        companyId,
        branchId,
        ...(options.status ? { status: options.status } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
      },
    },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  return data as unknown as ReturnReminderInboxItem[];
}

/** El If-Match del recordatorio lleva su `etag` tal cual (ya viene entrecomillado); si llegara sin comillas se agregan. */
function reminderIfMatch(etag: string): string {
  return etag.startsWith('"') || etag.startsWith('W/') ? etag : `"${etag}"`;
}

/**
 * DEV-01 - registra el resultado del envio manual del recordatorio. If-Match = `reminder.etag`
 * (version del recordatorio; el comando NO cambia la version del expediente).
 */
export async function registerReturnReminder(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  reminderEtag: string,
  input: RegisterReminderInput,
): Promise<ReturnReminder> {
  const headers = commandHeaders(idToken);
  headers['If-Match'] = reminderIfMatch(reminderEtag);
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/register-reminder', {
    params: { path: { id } } as unknown as never,
    headers,
    body: {
      companyId,
      branchId,
      result: input.result,
      ...(input.sentAt ? { sentAt: input.sentAt } : {}),
      ...(input.note ? { note: input.note } : {}),
    } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnReminder;
}

// --- DEV-07 / DEV-08 - alertas operativas ----------------------------------------------------

/** Garantia por liberar (24 h) e inmovilizacion > 24 h sin cobrar. Solo lectura; sin `type` trae ambos tipos. */
export async function listReturnAlerts(
  idToken: string,
  companyId: string,
  branchId: string,
  options: { type?: ReturnAlertType; limit?: number } = {},
): Promise<ReturnAlertItem[]> {
  const { data, error, response } = await returnsApiClient.GET('/returns/alerts', {
    params: {
      query: {
        companyId,
        branchId,
        ...(options.type ? { type: options.type } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
      },
    },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  return data as unknown as ReturnAlertItem[];
}

// --- DEV-05 / PD-07 - marcas por zona de DEV-05 persistidas en el servidor ------------------

export interface ReturnZoneMarkItem {
  zone: 'FRONTAL' | 'LATERAL_IZQUIERDO' | 'LATERAL_DERECHO' | 'POSTERIOR' | 'INTERIOR';
  mark: 'NO_DAMAGE' | 'DAMAGE';
  markedBy?: string;
  markedAt?: string;
}

export interface ReturnZoneMarksResult {
  returnId: string;
  marks: ReturnZoneMarkItem[];
  complete: boolean;
  route: 'NO_DAMAGE' | 'DAMAGE' | null;
}

export async function getReturnZoneMarks(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<ReturnZoneMarksResult> {
  const { data, error, response } = await returnsApiClient.GET('/returns/{id}/zone-marks', {
    params: { path: { id }, query: { companyId, branchId } },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  return data as unknown as ReturnZoneMarksResult;
}

export async function recordReturnZoneMarks(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  marks: Array<{
    zone: 'FRONTAL' | 'LATERAL_IZQUIERDO' | 'LATERAL_DERECHO' | 'POSTERIOR' | 'INTERIOR';
    mark: 'NO_DAMAGE' | 'DAMAGE';
  }>,
): Promise<ReturnZoneMarksResult> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/zone-marks', {
    params: { path: { id } },
    headers: authHeaders(idToken),
    body: { companyId, branchId, marks },
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnZoneMarksResult;
}

/** SC-DEV-004.01 / EX-DEV-001 - Notificación formal al titular ausente cuando devuelve un tercero. */
export async function recordHolderNotification(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  body: {
    channel: string;
    contactedAt: string;
    notifiedBy: string;
    observations?: string;
  },
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/record-holder-notification', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, ...body },
  });
  if (error || !data) {
    throw new ReturnCommandError(response?.status ?? 500, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}
