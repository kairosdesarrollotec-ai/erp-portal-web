import type { RentalStatus, NotaryResult, AlcoholTestResult } from './rental-status';
import { rentalsApiClient } from '../../api/rentals-api-client';
import { authenticatedFetch } from '../../api/auth-fetch';
import type { components } from '../../api/rentals.generated';
import type { GuaranteePaymentBody, RentPaymentBody } from '../shared/payment-proof';
import type { EvaluateNotaryIdentity, IdentityMode, ReniecResult } from './stage3-reniec';
export type { RentalStatus, NotaryResult, AlcoholTestResult };

/** rentals.yaml 1.18.0 + W6: campos nuevos de verifications.reniec en el expediente. */
export interface RentalFileReniecExtras {
  identityMode?: IdentityMode | null;
  verifierName?: string | null;
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
  result?: ReniecResult | null;
  backgroundCheckReviewed?: boolean | null;
}

export interface RentalFileInspectionExtras {
  inspectedByEmail?: string | null;
  inspectedByName?: string | null;
  checklistPhotoCount?: number | null;
  checklistVideoCount?: number | null;
  otherEvidenceCount?: number | null;
  otherEvidenceByZone?: Record<string, number> | null;
}

export interface RentalFileContractExtras {
  contractNumber?: string | null;
  status?: 'DRAFT' | 'ISSUED' | 'VOIDED' | 'NOT_ISSUED' | null;
  printCount?: number | null;
  lastPrintedAt?: string | null;
  voidedAt?: string | null;
  voidReason?: string | null;
}

export interface RentalFileRentPaymentExtra {
  amount?: number | null;
  paidAt?: string | null;
  paymentMethod?: string | null;
  method?: string | null;
  operationNumber?: string | null;
  voucherUrl?: string | null;
  paidByEmail?: string | null;
  paidByName?: string | null;
  registeredByEmail?: string | null;
  registeredByName?: string | null;
}

export type RentalFileRequirementItem = components['schemas']['RentalFileResponse']['requirements'][number] & {
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
};

export type RentalFileResponse = Omit<components['schemas']['RentalFileResponse'], 'requirements'> & {
  signedLinksLimited?: boolean;
  contractNumber?: string | null;
  contractStatus?: 'DRAFT' | 'ISSUED' | 'VOIDED' | 'NOT_ISSUED' | null;
  contractPrintCount?: number | null;
  contractLastPrintedAt?: string | null;
  contractVoidedAt?: string | null;
  contractVoidReason?: string | null;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  verifiedById?: string | null;
  verifiedByEmail?: string | null;
  verifiedByName?: string | null;
  reniecVerifiedByEmail?: string | null;
  reniecVerifiedByName?: string | null;
  alcoholTestedAt?: string | null;
  alcoholTestedById?: string | null;
  alcoholTestedByEmail?: string | null;
  alcoholTestedByName?: string | null;
  notaryBiometricStatus?: string | null;
  rentPayment?: RentalFileRentPaymentExtra | null;
  requirements: RentalFileRequirementItem[];
  verifications: {
    reniec?: components['schemas']['RentalFileResponse']['verifications']['reniec'] & RentalFileReniecExtras;
    notaryBiometric?: components['schemas']['RentalFileResponse']['verifications']['notaryBiometric'] & {
      status?: string | null;
      verifiedByEmail?: string | null;
      verifiedByName?: string | null;
    };
    alcoholTest?: components['schemas']['RentalFileResponse']['verifications']['alcoholTest'] & {
      testedByEmail?: string | null;
      testedByName?: string | null;
      videoUrl?: string | null;
    };
  };
  contract: components['schemas']['RentalFileResponse']['contract'] & RentalFileContractExtras;
  deliveryInspection: components['schemas']['RentalFileResponse']['deliveryInspection'] & RentalFileInspectionExtras;
  returnInspection: components['schemas']['RentalFileResponse']['returnInspection'] & RentalFileInspectionExtras;
  returnClosure?: (NonNullable<components['schemas']['RentalFileResponse']['returnClosure']> & {
    closedByEmail?: string | null;
    closedByName?: string | null;
    guaranteeAmount?: number | null;
    retainedAmount?: number | null;
    refundedAmount?: number | null;
    extraToCollect?: number | null;
    retenidoDeGarantia?: number | null;
    cargosAparte?: Array<{
      id: string;
      concepto?: string;
      descripcion: string;
      monto: number;
      moneda?: string;
      estado: string;
      paidByEmail?: string | null;
      paidByName?: string | null;
      cobradoPor?: { id: string; correo?: string | null; nombre: string } | null;
    }>;
    saldoPendienteCobro?: { monto: number; moneda: string } | null;
    resolucionGarantia?: 'LIBERAR' | 'RETENER_TODO' | 'SIN_GARANTIA';
    notificacionTitularPendiente?: boolean;
  }) | null;
};

