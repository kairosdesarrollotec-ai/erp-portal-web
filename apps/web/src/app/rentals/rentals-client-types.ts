import type { components } from '../../api/rentals.generated';
import type { RentalStatus, NotaryResult, AlcoholTestResult } from './rental-status';
import type { RentalChargeBreakdownPayload } from './rental-charge-breakdown';
import type { IdentityMode, ReniecResult } from './stage3-reniec';

export type CreateRentalBody = components['schemas']['CreateRentalRequest'];
export type CreateRentalFromReservationBody = components['schemas']['CreateRentalFromReservationRequest'];
export type ValidateDocumentsBody = components['schemas']['ValidateDocumentsRequest'];
export type RegisterAlcoholTestBody = components['schemas']['RegisterAlcoholTestRequest'];
export type EvaluateNotaryBody = components['schemas']['EvaluateNotaryRequest'];
export type ApproveNotaryExceptionBody = components['schemas']['ApproveNotaryExceptionRequest'];
export type FormalizeContractBody = components['schemas']['FormalizeContractRequest'];
export type CompleteDeliveryBody = components['schemas']['CompleteDeliveryRequest'];
export type RegisterAuthorizedDriverBody = components['schemas']['RegisterAuthorizedDriverRequest'];
export type RegisterCompanionBody = components['schemas']['RegisterCompanionRequest'];
export type SetCompanyDriverDailyRateBody = components['schemas']['SetCompanyDriverDailyRateRequest'];

export interface RentalPartyResponse {
  id: string;
  customerId: string;
  role: 'SIGNER' | 'DRIVER' | 'RESPONSIBLE';
  /** Adenda firmada del conductor autorizado (DRIVER de persona juridica, DEC-ALQ-OWN-DRIVER-005). */
  addendumDocumentRef?: string | null;
  createdAt: string;
}

export interface NotaryEvaluationResponse {
  id: string;
  policyVersion: number;
  result: NotaryResult;
  reason: string;
  evaluatedAt: string;
  approvedBy: string | null;
  approvedByEmail?: string | null;
  approvedByName?: string | null;
  justification: string | null;
  /** DEC-ALQ-THIRDPATH-001: casilla de verificacion biometrica favorable registrada por el personal. */
  biometricVerified?: boolean;
  biometricVerifiedBy?: string | null;
  biometricVerifiedByEmail?: string | null;
  biometricVerifiedByName?: string | null;
  /** rentals.yaml 1.18.0: modalidad de identidad del paso 3 y registro de la verificación RENIEC sin notaría. */
  identityMode?: IdentityMode | null;
  reniecVerified?: boolean | null;
  reniecVerifiedBy?: string | null;
  reniecVerifiedByEmail?: string | null;
  reniecVerifiedByName?: string | null;
  reniecVerifiedAt?: string | null;
  reniecExceptionReason?: string | null;
  reniecExceptionApprovedBy?: string | null;
  reniecExceptionApprovedByEmail?: string | null;
  reniecExceptionApprovedByName?: string | null;
  reniecVerifierName?: string | null;
  reniecResult?: ReniecResult | null;
  backgroundCheckReviewed?: boolean | null;
  /** Alquileres previos CERRADOS del cliente usados en la decision (cliente antiguo = mas de 2). */
  previousRentalsCount?: number | null;
  /** Bloque F (15-dic-2026): fecha/hora evaluada contra el horario de la notaría (America/Lima), motivo y próxima ventana. */
  requestedAttendanceAt?: string | null;
  scheduleReasonCode?: string | null;
  notaryScheduleSnapshot?: string | null;
  nextAvailableSlotAt?: string | null;
  /** true = falta aprobacion de Gerencia (THIRD_PATH_ELIGIBLE / MANUAL_REVIEW / DOUBLE_DEPOSIT v3+ sin approvedBy). */
  pendingApproval?: boolean;
  /** Solo en la respuesta de evaluate-notary. */
  vehicleThirdPathEligible?: boolean;
  depositMultiplier?: 1 | 2;
  requiredGuarantee?: RentalRequiredGuarantee | null;
}

/** BR-CON-004: documento requerido segun la nacionalidad del cliente (fuente de verdad: `requiredDocuments` del alquiler). */
export interface RentalRequiredDocument {
  code: string;
  label: string;
  /** DOCUMENT = el personal lo valida (archivo); DATA = dato del cliente (p. ej. fecha de ingreso al pais). */
  kind: 'DOCUMENT' | 'DATA';
  /** H-X1 (10-dic-2026): clasificación explícita (`archivo` | `dato`). */
  tipo?: 'archivo' | 'dato';
  /** H-X1 (10-dic-2026): false para documentos opcionales (p. ej. Carné de extranjería). */
  requerido?: boolean;
  /** Campo de validate-documents con el que se confirma (null para DATA). */
  field: string | null;
}

