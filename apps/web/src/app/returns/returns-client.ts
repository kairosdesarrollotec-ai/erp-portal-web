import { returnsApiClient } from '../../api/returns-api-client';
import type {
  DepositManualDeduction,
  DepositReview,
  ManualCheckAnswerInput,
  ManualDeductionType,
  AlcoholEscalation,
  AlcoholEscalationDecision,
  AssessDamageInput,
  CompleteInspectionInput,
  CosmeticTariffItem,
  CustodyHolder,
  DamageOrigin,
  DamageSeverity,
  ImmobilizationChargeResponse,
  ListReturnsOptions,
  ReceiveProvisionalInput,
  ResponsibilityDocumentInput,
  ResponsibilityDocumentSummary,
  ResolveAlcoholEscalationInput,
  ReturnAlcoholTestResult,
  ReturnDamageResponse,
  ReturnEvidenceContentType,
  ReturnEvidenceResponse,
  ReturnEvidenceType,
  ReturnEvidenceUploadSession,
  ReturnFuelLevel,
  ReturnResponse,
  ReturnStatus,
  CustomerRiskStatus,
  RegisterReminderInput,
  ReturnAlertItem,
  ReturnAlertType,
  ReturnAlerts,
  ReturnLateness,
  ReturnLatenessCharge,
  LatenessTier,
  ReturnReminder,
  ReturnReminderInboxItem,
  ReturnReminderResult,
  ReturnReminderStatus,
} from './returns-types';

export type {
  DepositManualDeduction,
  DepositReview,
  ManualCheckAnswerInput,
  ManualDeductionType,
  AlcoholEscalation,
  AlcoholEscalationDecision,
  AssessDamageInput,
  CompleteInspectionInput,
  CosmeticTariffItem,
  CustodyHolder,
  CustomerRiskStatus,
  DamageOrigin,
  DamageSeverity,
  ImmobilizationChargeResponse,
  ListReturnsOptions,
  ReceiveProvisionalInput,
  ResponsibilityDocumentInput,
  ResponsibilityDocumentSummary,
  ResolveAlcoholEscalationInput,
  ReturnAlcoholTestResult,
  ReturnDamageResponse,
  ReturnEvidenceContentType,
  ReturnEvidenceResponse,
  ReturnEvidenceType,
  ReturnEvidenceUploadSession,
  ReturnFuelLevel,
  ReturnResponse,
  ReturnStatus,
  RegisterReminderInput,
  ReturnAlertItem,
  ReturnAlertType,
  ReturnAlerts,
  ReturnLateness,
  ReturnLatenessCharge,
  LatenessTier,
  ReturnReminder,
  ReturnReminderInboxItem,
  ReturnReminderResult,
  ReturnReminderStatus,
};

/** Error HTTP de lectura (GET) - mismo patron que RentalApiError. */
export class ReturnApiError extends Error {
  readonly name = 'ReturnApiError';
  constructor(
    public readonly status: number,
    public readonly apiMessage?: string,
  ) {
    super(apiMessage ?? `Error HTTP ${status} al consultar devoluciones`);
  }
}

/** Cuerpo `problem+json` que el backend devuelve en 4xx de comandos. */
export class ReturnCommandError extends Error {
  readonly name = 'ReturnCommandError';
  constructor(
    public readonly status: number,
    public readonly problem: { code?: string; detail?: string } | null,
  ) {
    super(problem?.detail ?? `La operacion no se pudo completar (${status})`);
  }
}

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