/** Error HTTP de lectura (GET) - mismo patron que ReservationApiError. */
export class RentalApiError extends Error {
  readonly name = 'RentalApiError';
  constructor(public readonly status: number) {
    super(`Error HTTP ${status} al consultar alquileres`);
  }
}

/** Cuerpo `problem+json` que el backend devuelve en 409/422/403. */
export class RentalCommandError extends Error {
  constructor(
    public readonly status: number,
    /** `missingDocuments`/`requiredDocuments` llegan en 422 DOCUMENTS_INCOMPLETE (BR-CON-004); `missing` llega en 422 PAYMENT_PROOF_REQUIRED. */
    public readonly problem: {
      code?: string;
      detail?: string;
      missing?: unknown;
      missingDocuments?: unknown;
      requiredDocuments?: unknown;
    } | null,
  ) {
    super(problem?.detail ?? `La operacion no se pudo completar (${status})`);
  }
}

export type {
  RentalPartyResponse,
  NotaryEvaluationResponse,
  RentalRequiredDocument,
  RentalRequiredGuarantee,
  RentalCancellation,
  RentalGuaranteePayment,
  RentalContractResponse,
  ContractHolderType,
  ContractTemplateSelectionResponse,
  ReservationCreditResponse,
  ExtensionRequirementsResponse,
  RentalExtensionResponse,
  RentalDepositResponse,
  CompanyDriverChargeResponse,
  VehicleDataWarning,
  RentalResponse,
  ValidateDocumentsPayload,
  RentalAirportServiceResponse,
  NotaryScheduleResponse,
  NotaryScheduleWindow,
  NotaryScheduleEvaluation,
} from './rentals-client-types';
import type {
  RentalResponse, ValidateDocumentsPayload, RentalAirportServiceResponse,
  CreateRentalBody, CreateRentalFromReservationBody, ValidateDocumentsBody,
  RegisterAlcoholTestBody, EvaluateNotaryBody, ApproveNotaryExceptionBody,
  FormalizeContractBody, CompleteDeliveryBody, RegisterAuthorizedDriverBody,
  RegisterCompanionBody, SetCompanyDriverDailyRateBody, NotaryEvaluationResponse,
  ContractHolderType, ContractTemplateSelectionResponse, NotaryScheduleResponse,
} from './rentals-client-types';

/** ALQ-01 - bandeja de alquileres (GET /rentals). */
export async function listRentals(
  idToken: string,
  companyId: string,
  branchId: string,
  status?: RentalStatus,
): Promise<RentalResponse[]> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals', {
    params: {
      query: {
        companyId,
        branchId,
        ...(status ? { status } : {}),
      },
    },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as RentalResponse[];
}

