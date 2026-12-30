import type {
  ReservationDocumentRecord,
  ReservationDocumentType,
  ReservationHistoryEvent,
  ReservationSummary,
} from './reservations-client-types';

export type CustomerNationality = 'PERUANO' | 'EXTRANJERO';

export interface ReservationRequirementItem {
  key: string;
  label: string;
  detail?: string;
  present: boolean;
  optional?: boolean;
  kind: 'PAYMENT' | 'DOCUMENT' | 'VIDEO_360' | 'SIGNED_ACCEPTANCE';
  /** Tipo de documento principal a enviar al subir este requisito. */
  uploadDocType?: ReservationDocumentType;
  /** Alternativa cuando un requisito acepta más de un documento (p. ej. extranjero: pasaporte o CE). */
  alternativeUploadDocType?: { type: ReservationDocumentType; label: string };
}

export interface ReservationHistoryDisplayItem {
  id: string;
  label: string;
  detail?: string;
  at: string;
  actorEmail?: string | null;
  actorName?: string | null;
}

const REQUIREMENT_CODE_LABELS: Record<string, string> = {
  PAYMENT_VALIDATION: 'Pago de reserva con comprobante',
  PAYMENT: 'Pago de reserva con comprobante',
  PAYMENT_VOUCHER: 'Comprobante de pago de reserva',
  DOCUMENTS_COMPLETE: 'Documentos del cliente',
  DOCUMENTS: 'Documentos del cliente',
  CUSTOMER_DOCUMENT: 'Documentos del cliente',
  DNI: 'DNI',
  DNI_FRONT: 'DNI (anverso)',
  DNI_BACK: 'DNI (reverso)',
  DRIVER_DNI_FRONT: 'DNI del conductor (anverso)',
  DRIVER_DNI_BACK: 'DNI del conductor (reverso)',
  ID_DOCUMENT: 'Documento de identidad (DNI)',
  PASSPORT: 'Pasaporte',
  FOREIGNER_CARD: 'Carné de extranjería',
  CE: 'Carné de extranjería',
  PASSPORT_OR_FOREIGNER_CARD: 'Pasaporte o carné de extranjería',
  DRIVER_LICENSE: 'Licencia de conducir',
  LICENSE: 'Licencia de conducir',
  LICENSE_FRONT: 'Licencia de conducir (anverso)',
  LICENSE_BACK: 'Licencia de conducir (reverso)',
  UTILITY_BILL: 'Recibo de servicio (agua, luz o gas)',
  PROOF_OF_ADDRESS: 'Recibo de servicio o constancia de domicilio',
  SERVICE_RECEIPT: 'Recibo de servicio (agua, luz o gas)',
  LODGING_PROOF: 'Constancia de hospedaje',
  STAY_PROOF: 'Constancia de hospedaje',
  RUC_SHEET: 'Ficha RUC o vigencia de poder',
  ADDENDUM: 'Adenda de persona jurídica',
  VIDEO_360: 'Video 360° del vehículo',
  SIGNED_ACCEPTANCE: 'Documento de aceptación firmado',
  RESERVATION_CONTRACT: 'Contrato de reserva firmado',
  RESERVATION_POLICIES_SIGNED: 'Políticas de reserva leídas y firmadas',
  VIDEO_SENT_CONFIRMATION: 'Captura de confirmación de que el cliente vio el video del vehículo',
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  PAYMENT_VOUCHER: 'Comprobante de pago',
  DNI: 'DNI',
  DNI_FRONT: 'DNI (anverso)',
  DNI_BACK: 'DNI (reverso)',
  DRIVER_DNI_FRONT: 'DNI del conductor (anverso)',
  DRIVER_DNI_BACK: 'DNI del conductor (reverso)',
  ID_DOCUMENT: 'Documento de identidad',
  LICENSE: 'Licencia de conducir',
  LICENSE_FRONT: 'Licencia de conducir (anverso)',
  LICENSE_BACK: 'Licencia de conducir (reverso)',
  PROOF_OF_ADDRESS: 'Recibo de servicio o constancia de domicilio',
  PASSPORT: 'Pasaporte',
  FOREIGNER_CARD: 'Carné de extranjería',
  DRIVER_LICENSE: 'Licencia de conducir',
  UTILITY_BILL: 'Recibo de servicio (agua, luz o gas)',
  LODGING_PROOF: 'Constancia de hospedaje',
  RUC_SHEET: 'Ficha RUC o vigencia de poder',
  ADDENDUM: 'Adenda de persona jurídica',
  VIDEO_360: 'Video 360° del vehículo',
  SIGNED_ACCEPTANCE: 'Documento de aceptación firmado',
  RESERVATION_CONTRACT: 'Contrato de reserva firmado',
  RESERVATION_POLICIES_SIGNED: 'Políticas de reserva firmadas',
  VIDEO_SENT_CONFIRMATION: 'Confirmación de video visto',
  OTHER: 'Documento del cliente',
};