/** Garantia exigida: tarifa de Flota x multiplicador notarial (x2 con DOUBLE_DEPOSIT). */
export interface RentalRequiredGuarantee {
  baseAmount: string;
  multiplier: 1 | 2;
  amount: string;
}

export interface RentalCancellation {
  reason: string;
  note: string | null;
  cancelledAt: string;
  cancelledBy: string;
  cancelledByEmail?: string | null;
  cancelledByName?: string | null;
}

/** Comprobante del cobro de la garantia (decision 8, BR-ALQ-011). */
export interface RentalGuaranteePayment {
  amount: string;
  method: string;
  operationNumber: string | null;
  payerName: string;
  payerDocumentNumber: string | null;
  payerIsExternalAgent: boolean;
  externalAgentVerifiedBy: string | null;
  voucherDocumentId: string | null;
  registeredBy: string | null;
  registeredByEmail?: string | null;
  registeredByName?: string | null;
}

export interface RentalContractResponse {
  id: string;
  templateVersionId: string;
  documentRef: string;
  status: string;
  signedAt: string | null;
  contractVariant?: string | null;
  fingerprintTaken?: boolean;
  contractNumber?: string | null;
  contractStatus?: 'DRAFT' | 'ISSUED' | 'VOIDED' | null;
  contractPrintCount?: number | null;
  contractLastPrintedAt?: string | null;
  contractVoidedAt?: string | null;
  contractVoidReason?: string | null;
  createdAt: string;
}

export type ContractHolderType = 'NATURAL' | 'LEGAL';

export interface ContractTemplateSelectionResponse {
  variant: { holderType: ContractHolderType; withCompanyDriver: boolean } | null;
  requestedType: string;
  fallbackUsed: boolean;
  template: { id: string; type: string; name: string; versionNumber?: number } | null;
  [k: string]: unknown;
}

export interface ReservationCreditResponse {
  reservationId: string | null;
  /** Contrato OpenAPI (rentals.yaml): `applicable`. Se acepta `applied` por compatibilidad. */
  applicable?: boolean;
  applied?: boolean;
  reason: 'APPLIED' | 'NO_RESERVATION' | 'RESERVATION_NOT_ACTIVE' | 'PAYMENT_NOT_VALIDATED' | string;
  /** Contrato OpenAPI (rentals.yaml): `amount`. Se acepta `creditAmount` por compatibilidad. */
  amount?: string;
  creditAmount?: string;
  currency: string | null;
  [k: string]: unknown;
}

export interface ExtensionRequirementsResponse {
  noticeGiven: boolean | null;
  authorized: boolean;
  paid: boolean;
  addendumSigned: boolean;
}

export interface RentalExtensionResponse {
  id: string;
  status: string;
  requestedEndAt?: string | null;
  requestedAt?: string | null;
  reason?: string | null;
  requirements: ExtensionRequirementsResponse;
  [k: string]: unknown;
}

export interface RentalDepositResponse {
  id: string;
  originalAmount: string;
  currency: string;
  reservationCreditAmount?: string;
  amountCollected?: string;
  /** Comprobante del cobro (null si no hubo cobro o el deposito es previo). */
  payment?: RentalGuaranteePayment | null;
  status: string;
  createdAt: string;
}

/**
 * Servicio de conductor de la empresa: tarifa diaria x dias (DEC-ALQ-DRIVERRATE-001, F-02). `source` indica el origen de la
 * tarifa: MANUAL (digitada en el alquiler) > ENV (parametro del sistema) > NOT_DEFINED (sin tarifa: cobro pendiente de digitar).
 */
export interface CompanyDriverChargeResponse {
  configured: boolean;
  source: 'MANUAL' | 'ENV' | 'NOT_DEFINED';
  dailyRate: string;
  currency: string;
  days: number;
  total: string;
}

/** DEC-ALQ-VEHDATA-001 (rentals.yaml 1.12.0): aviso por cada dato del vehículo que falta en Flota; no bloquea. */
export type VehicleDataWarning = components['schemas']['VehicleDataWarning'];

