import type { ChannelMode, ReservationStatus } from './reservation-status';

export interface ReservationHistoryEvent {
  id?: string;
  type?: string;
  action?: string;
  label?: string;
  detail?: string | null;
  description?: string | null;
  occurredAt?: string;
  createdAt?: string;
  actorEmail?: string | null;
  actorName?: string | null;
}

export interface ReservationSummary {
  id: string;
  status: ReservationStatus;
  channelMode: ChannelMode;
  canComeToOffice?: boolean | null;
  customerLocation?: 'AYACUCHO' | 'FUERA_DE_AYACUCHO' | null;
  version: number;
  customer: {
    id: string;
    name: string;
    nationality?: 'PERUANO' | 'EXTRANJERO' | null;
    documentType?: string | null;
  };
  customerNationality?: 'PERUANO' | 'EXTRANJERO' | null;
  vehicle: { id: string; plate: string; label: string };
  /** reservations.yaml 0.9.0 (DEC-ALQ-VEHDATA-001): un aviso por dato faltante del vehículo (capacidad, garantía, combustible). No bloquea. */
  vehicleWarnings?: { code: string; field?: string; message?: string }[];
  startAt: string;
  endAt: string;
  requiredPayment: { amount: string; currency: string };
  /** 16-dic-2026: pago registrado; `split` trae el segundo medio cuando el pago se dividió (amount = monto del segundo medio). */
  payment?: {
    method?: string | null;
    operationNumber?: string | null;
    split?: {
      amount: string;
      method: string;
      operationNumber?: string | null;
      voucherDocumentId?: string | null;
    } | null;
  } | null;
  requirements: {
    paymentValidatedAt: string | null;
    documentsCompletedAt: string | null;
    isRemote?: boolean;
    video360Uploaded?: boolean;
    video360UploadedAt?: string | null;
    signedAcceptanceUploaded?: boolean;
    /** 16-dic-2026: contrato de reserva firmado, políticas de reserva firmadas y captura de confirmación del video (remota). */
    reservationContractUploaded?: boolean;
    reservationPoliciesSigned?: boolean;
    videoSentConfirmationUploaded?: boolean;
    signedAcceptanceUploadedAt?: string | null;
    missingDocuments?: string[];
  };
  missingRequirements: string[];
  missingRequirementLabels?: string[];
  documents?: ReservationDocumentRecord[];
  events?: ReservationHistoryEvent[];
  history?: ReservationHistoryEvent[];
  confirmedAt: string | null;
  createdAt: string;
  /** T5: vencimiento del bloqueo suave del vehículo (solo borradores) y su canal (presencial/remoto). */
  holdExpiresAt?: string | null;
  /** 2026-12-04: instante en que venció el bloqueo del borrador (null si sigue vigente o no venció). */
  holdExpiredAt?: string | null;
  holdChannel?: string | null;
  /** Quién registró; null si no consta. Solo se muestra con AUDIT.VIEW_ACTORS. */
  createdBy?: string | null;
  createdByEmail?: string | null;
  createdByName?: string | null;
  registradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  registradoEn?: string | null;
  /** RES-08: ya llegó la fecha pactada (now >= startAt). Solo en GET /reservations/{id}. */
  startDatePassed?: boolean;
  /** RES-07: última resolución por venta del vehículo. Solo en GET /reservations/{id}; los comandos NO la traen. */
  saleResolution?: SaleResolution | null;
}

export interface SaleResolution {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  reason: string;
  offeredVehicle: { id: string; plate: string; label: string } | null;
  offerNote: string | null;
  flaggedAt: string;
  alternativeVehicleId: string | null;
  refundStatus: 'PENDING_TRANSFER' | 'TRANSFERRED' | null;
  transferVoucher?: string | null;
  transferredAt?: string | null;
  transferredBy?: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
}

export type ReservationDocumentType =
  | 'PAYMENT_VOUCHER'
  | 'ID_DOCUMENT'
  | 'LICENSE'
  | 'PROOF_OF_ADDRESS'
  | 'DNI'
  | 'DNI_FRONT'
  | 'DNI_BACK'
  | 'DRIVER_DNI_FRONT'
  | 'DRIVER_DNI_BACK'
  | 'LICENSE_FRONT'
  | 'LICENSE_BACK'
  | 'PASSPORT'
  | 'FOREIGNER_CARD'
  | 'DRIVER_LICENSE'
  | 'UTILITY_BILL'
  | 'LODGING_PROOF'
  | 'RUC_SHEET'
  | 'ADDENDUM'
  | 'VIDEO_360'
  | 'SIGNED_ACCEPTANCE'
  | 'RESERVATION_CONTRACT'
  | 'RESERVATION_POLICIES_SIGNED'
  | 'VIDEO_SENT_CONFIRMATION'
  | 'OTHER';
export type ReservationDocumentContentType =
  | 'image/jpeg'
  | 'image/webp'
  | 'image/png'
  | 'application/pdf'
  | 'video/mp4'
  | 'video/webm';

export interface ReservationDocumentRecord {
  id: string;
  reservationId: string;
  documentType: ReservationDocumentType;
  objectUrl: string;
  /** Enlace firmado temporal (15 min) para abrir el archivo; viene en GET /reservations/{id}/documents. */
  signedUrl?: string;
  createdAt: string;
}

export interface ReservationReminderResponse {
  id: string;
  reservationId: string;
  channel: 'WHATSAPP' | 'EMAIL';
  reminderType: 'HOURS_3_BEFORE';
  status: 'SENT' | 'FAILED';
  sentAt?: string | null;
  failureReason?: string | null;
  registeredBy: string;
  createdAt: string;
}

export interface AirportServiceResponse {
  id: string;
  reservationId?: string | null;
  rentalId?: string | null;
  scheduledAt: string;
  location: string;
  additionalAmount: string;
  currency: string;
  notes?: string | null;
  requestedBy: string;
  createdAt: string;
}
