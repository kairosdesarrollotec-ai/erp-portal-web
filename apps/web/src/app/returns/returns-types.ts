/**
 * Tipos del módulo de Devoluciones.
 * Contrato: packages/contracts/openapi/returns.yaml (erp-api-local).
 */
import type {
  CustodyHolder,
  DamageOrigin,
  DamageSeverity,
  ReturnAlcoholTestResult,
  ReturnFuelLevel,
  ReturnStatus,
} from './return-status';
export type {
  CustodyHolder,
  DamageOrigin,
  DamageSeverity,
  ReturnAlcoholTestResult,
  ReturnFuelLevel,
  ReturnStatus,
};

export type AlcoholEscalationDecision = 'CONTINUE_TO_INSPECTION' | 'KEEP_IN_CUSTODY';

export interface AlcoholEscalation {
  decision: AlcoholEscalationDecision;
  markCustomerRed: boolean;
  notes: string;
  decidedById: string;
  decidedAt: string;
}

/** DEC-DEV-LATE-CHARGE-002: cargo por retraso registrado MANUALMENTE (monto digitado, sin cálculo automático). */
export interface ManualLateCharge {
  amount: number;
  notes: string | null;
  registeredById: string;
  registeredAt: string;
}

export interface ResponsibilityDocumentInput {
  signerName: string;
  signerIsHolder: boolean;
  /** Obligatorio cuando quien firma no es el titular (EX-DEV-001). */
  signerRelationToHolder?: string;
  signatureData: string;
}

/** Lo que el expediente devuelve del documento (ResponsibilityDocumentResponse): nunca incluye signatureData. */
export interface ResponsibilityDocumentSummary {
  signerName: string;
  signerIsHolder: boolean;
  signerRelationToHolder?: string | null;
  signedAt?: string;
}

/** Semaforo del cliente tras evaluar un dano (assess-damage). */
export type CustomerRiskStatus = 'NORMAL' | 'AMBAR' | 'ROJO';

export interface ReturnDamageResponse {
  id: string;
  returnId: string;
  origin: DamageOrigin;
  severity: DamageSeverity;
  damagedZone?: string | null;
  estimatedAmount?: number | null;
  externalReportReference?: string | null;
  description?: string | null;
  customerRiskStatus?: CustomerRiskStatus | null;
  createdAt: string;
  returnVersion?: number;
  returnEtag?: string;
}

export interface ImmobilizationChargeResponse {
  id: string;
  returnId: string;
  damageId?: string | null;
  daysCharged: number;
  dailyRate: number;
  totalAmount: number;
  notes?: string | null;
  createdAt: string;
  returnVersion?: number;
  returnEtag?: string;
}

/** DEV-01 / BR-DEV-004 - recordatorio previo (3 h antes) de envio manual-asistido por WhatsApp. */
export type ReturnReminderStatus = 'PENDING' | 'SENT' | 'FAILED';
export type ReturnReminderResult = 'SENT' | 'FAILED';

export interface ReturnReminder {
  id: string;
  status: ReturnReminderStatus;
  dueAt: string;
  /** Mensaje redactado por el sistema (hora en America/Lima), listo para copiar y enviar. */
  text: string;
  generatedAt: string;
  sentAt: string | null;
  sentBy: string | null;
  sentByEmail?: string | null;
  sentByName?: string | null;
  note: string | null;
  attempts: number;
  /** Valor para If-Match de register-reminder (version del RECORDATORIO, no del expediente). */
  version: number;
  etag: string;
}

export interface ReturnReminderInboxItem {
  returnId: string;
  rentalId: string;
  returnStatus: ReturnStatus;
  scheduledAt: string;
  vehiclePlate: string | null;
  customerName: string | null;
  customerPhone: string | null;
  reminder: ReturnReminder;
}

export interface RegisterReminderInput {
  result: ReturnReminderResult;
  sentAt?: string;
  /** Obligatoria cuando result = FAILED. */
  note?: string;
}

/** DEV-07/DEV-08 - alertas operativas (solo alertan; reembolso y cobro siguen siendo manuales). */
export type ReturnAlertType = 'WARRANTY_RELEASE' | 'IMMOBILIZATION';

export interface WarrantyReleaseAlert {
  level: 'DUE_SOON' | 'OVERDUE';
  deadlineAt: string;
  /** Negativo si ya vencio. */
  hoursRemaining: number;
}

export interface ImmobilizationAlert {
  since: string;
  hoursElapsed: number;
  pendingDays: number;
  dailyRate: number | null;
  suggestedAmount: number | null;
}