/** DEV-01 - bandeja (GET /returns, paginacion keyset). */
export async function listReturns(
  idToken: string,
  companyId: string,
  branchId: string,
  options: ListReturnsOptions = {},
): Promise<ReturnResponse[]> {
  const { data, error, response } = await returnsApiClient.GET('/returns', {
    params: {
      query: {
        companyId,
        branchId,
        ...(options.status ? { status: options.status } : {}),
        ...(options.createdBy ? { createdBy: options.createdBy } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
        ...(options.cursor ? { cursorCreatedAt: options.cursor.createdAt, cursorId: options.cursor.id } : {}),
      },
    },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  return data as unknown as ReturnResponse[];
}

/** Expediente de devolucion - fuente de verdad de cada pantalla del proceso. */
export async function getReturn(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.GET('/returns/{id}', {
    params: { path: { id }, query: { companyId, branchId } },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  return data as unknown as ReturnResponse;
}

/** DEV-01 - programa la devolucion de un alquiler activo (POST /returns). */
export async function scheduleReturn(
  idToken: string,
  companyId: string,
  branchId: string,
  rentalId: string,
  scheduledAt: string,
  notes?: string,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns', {
    headers: commandHeaders(idToken),
    body: { companyId, branchId, rentalId, scheduledAt, ...(notes ? { notes } : {}) } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEV-02 - recepcion fisica provisional (POST /returns/receive-provisional). */
export async function receiveProvisional(
  idToken: string,
  companyId: string,
  branchId: string,
  rentalId: string,
  input: ReceiveProvisionalInput,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/receive-provisional', {
    headers: commandHeaders(idToken),
    body: {
      companyId,
      branchId,
      rentalId,
      mileageAtReturn: input.mileageAtReturn,
      fuelLevelAtReturn: input.fuelLevelAtReturn,
      customerPresent: input.customerPresent,
      ...(input.identityVerified !== undefined ? { identityVerified: input.identityVerified } : {}),
      ...(input.identityDocumentType ? { identityDocumentType: input.identityDocumentType } : {}),
      ...(input.identityDocumentNumber ? { identityDocumentNumber: input.identityDocumentNumber } : {}),
      ...(input.identityMatchesHolder !== undefined ? { identityMatchesHolder: input.identityMatchesHolder } : {}),
      ...(input.identityResult ? { identityResult: input.identityResult } : {}),
      ...(input.observation ? { observation: input.observation } : {}),
      ...(input.notes ? { notes: input.notes } : {}),
    } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEV-03 - alcolimetro de salida. */
export async function registerReturnAlcoholTest(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  result: ReturnAlcoholTestResult,
  notes?: string,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/register-alcohol-test', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, result, ...(notes ? { notes } : {}) } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEC-DEV-LATE-CHARGE-002 - cargo por retraso MANUAL (monto digitado por usuario autorizado; sin cálculo automático). */
export async function registerReturnLateCharge(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  amount: number,
  notes?: string,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/register-late-charge', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, amount, ...(notes ? { notes } : {}) } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEC-DEV-FUEL-PENALTY-001 (BDD-04 §9.6.1) - multa por combustible faltante manual / ajustada. */
export async function registerReturnFuelPenalty(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  amount: number,
  reason: string,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/register-fuel-penalty', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, amount, reason } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEV-04/05 - cierra el checklist y categoriza el estado de danos. */
export async function completeInspection(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: CompleteInspectionInput,
): Promise<ReturnResponse> {
  const { responsibilityDocument: doc } = input;
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/complete-inspection', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: {
      companyId,
      branchId,
      hasDamages: input.hasDamages,
      ...(input.damagesDescription ? { damagesDescription: input.damagesDescription } : {}),
      ...(input.notes ? { notes: input.notes } : {}),
      ...(doc
        ? {
            responsibilityDocument: {
              signerName: doc.signerName,
              signerIsHolder: doc.signerIsHolder,
              ...(!doc.signerIsHolder && doc.signerRelationToHolder ? { signerRelationToHolder: doc.signerRelationToHolder } : {}),
              signatureData: doc.signatureData,
            },
          }
        : {}),
    } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEV-03 - decision de Gerencia ante alcolimetro desfavorable/rechazado (BR-DEV-005). */
export async function resolveAlcoholEscalation(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: ResolveAlcoholEscalationInput,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/resolve-alcohol-escalation', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: {
      companyId,
      branchId,
      decision: input.decision,
      markCustomerRed: input.markCustomerRed,
      notes: input.notes,
    } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEV-06/07/08 - evalua un dano (estetico por tarifario / tecnico por informe Motrix). */
export async function assessDamage(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: AssessDamageInput,
): Promise<ReturnDamageResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/assess-damage', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, ...input } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnDamageResponse;
}

/** DEV-08 - cobro de dias de paralizacion (BR-DEV-011). La tarifa diaria la fija el servidor (la del vehiculo). */
export async function chargeImmobilization(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: { damageId?: string; daysCharged: number; notes?: string },
): Promise<ImmobilizationChargeResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/charge-immobilization', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, ...input } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ImmobilizationChargeResponse;
}

/** DEV-07 - tarifario oficial de danos esteticos (unica fuente: el backend). */
export async function getCosmeticTariff(idToken: string, companyId: string, branchId: string): Promise<CosmeticTariffItem[]> {
  const { data, error, response } = await returnsApiClient.GET('/returns/cosmetic-tariff', {
    params: { query: { companyId, branchId } },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  const body = data as unknown as { items?: CosmeticTariffItem[] };
  return body.items ?? [];
}

/** DEV-09 - cierre financiero de garantia y penalidades. */
export async function closeFinancial(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  refundAmount: number,
  retainedAmount: number,
  notes?: string,
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/close-financial', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: {
      companyId,
      branchId,
      refundAmount,
      retainedAmount,
      ...(notes ? { notes } : {}),
    } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEV-10 - cierre formal y archivo del expediente (accion irreversible). */
export async function closeReturn(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: { signatureData?: string; generateWarrantyAct?: boolean; notes?: string },
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/close', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, ...input } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEC-DEV-IMMOBILIZE-001 - registra aceptación o rechazo del informe mecánico/Motrix por parte del cliente. */
export async function recordMechanicReport(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: { accepted: boolean; observation?: string },
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/record-mechanic-report', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    // Contrato returns.yaml (RecordMechanicReportRequest): la observacion viaja como `notes`.
    body: { companyId, branchId, accepted: input.accepted, notes: input.observation } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

/** DEC-DEV-LEGAL-001 - anota la escalación del expediente al área legal. */
export async function escalateLegal(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: { reason: string; legalCaseNumber?: string },
): Promise<ReturnResponse> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/escalate-legal', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    // Contrato returns.yaml (EscalateLegalRequest): un unico campo `notes` (motivo + n.o de caso si existe).
    body: {
      companyId,
      branchId,
      notes: input.legalCaseNumber ? `${input.reason} (Caso legal N.° ${input.legalCaseNumber})` : input.reason,
    } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as ReturnResponse;
}

// --- DEV-01 / DEV-05 / DEV-07 / DEV-08 - Recordatorios, marcas y alertas (extraídos para cumplir File Size Pattern <500) ---
export {
  type ResponsibilityTemplateResult,
  getResponsibilityTemplate,
  listReturnReminders,
  registerReturnReminder,
  listReturnAlerts,
  type ReturnZoneMarkItem,
  type ReturnZoneMarksResult,
  getReturnZoneMarks,
  recordReturnZoneMarks,
  recordHolderNotification,
} from './returns-reminders-client';

// --- DEV-04 / TR-08 - evidencia real (foto/video) de retorno ---
export {
  ReturnEvidenceUploadError,
  requestReturnEvidenceUploadSession,
  uploadReturnEvidenceToGcs,
  recordReturnEvidence,
  listReturnEvidence,
  deleteReturnEvidence,
} from './returns-evidence-client';

/** REQ-VR-13 - estado de la revisión previa de garantía (GET /returns/{id}/deposit-review). */
export async function getDepositReview(idToken: string, id: string, companyId: string, branchId: string): Promise<DepositReview> {
  const { data, error, response } = await returnsApiClient.GET('/returns/{id}/deposit-review', {
    params: { path: { id }, query: { companyId, branchId } } as unknown as never,
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ReturnApiError(response.status);
  return data as unknown as DepositReview;
}

/** BR-DEV-GAR-004/005 - completa y registra la revisión previa (respuestas a los puntos manuales). */
export async function completeDepositReview(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  manualAnswers: ManualCheckAnswerInput[],
  notes?: string,
): Promise<DepositReview> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/complete-deposit-review', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, manualAnswers, ...(notes ? { notes } : {}) } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as DepositReview;
}

/** BR-DEV-GAR-006 - registra un descuento manual de garantía (limpieza, llanta, otros). */
export async function registerManualDeduction(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  input: { type: ManualDeductionType; amount: number; reason: string },
): Promise<DepositManualDeduction> {
  const { data, error, response } = await returnsApiClient.POST('/returns/{id}/commands/register-manual-deduction', {
    params: { path: { id } } as unknown as never,
    headers: commandHeaders(idToken, version),
    body: { companyId, branchId, ...input } as unknown as never,
  });
  if (error || !data) {
    throw new ReturnCommandError(response.status, (error as unknown as { code?: string; detail?: string } | null) ?? null);
  }
  return data as unknown as DepositManualDeduction;
}