/** Detalle de un alquiler - fuente de verdad de cada etapa del asistente. */
export async function getRental(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals/{id}', {
    params: { path: { id }, query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as RentalResponse;
}

/** EXP-01 - expediente consolidado de un alquiler (GET /rentals/{id}/file). */
export async function getRentalFile(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<RentalFileResponse> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals/{id}/file', {
    params: { path: { id }, query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as RentalFileResponse;
}

/**
 * ALQ-02 - crea un expediente de alquiler. Decision 22-oct: el alquiler solo nace de una Consulta, por eso
 * `inquiryId` es obligatorio. La via normal es `convertInquiryToRental` (CON-04); esta funcion queda por
 * compatibilidad y el backend puede responder 422 INQUIRY_CONVERSION_REQUIRED.
 */
export async function createRental(
  idToken: string,
  companyId: string,
  branchId: string,
  customerId: string,
  vehicleId: string,
  opts: { inquiryId: string; planCode?: string; startAt?: string; expectedEndAt?: string },
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals', {
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, customerId, vehicleId, ...opts } as unknown as CreateRentalBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/** ALQ-02 - crea el expediente a partir de una Reserva ("Continuar con alquiler"); `lateArrivalReason` convierte una reserva con fecha pasada (B2). */
export async function createRentalFromReservation(
  idToken: string,
  companyId: string,
  branchId: string,
  reservationId: string,
  planCode?: string,
  lateArrivalReason?: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/from-reservation/{reservationId}', {
    params: { path: { reservationId } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: {
      companyId,
      branchId,
      ...(planCode ? { planCode } : {}),
      // B2: el API exige el motivo (min. 5) cuando el cliente llega pasada la fecha pactada.
      ...(lateArrivalReason ? { lateArrivalReason } : {}),
    } as unknown as CreateRentalFromReservationBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/** ENTREGA-01. */
export async function validateDocuments(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  payload?: ValidateDocumentsPayload,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/validate-documents', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, ...payload } as unknown as ValidateDocumentsBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/** ENTREGA-02. */
export async function registerAlcoholTest(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  result: AlcoholTestResult,
  notes?: string,
  /** Ola 2 (T3): en el paso 2 solo se confirma MTC (obligatoria con FAVORABLE); RENIEC pasó a la evaluación notarial (paso 3). */
  verification?: { mtcVerified: boolean },
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/register-alcohol-test', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, result, notes, ...(verification ?? {}) } as unknown as RegisterAlcoholTestBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/** ENTREGA-03 - matriz notarial. */
export async function evaluateNotary(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  /**
   * rentals.yaml 1.18.0: modalidad de identidad. NOTARY envia biometricVerified (+ hoja BIOMETRIC_SHEET ya subida);
   * RENIEC envia reniecVerified o la excepcion de Gerencia (+ constancia RENIEC_RECORD ya subida) y los opcionales del registro.
   */
  identity: EvaluateNotaryIdentity,
): Promise<{ rental: RentalResponse; evaluation: NotaryEvaluationResponse }> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/evaluate-notary', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, ...identity } as unknown as EvaluateNotaryBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as { rental: RentalResponse; evaluation: NotaryEvaluationResponse };
}

/**
 * Bloque F2/F4 (15-dic-2026) - horario vigente de la notaría y disponibilidad en una fecha/hora (GET /rentals/notary-schedule?at=).
 * Se consulta con fetch directo hasta regenerar `rentals.generated.ts` con el contrato nuevo.
 */
export async function getNotarySchedule(
  idToken: string,
  at?: string,
  signal?: AbortSignal,
): Promise<NotaryScheduleResponse> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
  const query = at ? `?at=${encodeURIComponent(at)}` : '';
  const res = await authenticatedFetch(`${baseUrl}/rentals/notary-schedule${query}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
    signal,
  });
  if (!res.ok) throw new RentalApiError(res.status);
  const body = (await res.json()) as Partial<NotaryScheduleResponse> | null;
  // Defensa: una respuesta sin `evaluation` (p. ej. un proxy que devuelve otro recurso) no debe romper el paso 3.
  if (!body || typeof body.evaluation?.isOpen !== 'boolean') throw new RentalApiError(502);
  return body as NotaryScheduleResponse;
}

/** ENTREGA-03 - excepcion notarial (solo Gerencia, BR-ALQ-004). */
export async function approveNotaryException(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  justification: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/approve-notary-exception', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, justification } as unknown as ApproveNotaryExceptionBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/** ENTREGA-03 - plantilla que se usara segun titular y conductor (BR-DOC-003). */
export async function getContractTemplate(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  variant: { holderType: ContractHolderType; withCompanyDriver: boolean },
): Promise<ContractTemplateSelectionResponse> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals/{id}/contract-template', {
    params: {
      path: { id },
      query: { companyId, branchId, holderType: variant.holderType, withCompanyDriver: variant.withCompanyDriver ? 'true' : 'false' },
    },
    headers: { Authorization: `Bearer ${idToken}` },
  } as never);
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as ContractTemplateSelectionResponse;
}

/** Cuenta bancaria activa de la empresa donde se cobra (catalogo para TRANSFERENCIA y DEPOSITO). */
export interface CompanyBankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  cci?: string | null;
}

/** ENTREGA-03 (Ola 2) - cuentas bancarias destino de la empresa (GET /rentals/catalogs/company-bank-accounts). */
export async function listCompanyBankAccounts(idToken: string, companyId: string): Promise<CompanyBankAccount[]> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals/catalogs/company-bank-accounts', {
    params: { query: { companyId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as CompanyBankAccount[];
}

/**
 * ENTREGA-03 - formaliza el contrato (accion irreversible).
 * `templateVersionId` es opcional: si se omite, el backend resuelve
 * automaticamente la plantilla ACTIVE vigente de la empresa (BR-DOC-002).
 */
export async function formalizeContract(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  documentRef: string,
  /** Omitir (null) con conductor de la empresa: no hay garantia (DEC-ALQ-COMPANY-DRIVER-004). */
  depositAmount: string | null,
  depositCurrency: 'PEN' | 'USD' | null,
  templateVersionId?: string,
  variant?: { holderType: ContractHolderType; withCompanyDriver: boolean },
  /** Decision 8 (BR-ALQ-011): comprobante del cobro de la garantia. Obligatorio si hay diferencia a cobrar. */
  payment?: GuaranteePaymentBody,
  /** C5 (BR-CON-005): Toma de huella dactilar física en contrato impreso. */
  fingerprintTaken?: boolean,
  /** Ola 2 (30-nov): cobro del alquiler, obligatorio (sin el, 422 RENT_PAYMENT_REQUIRED). Va en el mismo paso que la garantia. */
  rentPayment?: RentPaymentBody,
  /** H-P1b (10-dic-2026): tarifa diaria del conductor de la empresa, sumada al total del alquiler. */
  companyDriverDailyRate?: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/formalize-contract', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: {
      companyId,
      branchId,
      ...(templateVersionId ? { templateVersionId } : {}),
      documentRef,
      // Con conductor de la empresa NO se envia garantia (si no, 422 DEPOSIT_NOT_APPLICABLE_WITH_COMPANY_DRIVER).
      ...(variant?.withCompanyDriver || depositAmount == null ? {} : { depositAmount, depositCurrency: depositCurrency ?? 'PEN' }),
      ...(variant ? { holderType: variant.holderType, withCompanyDriver: variant.withCompanyDriver } : {}),
      ...(payment && !variant?.withCompanyDriver ? { payment } : {}),
      ...(fingerprintTaken !== undefined ? { fingerprintTaken } : {}),
      ...(rentPayment ? { rentPayment } : {}),
      ...(companyDriverDailyRate ? { companyDriverDailyRate } : {}),
    } as unknown as FormalizeContractBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/**
 * ENTREGA-03 - digita la tarifa diaria del conductor de la empresa en el alquiler (DEC-ALQ-DRIVERRATE-001, F-02).
 * Solo con contrato "con conductor de la empresa" (422 COMPANY_DRIVER_RATE_NOT_APPLICABLE), alquiler no cerrado
 * (409 COMPANY_DRIVER_RATE_CLOSED) y monto > 0 con maximo 2 decimales (400 COMPANY_DRIVER_RATE_INVALID).
 * La respuesta trae `companyDriverCharge` con source MANUAL.
 */
export async function setCompanyDriverDailyRate(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  dailyRate: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/set-company-driver-daily-rate', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, dailyRate } as SetCompanyDriverDailyRateBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/**
 * ENTREGA-01 - registra al conductor propio autorizado de una persona JURIDICA con su adenda
 * (DEC-ALQ-OWN-DRIVER-005, BR-ALQ-015). Persona natural -> 422 NATURAL_PERSON_OWN_DRIVER_NOT_ALLOWED.
 */
export async function registerAuthorizedDriver(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  driverCustomerId: string,
  addendumDocumentRef: string,
  holderType?: ContractHolderType,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/register-authorized-driver', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: {
      companyId,
      branchId,
      driverCustomerId,
      addendumDocumentRef,
      ...(holderType ? { holderType } : {}),
    } as unknown as RegisterAuthorizedDriverBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/**
 * ENTREGA-01 - registra al acompanante autorizado de una persona NATURAL como responsable del contrato
 * (DEC-ALQ-COMPANION-006, BR-ALQ-015). Persona juridica -> 422 COMPANION_NOT_APPLICABLE_FOR_LEGAL_HOLDER.
 * No habilita al acompanante a conducir:
 * exige registrar al conductor real (party DRIVER) y los checks de licencia vigente verificada (la licencia no se guarda).
 */
export async function registerCompanion(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  companionCustomerId: string,
  driverCustomerId: string,
  companionLicenseVerified: boolean,
  driverLicenseVerified: boolean,
  reason: string,
  addendumDocumentRef?: string,
  holderType?: ContractHolderType,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/register-companion', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: {
      companyId,
      branchId,
      companionCustomerId,
      driverCustomerId,
      companionLicenseVerified,
      driverLicenseVerified,
      reason,
      ...(addendumDocumentRef ? { addendumDocumentRef } : {}),
      ...(holderType ? { holderType } : {}),
    } as unknown as RegisterCompanionBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

/**
 * ENTREGA-04/05 - confirmacion de entrega (accion irreversible). BR-INS-003/004
 * ya no se valida con photosCount/videosCount (quedan deprecados en el
 * backend) sino contra la evidencia real registrada via
 * POST /rentals/:id/evidence - ver Stage4ChecklistScreen.
 */
export async function completeDelivery(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  notes?: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/complete-delivery', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, notes } as unknown as CompleteDeliveryBody,
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

// --- ALQ-09 / BR-INS-003/004 - evidencia y documentos de alquiler ---
// Exportados desde rentals-documents-client.ts para cumplir con File Size Pattern (<500 líneas).
export {
  type RentalEvidenceType,
  type RentalEvidenceZone,
  type RentalEvidenceContentType,
  type EvidenceUploadSessionResponse,
  type RentalEvidenceResponse,
  GcsEvidenceUploadError,
  requestEvidenceUploadSession,
  uploadEvidenceToGcs,
  recordEvidence,
  listRentalEvidence,
  deleteRentalEvidence,
  type RentalDocumentType,
  type RentalDocumentContentType,
  type RentalDocumentRecord,
  requestRentalDocumentUploadSession,
  uploadFileToGcs,
  recordRentalDocument,
  listRentalDocuments,
} from './rentals-documents-client';

// --- DEC-ALQ-CANCEL-001 - cancelar alquiler antes de la entrega ---
export {
  RENTAL_CANCEL_REASONS,
  RENTAL_CANCEL_REASON_LABELS,
  type RentalCancelReason,
  cancelRental,
} from './rentals-cancel-client';

// --- UC-ALQ-006 / BR-ALQ-012 - Ciclo de vida de ampliaciones de alquiler ---
// Exportados desde rentals-extensions-client.ts para cumplir con File Size Pattern (<500 líneas).
export {
  requestExtension,
  authorizeExtension,
  rejectExtension,
  reportExtensionBreach,
} from './rentals-extensions-client';

// --- C1 (BR-ALQ-014) - Servicio de aeropuerto en alquiler ---
export async function requestRentalAirportService(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  scheduledAt: string,
  location: string,
  additionalAmount: string,
  notes?: string,
): Promise<RentalResponse> {
  const { data, error, response } = await rentalsApiClient.POST('/rentals/{id}/commands/request-airport-service', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, scheduledAt, location, additionalAmount, notes },
  });
  if (error || !data) {
    const problem = (error as unknown as RentalCommandError['problem']) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}

export async function getRentalAirportService(
  idToken: string,
  id: string,
  _companyId: string,
  _branchId: string,
): Promise<RentalAirportServiceResponse | null> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals/{id}/airport-service', {
    params: { path: { id } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (response.status === 404) return null;
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as RentalAirportServiceResponse;
}