export interface ReturnAlerts {
  warrantyRelease: WarrantyReleaseAlert | null;
  immobilization: ImmobilizationAlert | null;
}

export interface ReturnAlertItem {
  type: ReturnAlertType;
  returnId: string;
  rentalId: string;
  returnStatus: ReturnStatus;
  returnVersion: number;
  vehiclePlate: string | null;
  customerName: string | null;
  receivedAt: string;
  warrantyRelease: WarrantyReleaseAlert | null;
  immobilization: ImmobilizationAlert | null;
}

/** BR-DEV-003 - retraso informativo (tolerancia 30 min sobre scheduledAt). No genera cobro. */
export interface ReturnLateness {
  lateToleranceMinutes: number;
  lateMinutes: number;
  isLate: boolean;
  /** RECEIVED: medido contra receivedAt; NOW: contra el reloj (aun sin recepcion). */
  basis: 'RECEIVED' | 'NOW';
}

export type LatenessTier = 'NONE' | 'EXTRA_31_120' | 'EXTRA_121_300' | 'EXTRA_OVER_300';

/**
 * DEC-DEV-LATE-CHARGE-001 (Hoja de Politicas VR-GA-PA-VS.04): cargo SUGERIDO por retraso.
 * Solo informativo; el cobro es manual. Montos decimales como string, null si no aplican.
 */
export interface ReturnLatenessCharge {
  tier: LatenessTier;
  basis: 'RECEIVED' | 'NOW';
  informational: true;
  timeChargePercent: number;
  guaranteePenaltyPercent: number;
  dailyRate: string | null;
  guaranteeAmount: string | null;
  currency: string | null;
  suggestedTimeCharge: string | null;
  suggestedGuaranteePenalty: string | null;
  /** true = ampliacion autorizada y pagada cubre el tiempo; false = ninguna; null = lo confirma el operador. */
  noticeAndPrepaymentVerified: boolean | null;
  severeBreach: boolean;
  severeBreachThresholdHours: number;
}