const HISTORY_EVENT_LABELS: Record<string, string> = {
  RESERVATION_CREATED: 'Reserva creada',
  DOCUMENT_UPLOADED: 'Documento subido',
  RESERVATION_DOCUMENT_UPLOADED: 'Documento subido',
  DOCUMENTS_REGISTERED: 'Documentos registrados',
  DOCUMENTS_COMPLETED: 'Documentos completos',
  PAYMENT_REGISTERED: 'Pago de reserva registrado',
  RESERVATION_PAYMENT_REGISTERED: 'Pago de reserva registrado',
  PAYMENT_VALIDATED: 'Pago de reserva validado',
  RESERVATION_CONFIRMED: 'Reserva confirmada',
  CONFIRMED: 'Reserva confirmada',
  RESERVATION_CANCELLED: 'Reserva cancelada',
  HOLD_EXTENDED: 'Bloqueo temporal ampliado',
  RESERVATION_HOLD_EXPIRED: 'Bloqueo temporal vencido',
};

export function requirementCodeLabel(code: string): string {
  const normalized = code.trim().toUpperCase();
  return REQUIREMENT_CODE_LABELS[normalized] ?? code;
}

export function formatMissingRequirementsList(codes: readonly string[]): string {
  const unique = Array.from(new Set(codes.map(requirementCodeLabel)));
  return unique.join(', ');
}

export function resolveCustomerNationality(
  reservation: ReservationSummary,
  customer?: { nationality?: string | null; documentType?: string | null } | null,
): CustomerNationality {
  const raw = (reservation.customerNationality ?? reservation.customer?.nationality ?? customer?.nationality ?? '')
    .toString()
    .trim()
    .toUpperCase();
  if (raw === 'EXTRANJERO' || raw === 'EXTRANJERA') return 'EXTRANJERO';
  if (raw === 'PERUANO' || raw === 'PERUANA') return 'PERUANO';
  const docType = (reservation.customer?.documentType ?? customer?.documentType ?? '').toString().trim().toUpperCase();
  if (docType === 'PASAPORTE' || docType === 'PASSPORT' || docType === 'CE' || docType === 'CARNET_EXTRANJERIA') {
    return 'EXTRANJERO';
  }
  return 'PERUANO';
}

function hasAnyDocType(documents: readonly ReservationDocumentRecord[], accepted: readonly string[]): boolean {
  const acceptedSet = new Set(accepted.map((t) => t.toUpperCase()));
  return documents.some((doc) => acceptedSet.has(String(doc.documentType).toUpperCase()));
}

function hasAnyMissingCode(missingSet: ReadonlySet<string>, codes: readonly string[]): boolean {
  return codes.some((code) => missingSet.has(code.toUpperCase()));
}

/**
 * A1 + W6 (BDD-RES-001, BR-RES-009): arma el checklist unificado de requisitos con estado presente/falta según tipo de cliente y modalidad.
 * - Peruano: pago con voucher + 5 archivos (DNI anverso/reverso, Licencia anverso/reverso, Recibo de servicio).
 * - Extranjero: pago con voucher + Pasaporte + Licencia anverso/reverso + Constancia de hospedaje (+ CE opcional).
 * - Persona jurídica (RUC): pago con voucher + Ficha RUC + DNI conductor anverso/reverso + Licencia anverso/reverso + Adenda.
 * - Todas: contrato de reserva firmado y políticas de reserva firmadas.
 * - Remota: además la captura de confirmación de que el cliente vio el video del vehículo y el documento de aceptación firmado.
 * Mantiene compatibilidad hacia atrás con registros legados (`ID_DOCUMENT`, `LICENSE`/`DRIVER_LICENSE`, `PROOF_OF_ADDRESS`).
 */
