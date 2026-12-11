import { authenticatedFetch } from '../../api/auth-fetch';
import { paymentsApiClient } from '../../api/payments-api-client';
import type { components } from '../../api/payments.generated';
import type { PaymentMethod } from '../shared/payment-proof';
import type { PendingChargeStatus } from './payment-domain';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

// Tipos del contrato (payments.yaml)
export type DepositSummary = components['schemas']['DepositSummary'];
export type DepositDetail = components['schemas']['DepositDetail'];
export type AdjustmentResponse = components['schemas']['AdjustmentResponse'];
export type DepositStatus = components['schemas']['DepositStatus'];
export type AdjustmentType = components['schemas']['AdjustmentType'];
export type DepositsSummary = components['schemas']['DepositsSummary'];
import type { RentalChargeBreakdownLine } from '../rentals/rental-charge-breakdown';

export type PaymentMovementSource = components['schemas']['PaymentMovement']['source'] | 'PENDING_CHARGE';
export type PaymentMovement = Omit<components['schemas']['PaymentMovement'], 'source'> & {
  source: PaymentMovementSource;
  lines?: RentalChargeBreakdownLine[] | null;
  breakdownSummary?: string | null;
  createdByEmail?: string | null;
  createdByName?: string | null;
  registradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  registradoEn?: string | null;
};

export interface PendingChargeItem {
  id: string;
  returnId: string;
  rentalId: string;
  customerId: string;
  clientName: string;
  vehiclePlate: string | null;
  concepto: string;
  conceptoLabel?: string;
  descripcion: string;
  monto: number;
  montoPagado?: number;
  saldoPendiente?: number;
  moneda: string;
  estado: PendingChargeStatus | string;
  createdAt: string;
  paymentMethod?: string | null;
  operationNumber?: string | null;
  payerName?: string | null;
  payerDocumentNumber?: string | null;
  voucherUrl?: string | null;
  paidAt?: string | null;
  paidByEmail?: string | null;
  paidByName?: string | null;
  createdByEmail?: string | null;
  createdByName?: string | null;
  registradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  registradoEn?: string | null;
  cobradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  cobradoEn?: string | null;
}

export interface PendingChargesMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface ListPendingChargesOptions {
  status?: PendingChargeStatus;
  limit?: number;
  offset?: number;
}

export interface CollectPendingChargeInput {
  method: PaymentMethod;
  amount: number;
  operationNumber?: string;
  payerName?: string;
  payerDocumentNumber?: string;
  voucherDocumentId: string;
}

export interface PaymentMovementsMeta {
  total: number;
  limit: number;
  offset: number;
}

export interface ListPaymentMovementsOptions {
  source?: PaymentMovementSource;
  limit?: number;
  offset?: number;
}

type RegisterAdjustmentBody = components['schemas']['RegisterAdjustmentRequest'];
type ApproveRefundBody = components['schemas']['ApproveRefundRequest'];
type CloseFinancialBody = components['schemas']['CloseFinancialRequest'];

/** Error HTTP de lectura (GET) — mismo patrón que IncidentApiError. */
export class PaymentApiError extends Error {
  readonly name = 'PaymentApiError';
  constructor(public readonly status: number) {
    super(`Error HTTP ${status} al consultar pagos y garantías`);
  }
}

/** Cuerpo problem+json que el backend devuelve en 4xx de comandos. */
export class PaymentCommandError extends Error {
  readonly name = 'PaymentCommandError';
  constructor(
    public readonly status: number,
    public readonly problem: { code?: string; detail?: string } | null,
  ) {
    super(problem?.detail ?? `La operación no se pudo completar (${status})`);
  }
}

const authHeaders = (idToken: string) => ({ Authorization: `Bearer ${idToken}` });

function toCommandError(error: unknown, status: number): PaymentCommandError {
  const problem = (error as { code?: string; detail?: string } | null | undefined) ?? null;
  return new PaymentCommandError(status, problem && typeof problem === 'object' ? problem : null);
}

export interface ListDepositsOptions {
  status?: DepositStatus;
  rentalId?: string;
  limit?: number;
  cursor?: { createdAt: string; id: string };
}