export interface ReturnResponse {
  id: string;
  organizationId: string;
  operatingCompanyId: string;
  branchId: string;
  rentalId: string;
  vehicleId: string;
  customerId: string;
  vehiclePlate?: string | null;
  customerName?: string | null;
  status: ReturnStatus;
  custodyHolder: CustodyHolder;
  customerPresent: boolean;
  /** Deprecado: la lectura oficial es el RNC del checklist (returnInspection). */
  mileageAtReturn?: number | null;
  /** Deprecado: la lectura oficial es el RNC del checklist (returnInspection). */
  fuelLevelAtReturn?: ReturnFuelLevel | null;
  /** Máximo de líneas del medidor de combustible del vehículo (null = falta registrarlo en Flota). */
  fuelMaxLines?: number | null;
  /** RNC de la entrega (referencia para validar el kilometraje de la devolución). */
  deliveryOdometerKm?: number | null;
  deliveryFuelLines?: number | null;
  /** Lectura oficial de la devolución (RNC del checklist). */
  returnInspection?: { odometerKm?: number | null; fuelLevelLines?: number | null; fuelMaxLines?: number | null } | null;
  /** Recepción física del vehículo («Devolución real»). */
  actualReturnAt?: string | null;
  alcoholTestResult?: ReturnAlcoholTestResult | null;
  alcoholTestNotes?: string | null;
  /** Decision de Gerencia ante alcolimetro desfavorable (null si aun no hubo). */
  alcoholEscalation: AlcoholEscalation | null;
  /** Cargo por retraso manual (null/ausente = sin registrar). */
  manualLateCharge?: ManualLateCharge | null;
  /** Documento de responsabilidad firmado en la inspeccion (null antes de completarla; sin la firma). */
  responsibilityDocument: ResponsibilityDocumentSummary | null;
  /** H-D4 (10-dic-2026): true si el documento de responsabilidad es obligatorio (tercero o parámetro activo); false si devuelve el titular. */
  responsabilidadRequerida?: boolean;
  scheduledAt: string;
  receivedAt?: string | null;
  inspectedAt?: string | null;
  closedAt?: string | null;
  finalSettlementAmount?: number | null;
  notes?: string | null;
  createdAt: string;
  createdBy: string;
  /** Quién registró; null si no consta. Solo se muestra con AUDIT.VIEW_ACTORS. */
  createdByEmail?: string | null;
  createdByName?: string | null;
  updatedAt: string;
  updatedBy: string;
  version: number;
  etag: string;
  /** Recordatorio previo (null mientras no se haya generado). */
  reminder?: ReturnReminder | null;
  /** Alertas operativas calculadas con el reloj; solo en GET /returns/{id} y GET /returns (los comandos la omiten). */
  alerts?: ReturnAlerts;
  /** Retraso informativo; solo en GET /returns y GET /returns/{id}. null si no aplica. */
  lateness?: ReturnLateness | null;
  /** false = alquiler con conductor de la empresa: sin garantia (liberacion/devolucion N/A). Se asume true si falta. */
  depositRequired?: boolean;
  /** Cargo sugerido por retraso; solo en GET /returns y GET /returns/{id}. null si CANCELADA sin recepcion. */
  latenessCharge?: ReturnLatenessCharge | null;
  /** Fuente de verdad de danos y cargos de paralizacion del expediente. */
  damages: ReturnDamageResponse[];
  immobilizationCharges: ImmobilizationChargeResponse[];
  hasPendingOfflineChanges?: boolean;
  mechanicReportAccepted?: boolean | null;
  mechanicReportAcceptedAt?: string | null;
  mechanicReportAcceptedBy?: string | null;
  mechanicReportNotes?: string | null;
  mechanicReportObservation?: string | null;
  legalEscalated?: boolean;
  legalEscalatedAt?: string | null;
  legalEscalatedBy?: string | null;
  legalNotes?: string | null;
  legalEscalationReason?: string | null;
  legalCaseNumber?: string | null;
  vehicleFuelPenaltyPerLine?: number | null;
  holderNotification?: {
    sent: boolean;
    sentAt: string | null;
    sentBy: string | null;
    sentByEmail?: string | null;
    sentByName?: string | null;
    channel: string | null;
    observations: string | null;
    pending: boolean;
    /** H-D3 (10-dic-2026): true si el API exige la notificación antes de cerrar el expediente. */
    required?: boolean;
  } | null;
  /** H-D3 (10-dic-2026): true cuando devolvió un tercero y aún falta notificación formal al titular. */
  notificacionTitularPendiente?: boolean;
  /** H-D2 (10-dic-2026): 0 en devoluciones sin garantía (los cargos pasan a cargosAparte). */
  retenidoDeGarantia?: number | null;
  /** H-D2 y H-D5 (10-dic-2026): cargos a cobrar aparte (sin garantía o excedente de garantía). */
  cargosAparte?: Array<{
    id: string;
    concepto: string;
    descripcion: string;
    monto: number;
    moneda: string;
    estado: string;
  }>;
  /** H-D5 (10-dic-2026): saldo pendiente de cobro al cliente cuando los cargos superan la garantía (0 en caso contrario). */
  saldoPendienteCobro?: { monto: number; moneda: string } | null;
  /** Punto 3 (10-dic-2026): resolución de garantía calculada por el servidor. */
  resolucionGarantia?: 'LIBERAR' | 'RETENER_TODO' | 'SIN_GARANTIA';
  guaranteeAmount?: number | null;
  retainedAmount?: number | null;
  refundedAmount?: number | null;
  extraToCollect?: number | null;
  /** H-N21 (10-dic-2026): solo devuelto cuando el actor cuenta con AUDIT.VIEW_ACTORS. */
  registradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  registradoEn?: string | null;
  identityVerification?: ReturnIdentityVerification | null;
  fuelPenalty?: {
    amount: number;
    notes?: string | null;
    registeredById?: string | null;
    registeredAt?: string | null;
  } | null;
  /** O-69: desglose de la multa de combustible (solo en GET /returns/{id}). */
  fuelPenaltyBreakdown?: FuelPenaltyBreakdown;
}

export interface FuelPenaltyBreakdown {
  source: 'MANUAL' | 'RNC_LINES' | 'RECEPTION_LEVEL' | 'NONE';
  deliveryLines: number | null;
  returnLines: number | null;
  missingLines: number | null;
  pricePerLine: number | null;
  totalAmount: number | null;
}

export interface ReturnIdentityVerification {
  verified: boolean;
  documentType: string | null;
  documentNumber: string | null;
  matchesHolder: boolean | null;
  result: 'CONFORME' | 'NO_CONFORME' | null;
  observation?: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
}

export interface RecordHolderNotificationRequest {
  companyId: string;
  branchId: string;
  channel: string;
  contactedAt: string;
  notifiedBy: string;
  observations?: string;
}

export type ReturnEvidenceType = 'PHOTO' | 'VIDEO';
export type ReturnEvidenceContentType = 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4' | 'video/webm';