export interface RentalResponse {
  id: string;
  organizationId: string;
  operatingCompanyId: string;
  branchId: string;
  inquiryId: string | null;
  reservationId: string | null;
  customerId: string;
  customerName: string;
  customerDocNumber: string;
  customerDocumentType?: string | null;
  vehicleId: string;
  vehiclePlate: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleDepositMinimum: number | null;
  /** DEC-ALQ-THIRDPATH-001: vehiculo marcado por Gerencia como elegible para la tercera via notarial. */
  vehicleThirdPathEligible?: boolean;
  /** BR-CON-004: nacionalidad efectiva del cliente. */
  customerNationality?: 'PERUANO' | 'EXTRANJERO';
  /** BR-CON-004: documentos requeridos para validar el alquiler segun la nacionalidad. */
  requiredDocuments?: RentalRequiredDocument[];
  /** Garantia exigida segun Flota y la evaluacion notarial (null si Flota no define garantia). */
  requiredGuarantee?: RentalRequiredGuarantee | null;
  /** DEC-ALQ-CANCEL-001: datos de la cancelacion manual (null si no aplica). */
  cancellation?: RentalCancellation | null;
  /** rentals.yaml 1.11.0: null = vehiculo sin capacidad registrada (sin tope). Opcional por compatibilidad con respuestas cacheadas. */
  vehiclePassengerCapacity?: number | null;
  /** rentals.yaml 1.12.0: precio del combustible del vehículo (PEN); null = no registrado en Flota. */
  vehicleFuelPrice?: number | null;
  /** Máximo de líneas del medidor de combustible del vehículo (1..64; null si falta completarlo en Flota). */
  fuelMaxLines?: number | null;
  /** rentals.yaml 1.12.0: un aviso por cada dato faltante del vehículo (capacidad, garantía, combustible). Opcional por compatibilidad con respuestas cacheadas. */
  vehicleWarnings?: VehicleDataWarning[];
  /** rentals.yaml 1.11.0: acompanantes registrados (parties RESPONSIBLE). */
  companionsCount?: number;
  planCode: string;
  status: RentalStatus;
  startAt: string | null;
  expectedEndAt: string | null;
  alcoholTestResult: AlcoholTestResult | null;
  createdAt: string;
  createdBy: string;
  /** Quién registró; null si no consta. Solo se muestra con AUDIT.VIEW_ACTORS. */
  createdByEmail?: string | null;
  createdByName?: string | null;
  registradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  registradoEn?: string | null;
  updatedAt: string;
  updatedBy: string;
  updatedByEmail?: string | null;
  updatedByName?: string | null;
  version: number;
  etag: string;
  parties?: RentalPartyResponse[];
  notaryEvaluation?: NotaryEvaluationResponse | null;
  contract?: RentalContractResponse | null;
  /** Null si aun no se formalizo o si el alquiler es con conductor de la empresa (DEC-ALQ-COMPANY-DRIVER-004). */
  deposit?: RentalDepositResponse | null;
  /** false = con conductor de la empresa: no se exige ni cobra garantia. Se asume true si falta. */
  depositRequired?: boolean;
  reservationCredit?: ReservationCreditResponse | null;
  /** Solo con conductor de la empresa (GET detalle y tras set-company-driver-daily-rate); null/ausente en otro caso. */
  companyDriverCharge?: CompanyDriverChargeResponse | null;
  /** C1 / H-P1b (10-dic-2026): desglose unificado del cobro (ALQUILER + SERVICIO_CONDUCTOR − RESERVA_APLICADA). */
  chargeBreakdown?: RentalChargeBreakdownPayload | null;
  chargeBreakdownSummary?: string | null;
  extensions?: RentalExtensionResponse[];
  hasExtensionBreach?: boolean;
}

export interface ValidateDocumentsPayload {
  identityDocumentValid?: boolean;
  passportValid?: boolean;
  foreignerCardValid?: boolean;
  driverLicenseValid?: boolean;
  addressOrStayProofValid?: boolean;
  rucSheetValid?: boolean;
  driverIdentityValid?: boolean;
  addendumValid?: boolean;
  notes?: string;
}

export interface RentalAirportServiceResponse {
  id: string;
  rentalId: string;
  status: string;
  scheduledAt: string;
  location: string;
  additionalAmount: string;
  currency: string;
  notes?: string | null;
  requestedBy?: string;
  createdAt?: string;
}

/** Bloque F2/F4 (15-dic-2026): horario vigente de la notaría y disponibilidad para una fecha/hora (GET /rentals/notary-schedule). */
export interface NotaryScheduleWindow {
  /** 0 = domingo ... 6 = sábado */
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface NotaryScheduleEvaluation {
  evaluatedAt: string;
  isOpen: boolean;
  reasonCode: 'OPEN' | 'HORARIO_NOTARIA_NO_COINCIDE';
  closedReason: string | null;
  holidayDescription: string | null;
  nextAvailableSlot: string | null;
  nextAvailableSlotLabel: string | null;
}

export interface NotaryScheduleResponse {
  notaryName: string;
  timezone: string;
  summary: string;
  windows: NotaryScheduleWindow[];
  evaluation: NotaryScheduleEvaluation;
}