export function buildReservationChecklist(args: {
  reservation: ReservationSummary;
  nationality: CustomerNationality;
  /** N15: persona jurídica (RUC): Ficha RUC, DNI y licencia del conductor (anverso/reverso) y adenda. */
  isLegalEntity?: boolean;
  documents: readonly ReservationDocumentRecord[];
  localUploadedKeys?: ReadonlySet<string>;
  isRemote: boolean;
}): { items: ReservationRequirementItem[]; customerDocumentsComplete: boolean; allRequirementsMet: boolean } {
  const { reservation, nationality, documents, localUploadedKeys = new Set<string>(), isRemote, isLegalEntity = false } = args;
  const missingDocSet = new Set(
    (reservation.requirements?.missingDocuments ?? []).map((code) => String(code).toUpperCase()),
  );
  const granularMissingSet = new Set(
    [...(reservation.missingRequirements ?? []), ...(reservation.requirements?.missingDocuments ?? [])]
      .map((code) => String(code).toUpperCase())
      .filter((code) => !['PAYMENT_VALIDATION', 'DOCUMENTS_COMPLETE'].includes(code)),
  );

  const paymentDone =
    Boolean(reservation.requirements.paymentValidatedAt) &&
    !hasAnyMissingCode(missingDocSet, ['PAYMENT_VALIDATION', 'PAYMENT', 'PAYMENT_VOUCHER']);

  // Documentos del cliente realmente subidos (excluyendo voucher de pago, video 360 y aceptación firmada).
  const customerDocs = documents.filter(
    (d) => ![
      'PAYMENT_VOUCHER',
      'VIDEO_360',
      'SIGNED_ACCEPTANCE',
      'RESERVATION_CONTRACT',
      'RESERVATION_POLICIES_SIGNED',
      'VIDEO_SENT_CONFIRMATION',
    ].includes(String(d.documentType).toUpperCase()),
  );
  // Si el servidor ya marcó documentsCompletedAt y no hay faltantes granulares ni lista parcial de documentos,
  // respetamos ese estado heredado (p. ej. reservas previas sin filas por tipo). Si existen documentos
  // subidos pero incompletos (p. ej. 1 solo documento), NUNCA se da por completo.
  const backendDocsCompletedWithoutPartialList =
    Boolean(reservation.requirements.documentsCompletedAt) &&
    customerDocs.length === 0 &&
    !hasAnyMissingCode(missingDocSet, ['CUSTOMER_DOCUMENT']) &&
    granularMissingSet.size === 0;

  const docSlotPresent = (key: string, acceptedTypes: readonly string[], missingCodes: readonly string[]): boolean => {
    if (hasAnyMissingCode(granularMissingSet, missingCodes)) return false;
    if (localUploadedKeys.has(key) || hasAnyDocType(customerDocs, acceptedTypes)) return true;
    return backendDocsCompletedWithoutPartialList;
  };

  const optionalDocSlotPresent = (key: string, acceptedTypes: readonly string[]): boolean =>
    localUploadedKeys.has(key) || hasAnyDocType(customerDocs, acceptedTypes);

  const items: ReservationRequirementItem[] = [
    {
      key: 'PAYMENT_VALIDATION',
      label: 'Pago del monto de reserva vigente',
      detail: `S/ ${reservation.requiredPayment.amount} (requiere comprobante)`,
      present: paymentDone,
      kind: 'PAYMENT',
    },
    {
      key: 'RESERVATION_CONTRACT',
      label: 'Contrato de reserva firmado',
      detail: 'Se imprime, el cliente lo firma y lo devuelve. No permite cambiar fecha, hora ni vehículo.',
      present:
        (Boolean(reservation.requirements.reservationContractUploaded) || hasAnyDocType(documents, ['RESERVATION_CONTRACT'])) &&
        !hasAnyMissingCode(granularMissingSet, ['RESERVATION_CONTRACT']),
      kind: 'DOCUMENT',
      uploadDocType: 'RESERVATION_CONTRACT',
    },
    {
      key: 'RESERVATION_POLICIES_SIGNED',
      label: 'Políticas de reserva leídas y firmadas',
      detail: 'El cliente lee las políticas de reserva y las firma; se sube el documento firmado.',
      present:
        (Boolean(reservation.requirements.reservationPoliciesSigned) || hasAnyDocType(documents, ['RESERVATION_POLICIES_SIGNED'])) &&
        !hasAnyMissingCode(granularMissingSet, ['RESERVATION_POLICIES_SIGNED']),
      kind: 'DOCUMENT',
      uploadDocType: 'RESERVATION_POLICIES_SIGNED',
    },
  ];

  const customerDocItems: ReservationRequirementItem[] = isLegalEntity
    ? [
        {
          key: 'RUC_SHEET',
          label: 'Ficha RUC o vigencia de poder',
          detail: 'Persona jurídica: documento que acredita a la empresa y a su representante',
          present: docSlotPresent('RUC_SHEET', ['RUC_SHEET'], ['RUC_SHEET']),
          kind: 'DOCUMENT',
          uploadDocType: 'RUC_SHEET',
        },
        {
          key: 'DRIVER_DNI_FRONT',
          label: 'DNI del conductor (anverso)',
          detail: 'Cara frontal del DNI de quien conducirá',
          present: docSlotPresent(
            'DRIVER_DNI_FRONT',
            ['DRIVER_DNI_FRONT', 'DNI_FRONT', 'DNI', 'ID_DOCUMENT'],
            ['DRIVER_DNI_FRONT', 'DNI_FRONT', 'DNI', 'ID_DOCUMENT'],
          ),
          kind: 'DOCUMENT',
          uploadDocType: 'DRIVER_DNI_FRONT',
        },
        {
          key: 'DRIVER_DNI_BACK',
          label: 'DNI del conductor (reverso)',
          detail: 'Cara posterior del DNI de quien conducirá',
          present: docSlotPresent(
            'DRIVER_DNI_BACK',
            ['DRIVER_DNI_BACK', 'DNI_BACK', 'DNI', 'ID_DOCUMENT'],
            ['DRIVER_DNI_BACK', 'DNI_BACK', 'DNI', 'ID_DOCUMENT'],
          ),
          kind: 'DOCUMENT',
          uploadDocType: 'DRIVER_DNI_BACK',
        },
        {
          key: 'LICENSE_FRONT',
          label: 'Licencia del conductor (anverso)',
          detail: 'Cara frontal de la licencia vigente de quien conducirá',
          present: docSlotPresent(
            'LICENSE_FRONT',
            ['LICENSE_FRONT', 'DRIVER_LICENSE', 'LICENSE'],
            ['LICENSE_FRONT', 'DRIVER_LICENSE', 'LICENSE'],
          ),
          kind: 'DOCUMENT',
          uploadDocType: 'LICENSE_FRONT',
        },
        {
          key: 'LICENSE_BACK',
          label: 'Licencia del conductor (reverso)',
          detail: 'Cara posterior de la licencia vigente de quien conducirá',
          present: docSlotPresent(
            'LICENSE_BACK',
            ['LICENSE_BACK', 'DRIVER_LICENSE', 'LICENSE'],
            ['LICENSE_BACK', 'DRIVER_LICENSE', 'LICENSE'],
          ),
          kind: 'DOCUMENT',
          uploadDocType: 'LICENSE_BACK',
        },
        {
          key: 'ADDENDUM',
          label: 'Adenda de persona jurídica',
          detail: 'Adenda firmada por la empresa',
          present: docSlotPresent('ADDENDUM', ['ADDENDUM'], ['ADDENDUM']),
          kind: 'DOCUMENT',
          uploadDocType: 'ADDENDUM',
        },
      ]
    : nationality === 'EXTRANJERO'
      ? [
          {
            key: 'PASSPORT',
            label: 'Pasaporte',
            detail: 'Pasaporte vigente del titular extranjero',
            present: docSlotPresent(
              'PASSPORT',
              ['PASSPORT', 'ID_DOCUMENT'],
              ['PASSPORT', 'PASSPORT_OR_FOREIGNER_CARD', 'ID_DOCUMENT'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'PASSPORT',
          },
          {
            key: 'LICENSE_FRONT',
            label: 'Licencia de conducir (anverso)',
            detail: 'Cara frontal de la licencia vigente del titular',
            present: docSlotPresent(
              'LICENSE_FRONT',
              ['LICENSE_FRONT', 'DRIVER_LICENSE', 'LICENSE'],
              ['LICENSE_FRONT', 'DRIVER_LICENSE', 'LICENSE'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'LICENSE_FRONT',
          },
          {
            key: 'LICENSE_BACK',
            label: 'Licencia de conducir (reverso)',
            detail: 'Cara posterior de la licencia vigente del titular',
            present: docSlotPresent(
              'LICENSE_BACK',
              ['LICENSE_BACK', 'DRIVER_LICENSE', 'LICENSE'],
              ['LICENSE_BACK', 'DRIVER_LICENSE', 'LICENSE'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'LICENSE_BACK',
          },
          {
            key: 'LODGING_PROOF',
            label: 'Constancia de hospedaje',
            detail: 'Reserva de hotel o comprobante de alojamiento',
            present: docSlotPresent(
              'LODGING_PROOF',
              ['LODGING_PROOF', 'STAY_PROOF', 'PROOF_OF_ADDRESS'],
              ['LODGING_PROOF', 'STAY_PROOF', 'PROOF_OF_ADDRESS'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'LODGING_PROOF',
          },
          {
            key: 'FOREIGNER_CARD',
            label: 'Carné de extranjería (CE)',
            detail: 'Opcional para clientes extranjeros',
            present: optionalDocSlotPresent('FOREIGNER_CARD', ['FOREIGNER_CARD', 'CE']),
            optional: true,
            kind: 'DOCUMENT',
            uploadDocType: 'FOREIGNER_CARD',
          },
        ]
      : [
          {
            key: 'DNI_FRONT',
            label: 'DNI (anverso)',
            detail: 'Cara frontal del DNI azul o electrónico del titular',
            present: docSlotPresent(
              'DNI_FRONT',
              ['DNI_FRONT', 'DNI', 'ID_DOCUMENT'],
              ['DNI_FRONT', 'DNI', 'ID_DOCUMENT'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'DNI_FRONT',
          },
          {
            key: 'DNI_BACK',
            label: 'DNI (reverso)',
            detail: 'Cara posterior del DNI azul o electrónico del titular',
            present: docSlotPresent(
              'DNI_BACK',
              ['DNI_BACK', 'DNI', 'ID_DOCUMENT'],
              ['DNI_BACK', 'DNI', 'ID_DOCUMENT'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'DNI_BACK',
          },
          {
            key: 'LICENSE_FRONT',
            label: 'Licencia de conducir (anverso)',
            detail: 'Cara frontal de la licencia vigente del titular',
            present: docSlotPresent(
              'LICENSE_FRONT',
              ['LICENSE_FRONT', 'DRIVER_LICENSE', 'LICENSE'],
              ['LICENSE_FRONT', 'DRIVER_LICENSE', 'LICENSE'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'LICENSE_FRONT',
          },
          {
            key: 'LICENSE_BACK',
            label: 'Licencia de conducir (reverso)',
            detail: 'Cara posterior de la licencia vigente del titular',
            present: docSlotPresent(
              'LICENSE_BACK',
              ['LICENSE_BACK', 'DRIVER_LICENSE', 'LICENSE'],
              ['LICENSE_BACK', 'DRIVER_LICENSE', 'LICENSE'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'LICENSE_BACK',
          },
          {
            key: 'UTILITY_BILL',
            label: 'Recibo de servicio (agua, luz o gas)',
            detail: 'Recibo de agua, luz o gas para sustento de domicilio',
            present: docSlotPresent(
              'UTILITY_BILL',
              ['UTILITY_BILL', 'SERVICE_RECEIPT', 'PROOF_OF_ADDRESS'],
              ['UTILITY_BILL', 'SERVICE_RECEIPT', 'PROOF_OF_ADDRESS'],
            ),
            kind: 'DOCUMENT',
            uploadDocType: 'UTILITY_BILL',
          },
        ];

  items.push(...customerDocItems);

  if (isRemote) {
    // 16-dic-2026: el video 360° es de cada vehículo (Flota); en la reserva remota se sube la captura que confirma
    // que el cliente recibió y vio ese video.
    const videoSentDone =
      (Boolean(reservation.requirements.videoSentConfirmationUploaded) ||
        hasAnyDocType(documents, ['VIDEO_SENT_CONFIRMATION'])) &&
      !hasAnyMissingCode(granularMissingSet, ['VIDEO_SENT_CONFIRMATION']);
    const signedAcceptanceDone =
      (Boolean(reservation.requirements.signedAcceptanceUploaded) ||
        Boolean(reservation.requirements.signedAcceptanceUploadedAt) ||
        hasAnyDocType(documents, ['SIGNED_ACCEPTANCE'])) &&
      !hasAnyMissingCode(granularMissingSet, ['SIGNED_ACCEPTANCE']);
    items.push(
      {
        key: 'VIDEO_SENT_CONFIRMATION',
        label: 'Captura de confirmación: el cliente vio el video del vehículo',
        detail: 'Envía al cliente el video 360° del vehículo (ficha del vehículo en Flota) y sube la captura de su confirmación.',
        present: videoSentDone,
        kind: 'DOCUMENT',
        uploadDocType: 'VIDEO_SENT_CONFIRMATION',
      },
      {
        key: 'SIGNED_ACCEPTANCE',
        label: 'Documento de aceptación firmado',
        detail: 'Documento de aceptación y términos firmado por el cliente (SC-RES-007)',
        present: signedAcceptanceDone,
        kind: 'SIGNED_ACCEPTANCE',
        uploadDocType: 'SIGNED_ACCEPTANCE',
      },
    );
  }

  const customerDocumentsComplete = customerDocItems.filter((item) => !item.optional).every((item) => item.present);
  const allRequirementsMet = items.filter((item) => !item.optional).every((item) => item.present);
  return { items, customerDocumentsComplete, allRequirementsMet };
}

function formatBackendEvent(event: ReservationHistoryEvent, index: number): ReservationHistoryDisplayItem {
  const rawType = (event.type ?? event.action ?? '').trim().toUpperCase();
  const label = event.label ?? HISTORY_EVENT_LABELS[rawType] ?? event.action ?? event.type ?? 'Evento registrado';
  return {
    id: event.id ?? `evt-${index}-${event.occurredAt ?? event.createdAt ?? index}`,
    label,
    detail: event.detail ?? event.description ?? undefined,
    at: event.occurredAt ?? event.createdAt ?? '',
    actorEmail: event.actorEmail ?? null,
    actorName: event.actorName ?? null,
  };
}

/**
 * W6: combina los eventos enviados por el backend (`events` / `history`) con los hitos registrados de la reserva
 * (subida de documentos, pago y confirmación) para asegurar trazabilidad completa en el historial.
 */
export function buildReservationHistory(
  reservation: ReservationSummary,
  documents: readonly ReservationDocumentRecord[],
): ReservationHistoryDisplayItem[] {
  const rawEvents = reservation.events ?? reservation.history ?? [];
  const items: ReservationHistoryDisplayItem[] = rawEvents.map(formatBackendEvent);
  const existingTypes = new Set(
    rawEvents.map((e) => (e.type ?? e.action ?? '').trim().toUpperCase()),
  );

  if (reservation.createdAt && !existingTypes.has('RESERVATION_CREATED')) {
    items.push({
      id: `created-${reservation.id}`,
      label: 'Reserva creada',
      at: reservation.createdAt,
      actorEmail: reservation.createdByEmail ?? reservation.registradoPor?.correo ?? null,
      actorName: reservation.createdByName ?? reservation.registradoPor?.nombre ?? null,
    });
  }

  const hasBackendDocEvents =
    existingTypes.has('DOCUMENT_UPLOADED') || existingTypes.has('RESERVATION_DOCUMENT_UPLOADED');
  if (!hasBackendDocEvents) {
    for (const doc of documents) {
      const docLabel = DOCUMENT_TYPE_LABELS[String(doc.documentType).toUpperCase()] ?? doc.documentType;
      items.push({
        id: `doc-${doc.id}`,
        label: `Documento subido: ${docLabel}`,
        at: doc.createdAt,
      });
    }
  }

  const hasBackendPaymentEvent =
    existingTypes.has('PAYMENT_REGISTERED') ||
    existingTypes.has('RESERVATION_PAYMENT_REGISTERED') ||
    existingTypes.has('PAYMENT_VALIDATED');
  if (reservation.requirements.paymentValidatedAt && !hasBackendPaymentEvent) {
    items.push({
      id: `payment-${reservation.id}`,
      label: `Pago de reserva registrado (S/ ${reservation.requiredPayment.amount})`,
      at: reservation.requirements.paymentValidatedAt,
    });
  }

  const hasBackendConfirmedEvent =
    existingTypes.has('RESERVATION_CONFIRMED') || existingTypes.has('CONFIRMED');
  if (reservation.confirmedAt && !hasBackendConfirmedEvent) {
    items.push({
      id: `confirmed-${reservation.id}`,
      label: 'Reserva confirmada',
      at: reservation.confirmedAt,
    });
  }

  return items
    .filter((item) => Boolean(item.at))
    .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
}