export interface ReturnEvidenceUploadSession {
  uploadUrl: string;
  objectUrl: string;
  expiresAt: string;
}

export interface ReturnEvidenceResponse {
  id: string;
  returnId: string;
  type: ReturnEvidenceType;
  zone: string;
  objectUrl: string;
  createdAt: string;
  /** Metadatos de captura con cámara (null si no hay). */
  capture?: { capturedAt: string | null; latitude: number | null; longitude: number | null; accuracyMeters: number | null; source: 'CAMERA' | 'GALLERY' | null } | null;
}

export interface ListReturnsOptions {
  status?: ReturnStatus;
  /** Responsable (usuario que registró); exige AUDIT.VIEW_ACTORS. */
  createdBy?: string;
  limit?: number;
  cursor?: { createdAt: string; id: string };
}

export interface ReceiveProvisionalInput {
  /** Deprecado: ya no se pide en la recepción (el RNC del checklist es la única lectura). */
  mileageAtReturn?: number;
  /** Deprecado: ya no se pide en la recepción (el RNC del checklist es la única lectura). */
  fuelLevelAtReturn?: ReturnFuelLevel;
  customerPresent: boolean;
  notes?: string;
  identityVerified: boolean;
  identityDocumentType: string;
  identityDocumentNumber: string;
  identityMatchesHolder: boolean;
  identityResult: 'CONFORME' | 'NO_CONFORME';
  observation?: string;
}

export interface CompleteInspectionInput {
  hasDamages: boolean;
  damagesDescription?: string;
  notes?: string;
  /** H-D4: obligatorio cuando devuelve un tercero (o parámetro activo); opcional si devuelve el titular. */
  responsibilityDocument?: ResponsibilityDocumentInput;
}

export interface ResolveAlcoholEscalationInput {
  decision: AlcoholEscalationDecision;
  markCustomerRed: boolean;
  notes: string;
}

export interface AssessDamageInput {
  origin: DamageOrigin;
  severity: DamageSeverity;
  damagedZone?: string;
  estimatedAmount?: number;
  externalReportReference?: string;
  description?: string;
  /** Pregunta "¿El cliente acepta el costo?" - afecta el semaforo del cliente (LEVE/MODERADO). */
  customerAcceptsCost?: boolean;
}

export interface CosmeticTariffItem {
  code: string;
  name: string;
  pricePen: number;
}

/** REQ-VR-13 - Revisión previa de garantía (BR-DEV-GAR-001..008). Contrato: returns.yaml DepositReviewResponse. */
export type ManualCheckKey = 'FUEL' | 'LATE_RETURN' | 'CLEANING' | 'TIRE' | 'OTHER';
export type ManualDeductionType = 'LIMPIEZA' | 'LLANTA' | 'OTROS';

export interface DepositAutomaticChecks {
  receptionComplete: boolean;
  receiptsValidated: boolean;
  evidenceComplete: boolean;
  noOpenIncidents: boolean;
  damagesResolved: boolean;
  allPassed: boolean;
  details?: {
    receptionNotes?: string | null;
    receiptsNotes?: string | null;
    evidenceNotes?: string | null;
    incidentsNotes?: string | null;
    damagesNotes?: string | null;
  };
}

export interface DepositManualCheck {
  checkKey: ManualCheckKey;
  label: string;
  status: 'PENDING' | 'APPLIES' | 'NOT_APPLIES';
  amount?: number | null;
  reason?: string | null;
}

export interface DepositManualDeduction {
  id: string;
  returnId: string;
  type: ManualDeductionType;
  amount: number;
  reason: string;
  registeredAt: string;
  registeredBy: string;
}

export interface DepositReview {
  returnId: string;
  rentalId: string;
  depositRequired: boolean;
  contractDepositAmount: number;
  depositedAmount: number;
  depositShortfall: number;
  automaticChecks: DepositAutomaticChecks;
  manualChecks: DepositManualCheck[];
  manualDeductions: DepositManualDeduction[];
  fuelPenaltyAmount?: number | null;
  manualLateChargeAmount?: number | null;
  totalDeductionsAmount?: number;
  suggestedRefundAmount?: number;
  remainingHours?: number | null;
  deadlineAt?: string | null;
  reviewed: boolean;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  reviewerName?: string | null;
  canRelease: boolean;
  version?: number;
}

export interface ManualCheckAnswerInput {
  checkKey: ManualCheckKey;
  applies: boolean;
  amount?: number | null;
  reason?: string | null;
}