/** PAG-01 — resumen agregado por estado para tarjetas (GET /payments/deposits/summary). */
export async function getDepositsSummary(
  idToken: string,
  companyId: string,
  branchId: string,
): Promise<DepositsSummary> {
  const { data, error, response } = await paymentsApiClient.GET('/payments/deposits/summary', {
    params: { query: { companyId, branchId } },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new PaymentApiError(response.status);
  return data;
}

/** PAG-01 — bandeja de garantías (GET /payments/deposits, paginación keyset). */
export async function listDeposits(
  idToken: string,
  companyId: string,
  branchId: string,
  options: ListDepositsOptions = {},
  signal?: AbortSignal,
): Promise<{ data: DepositSummary[]; hasMore: boolean }> {
  const { data, error, response } = await paymentsApiClient.GET('/payments/deposits', {
    params: {
      query: {
        companyId,
        branchId,
        ...(options.status ? { status: options.status } : {}),
        ...(options.rentalId ? { rentalId: options.rentalId } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
        ...(options.cursor
          ? { cursorCreatedAt: options.cursor.createdAt, cursorId: options.cursor.id }
          : {}),
      },
    },
    headers: authHeaders(idToken),
    signal,
  });
  if (error || !data) throw new PaymentApiError(response.status);
  return { data: data.data, hasMore: data.meta.hasMore };
}

/** Finanzas — pagos recibidos de reserva, garantía, alquiler y cargos pendientes (GET /payments/movements). */
export async function listPaymentMovements(
  idToken: string,
  companyId: string,
  branchId: string,
  options: ListPaymentMovementsOptions = {},
  signal?: AbortSignal,
): Promise<{ data: PaymentMovement[]; meta: PaymentMovementsMeta }> {
  const { data, error, response } = await paymentsApiClient.GET('/payments/movements', {
    params: {
      query: {
        companyId,
        branchId,
        ...(options.source ? { source: options.source as components['schemas']['PaymentMovement']['source'] } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
        ...(options.offset !== undefined ? { offset: options.offset } : {}),
      },
    },
    headers: authHeaders(idToken),
    signal,
  });
  if (error || !data) throw new PaymentApiError(response.status);
  return { data: data.data as PaymentMovement[], meta: data.meta };
}

/** C5 Ronda 4 — listado de cargos pendientes a cobrar aparte (GET /payments/pending-charges). */
export async function listPendingCharges(
  idToken: string,
  companyId: string,
  branchId: string,
  options: ListPendingChargesOptions = {},
  signal?: AbortSignal,
): Promise<{ data: PendingChargeItem[]; meta: PendingChargesMeta }> {
  const qs = new URLSearchParams({ companyId, branchId });
  if (options.status) qs.set('status', options.status);
  if (options.limit !== undefined) qs.set('limit', String(options.limit));
  if (options.offset !== undefined) qs.set('offset', String(options.offset));
  const response = await authenticatedFetch(`${API_BASE_URL}/payments/pending-charges?${qs.toString()}`, {
    method: 'GET',
    headers: authHeaders(idToken),
    signal,
  });
  if (!response.ok) throw new PaymentApiError(response.status);
  return (await response.json()) as { data: PendingChargeItem[]; meta: PendingChargesMeta };
}

/** C5 Ronda 4 — registrar cobro de un cargo pendiente (POST /payments/pending-charges/{chargeId}/collect). */
export async function collectPendingCharge(
  idToken: string,
  chargeId: string,
  companyId: string,
  branchId: string,
  input: CollectPendingChargeInput,
  idempotencyKey?: string,
): Promise<PendingChargeItem> {
  const response = await authenticatedFetch(`${API_BASE_URL}/payments/pending-charges/${chargeId}/collect`, {
    method: 'POST',
    headers: {
      ...authHeaders(idToken),
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey ?? crypto.randomUUID(),
    },
    body: JSON.stringify({
      companyId,
      branchId,
      method: input.method,
      amount: input.amount,
      ...(input.operationNumber?.trim() ? { operationNumber: input.operationNumber.trim() } : {}),
      ...(input.payerName?.trim() ? { payerName: input.payerName.trim() } : {}),
      ...(input.payerDocumentNumber?.trim() ? { payerDocumentNumber: input.payerDocumentNumber.trim() } : {}),
      voucherDocumentId: input.voucherDocumentId,
    }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw toCommandError(body, response.status);
  }
  return body as PendingChargeItem;
}

/** PAG-02 — detalle con historial de ajustes (GET /payments/deposits/{depositId}). */
export async function getDeposit(
  idToken: string,
  depositId: string,
  companyId: string,
  branchId: string,
): Promise<DepositDetail> {
  const { data, error, response } = await paymentsApiClient.GET('/payments/deposits/{depositId}', {
    params: { path: { depositId }, query: { companyId, branchId } },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new PaymentApiError(response.status);
  return data;
}

export interface RegisterAdjustmentInput {
  type: AdjustmentType;
  amount: number;
  reason: string;
}

/** PAG-02 — registrar ajuste append-only (POST /payments/deposits/{depositId}/adjustments). */
export async function registerAdjustment(
  idToken: string,
  depositId: string,
  companyId: string,
  branchId: string,
  input: RegisterAdjustmentInput,
): Promise<AdjustmentResponse> {
  const body: RegisterAdjustmentBody = {
    companyId,
    branchId,
    type: input.type,
    amount: input.amount,
    reason: input.reason,
  };
  const { data, error, response } = await paymentsApiClient.POST(
    '/payments/deposits/{depositId}/adjustments',
    {
      params: { path: { depositId } },
      headers: authHeaders(idToken),
      body,
    },
  );
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

/** PAG-02 — aprobar devolución (POST /payments/deposits/{depositId}/approve-refund). */
export async function approveRefund(
  idToken: string,
  depositId: string,
  companyId: string,
  branchId: string,
  notes?: string,
): Promise<DepositDetail> {
  const body: ApproveRefundBody = {
    companyId,
    branchId,
    ...(notes ? { notes } : {}),
  };
  const { data, error, response } = await paymentsApiClient.POST(
    '/payments/deposits/{depositId}/approve-refund',
    {
      params: { path: { depositId } },
      headers: authHeaders(idToken),
      body,
    },
  );
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

/** PAG-02 — cerrar expediente financiero (POST /payments/deposits/{depositId}/close). */
export async function closeFinancial(
  idToken: string,
  depositId: string,
  companyId: string,
  branchId: string,
  retainedAmount: number,
  notes: string,
): Promise<DepositDetail> {
  const body: CloseFinancialBody = {
    companyId,
    branchId,
    retainedAmount,
    notes,
  };
  const { data, error, response } = await paymentsApiClient.POST(
    '/payments/deposits/{depositId}/close',
    {
      params: { path: { depositId } },
      headers: authHeaders(idToken),
      body,
    },
  );
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}
