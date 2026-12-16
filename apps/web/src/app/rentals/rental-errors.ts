import { RentalCommandError } from './rentals-client';
import { RENTAL_STATUS_LABELS } from './rental-status';
import { requiredDocumentLabel } from '../inquiries/inquiry-status';
import { describeApiError, describeKnownApiErrorCode, extractApiErrorInfo } from '../shared/errors/api-error-message';

/** Codigos de dominio de rentals.yaml (ALQ), traducidos a lenguaje de negocio. */
const DOMAIN_MESSAGES: Record<string, string> = {
  INQUIRY_REQUIRED: 'Todo alquiler nace de una Consulta: registra la consulta del cliente y conviértela desde su detalle.',
  INQUIRY_CONVERSION_REQUIRED:
    'El alquiler no se puede crear directamente: usa "Convertir a Alquiler" desde el detalle de la Consulta.',
  RESERVATION_START_NOT_REACHED:
    'Todavía no llegó la fecha pactada de la reserva. Solo se puede continuar con el alquiler el día pactado (hora de Lima).',
  RESERVATION_START_DATE_PASSED:
    'La fecha pactada de la reserva ya pasó. Si el cliente llegó tarde, escribe el motivo de la llegada tardía para continuar con el alquiler; si no se presentó, aplica el protocolo de no-show.',
  RESERVATION_NOT_FOUND: 'La reserva no existe en esta empresa y sede. Vuelve a la bandeja de reservas.',
  RESERVATION_NOT_CONFIRMED:
    'La reserva ya no está confirmada (cambió de estado o ya se convirtió en alquiler). Recarga la reserva para ver su estado actual.',
  CUSTOMER_BLOCKED: 'El cliente está en estado ROJO: no se le puede iniciar un alquiler.',
  VEHICLE_NOT_AVAILABLE:
    'El vehículo tiene otra reserva o alquiler en las fechas reales del alquiler (por la llegada tardía). Revisa la disponibilidad o elige otro vehículo.',
  CONTRACT_NUMBER_REQUIRED:
    'El contrato no tiene un número vigente. Emite un nuevo número (Imprimir contrato) antes de confirmar la entrega.',
  INVALID_DEPOSIT_AMOUNT: 'El monto de la garantía no es válido para este vehículo. Revisa el monto mínimo e inténtalo de nuevo.',
  RESERVATION_EXCEEDS_GUARANTEE:
    'El monto de la reserva no puede superar la garantía del vehículo. No existe saldo a favor.',
  DEPOSIT_NOT_APPLICABLE_WITH_COMPANY_DRIVER: 'Con conductor de la empresa no se cobra garantía.',
  RENT_PAYMENT_REQUIRED: 'Falta registrar el pago del alquiler: el alquiler y la garantía se cobran en este mismo paso.',
  DESTINATION_BANK_ACCOUNT_REQUIRED: 'Con transferencia o depósito debes elegir la cuenta bancaria destino de la empresa.',
  DESTINATION_ACCOUNT_NOT_FOUND: 'La cuenta bancaria destino ya no está activa o no pertenece a la empresa. Elige otra.',
  NATURAL_PERSON_OWN_DRIVER_NOT_ALLOWED:
    'Una persona natural no puede tener un conductor propio distinto del titular: conduce quien alquila o se pide conductor de la empresa.',
  ADDENDUM_DOCUMENT_REQUIRED: 'Indica la referencia de la adenda firmada por el conductor autorizado.',
  COMPANION_NOT_APPLICABLE_FOR_LEGAL_HOLDER:
    'El acompañante autorizado aplica a persona natural. Para persona jurídica registra al conductor autorizado con su adenda.',
  COMPANION_REASON_REQUIRED: 'Indica el motivo por el que el titular no puede firmar.',
  COMPANION_CUSTOMER_NOT_FOUND: 'No encontramos al acompañante en tu empresa. Búscalo o regístralo primero.',
  LICENSE_VERIFICATION_REQUIRED: 'Confirma que verificaste la licencia vigente del acompañante y del conductor.',
  COMPANION_DRIVER_MUST_DIFFER: 'El acompañante firma como responsable y no conduce: elige a otra persona como conductor.',
  COMPANION_PASSENGER_CAPACITY_EXCEEDED:
    'Este vehículo ya tiene el máximo de acompañantes permitido por su capacidad de pasajeros. No se puede registrar a otro acompañante.',
  HOLDER_TYPE_REQUIRED: 'Indica si el titular es persona natural o jurídica.',
  HOLDER_TYPE_MISMATCH: 'El tipo de titular indicado no coincide con el del cliente del alquiler.',
  RENTAL_DRIVER_ALREADY_REGISTERED: 'Este alquiler ya tiene un conductor autorizado registrado.',
  RENTAL_DRIVER_REGISTRATION_CLOSED: 'Ya no se puede registrar conductor: el alquiler pasó de la etapa de entrega.',
  DRIVER_CUSTOMER_NOT_FOUND: 'No encontramos al cliente-conductor en tu empresa. Búscalo o regístralo primero.',
  DOCUMENTS_INCOMPLETE: 'Faltan documentos requeridos según la nacionalidad del cliente. Sube y confirma todos antes de continuar.',
  INVALID_RENTAL_STATE_TRANSITION: 'El alquiler ya no está en una etapa que permita esta acción. Recarga el expediente.',
  EXTENSION_NOT_PENDING: 'La ampliación ya no está pendiente (fue resuelta por otra persona). Recarga el alquiler.',
  VEHICLE_UNAVAILABLE_FOR_EXTENSION:
    'El vehículo tiene otro compromiso (reserva o alquiler) que impide autorizar la ampliación. Puedes rechazarla.',
  EXTENSION_ADVANCE_NOTICE_REQUIRED: 'La ampliación debe solicitarse con al menos 12 horas de anticipación al vencimiento actual.',
  EXTENSION_MAX_DURATION_EXCEEDED:
    'La ampliación no puede exceder 3 días consecutivos (1 día si es por horas) sin firmar un nuevo contrato.',
  INVALID_CANCEL_REASON: 'Elige un motivo de cancelación válido. Con «Otro motivo» escribe una nota de al menos 10 caracteres.',
  PAYMENT_PROOF_REQUIRED: 'Falta completar el comprobante de pago: adjunta el voucher y completa el número de operación si corresponde.',
  EXTERNAL_AGENT_VERIFICATION_REQUIRED:
    'El pago lo hizo un tercero (agente externo): confirma que verificaste su identidad antes de continuar.',
  PAYMENT_VOUCHER_NOT_FOUND: 'El voucher indicado no existe en este alquiler. Súbelo de nuevo e inténtalo otra vez.',
  NOTARY_EVALUATION_REQUIRED:
    'Antes de formalizar completa la verificación de identidad (biométrica o RENIEC) y pulsa “Evaluar notaría”.',
  NOTARY_EXCEPTION_NOT_APPLICABLE:
    'Esta evaluación notarial no admite aprobación de excepción por Gerencia (solo tercera vía elegible o revisión manual).',
  NOTARY_EXCEPTION_REQUIRES_APPROVAL: 'La excepción notarial requiere la aprobación de Gerencia antes de continuar.',
  COMPANY_DRIVER_RATE_INVALID: 'La tarifa diaria debe ser un monto mayor que 0 con un máximo de 2 decimales.',
  COMPANY_DRIVER_RATE_REQUIRED:
    'Falta digitar la tarifa diaria del conductor de la empresa. Es obligatoria para terminar el alquiler: digítala en «Garantía y contrato» y vuelve a intentar.',
  COMPANY_DRIVER_RATE_CLOSED:
    'La tarifa diaria del conductor ya no se puede cambiar: solo se edita hasta completar la entrega (el alquiler ya terminó su proceso o está cerrado o cancelado).',
  ALCOHOL_TEST_PHOTO_REQUIRED:
    'Falta la foto de la prueba del alcoholímetro. Con resultado desfavorable o si se negó, la foto es obligatoria (sin hora). Adjúntala y vuelve a intentar.',
  ALCOHOL_TEST_VIDEO_REQUIRED:
    'Falta el video de la prueba del alcoholímetro. Es obligatorio con cualquier resultado: adjúntalo y vuelve a intentar.',
  MTC_ATTACHMENT_REQUIRED:
    'Falta el documento de la consulta al MTC. Con resultado favorable es obligatorio: adjúntalo (PDF o imagen) y vuelve a intentar.',
  EVIDENCE_VIDEO_LIMIT_REACHED: 'Se alcanzó el máximo de 3 videos de evidencia en este alquiler.',
  IDENTITY_VERIFICATION_REQUIRED:
    'Falta confirmar la verificación de identidad. Confirma RENIEC (o la excepción de Gerencia) antes de continuar.',
  BIOMETRIC_VERIFICATION_REQUIRED: 'Marca la verificación biométrica favorable antes de evaluar la notaría.',
  BIOMETRIC_SHEET_REQUIRED:
    'Falta la hoja del biométrico. Con notaría es obligatorio adjuntarla (PDF o imagen) antes de evaluar.',
  RENIEC_RECORD_REQUIRED:
    'Falta la constancia RENIEC. Sin notaría es obligatorio adjuntar la captura de la app RENIEC (PDF o imagen), también con excepción de Gerencia.',
  PROHIBITED_VEHICLE_NOTARY_EXEMPTION:
    'Con este vehículo (Hilux, Colorado, Verna o Yaris) no se puede evitar la notaría: elige la modalidad «Con notaría».',
  INVALID_STEP3_EVIDENCE_TYPE:
    'Este adjunto solo admite un PDF o una imagen (JPEG, PNG o WebP) de hasta 12 MB; no se admite video.',
  RENIEC_EXCEPTION_FORBIDDEN: 'Solo Gerencia puede exceptuar la verificación de RENIEC.',
  PASSENGER_CAPACITY_REQUIRED:
    'La capacidad de pasajeros del vehículo es obligatoria: indica un número entero de 1 a 60 (edítala en Flota).',
  COMPANY_DRIVER_RATE_NOT_APPLICABLE:
    'La tarifa diaria solo se digita en un alquiler con conductor de la empresa y con el contrato ya formalizado.',
  REASON_REQUIRED: 'Escribe el motivo (al menos 5 caracteres).',
  CONTRACT_NOT_FOUND: 'El alquiler aún no tiene un contrato formalizado para imprimir. Puedes ver el borrador o formalizar el contrato primero.',
  CONTRACT_PRINT_TRANSIENT_ERROR:
    'No pudimos asignar el número de contrato por una demora temporal del servidor. Intenta de nuevo en unos segundos.',
  IDEMPOTENCY_KEY_IN_PROGRESS:
    'La solicitud anterior todavía se está procesando. Espera unos segundos e intenta de nuevo.',
  VOID_REASON_REQUIRED: 'Escribe el motivo de la anulación del número de contrato (al menos 5 caracteres).',
  CONTRACT_NUMBER_NOT_ASSIGNED: 'El contrato todavía no tiene número asignado: se asigna en la primera impresión definitiva.',
  CONTRACT_ALREADY_VOIDED: 'El número de este contrato ya fue anulado anteriormente.',
  RENTAL_VERSION_CONFLICT: 'El alquiler cambió mientras lo editabas. Recarga la pantalla e inténtalo de nuevo.',
  RENTAL_ALREADY_ACTIVE:
    'El vehículo ya fue entregado: el alquiler está activo y sus pasos de entrega ya no se pueden modificar.',
  CONTRACT_VARIANT_DRIVER_CONFLICT:
    'La variante del contrato es inconsistente: la opción de conductor de la empresa no coincide. Recarga la pantalla e inténtalo de nuevo.',
};

const PAYMENT_PROOF_FIELD_LABELS: Record<string, string> = {
  voucherDocumentId: 'comprobante de pago (voucher)',
  operationNumber: 'número de operación',
  method: 'método de pago',
  payerName: 'nombre de quien paga',
  payerDocumentNumber: 'documento de quien paga',
  amount: 'monto pagado',
  payment: 'comprobante de pago',
};

function formatMissingPaymentProofItem(raw: string): string {
  const trimmed = raw.trim();
  if (PAYMENT_PROOF_FIELD_LABELS[trimmed]) return PAYMENT_PROOF_FIELD_LABELS[trimmed];
  if (trimmed.includes('operationNumber') && trimmed.includes('voucherDocumentId')) {
    return 'número de recibo o comprobante de pago (voucher)';
  }
  return trimmed
    .replace(/\bvoucherDocumentId\b/g, 'comprobante de pago (voucher)')
    .replace(/\boperationNumber\b/g, 'número de operación');
}

function describePaymentProofMissing(problem: NonNullable<RentalCommandError['problem']>): string | null {
  if (!Array.isArray(problem.missing)) return null;
  const items = problem.missing
    .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    .map(formatMissingPaymentProofItem);
  if (items.length === 0) return null;
  const detailLower = (problem.detail ?? '').toLowerCase();
  const subject = detailLower.includes('alquiler')
    ? 'del pago del alquiler'
    : detailLower.includes('garant')
      ? 'del cobro de la garantía'
      : 'de pago';
  return `Falta completar el comprobante ${subject}: ${items.join(', ')}.`;
}

/** Mensaje de negocio para un error de comando de alquiler; si no hay traduccion usa el detalle o el fallback. */
export function describeRentalError(
  error: unknown,
  fallback: string,
  context?: { passengerCapacity?: number | null },
): string {
  if (error instanceof RentalCommandError) {
    const code = error.problem?.code;
    // DEC-ALQ-CAPWARN-003: con la capacidad conocida el mensaje indica el maximo concreto.
    if (code === 'COMPANION_PASSENGER_CAPACITY_EXCEEDED' && context?.passengerCapacity != null) {
      return `Este vehículo admite como máximo ${context.passengerCapacity} acompañante(s) (su capacidad de pasajeros) y ya se alcanzó ese número. No se puede registrar a otro acompañante.`;
    }
    if (code === 'DOCUMENTS_INCOMPLETE' && Array.isArray(error.problem?.missingDocuments)) {
      const codes = error.problem.missingDocuments as string[];
      const hasEntryDate = codes.includes('FECHA_INGRESO');
      const fileCodes = codes.filter((c) => c !== 'FECHA_INGRESO');
      if (hasEntryDate && fileCodes.length === 0) {
        return 'Falta la fecha de ingreso al país en la ficha del cliente.';
      }
      const missingFiles = fileCodes.map((c) => requiredDocumentLabel(c)).join(', ');
      if (hasEntryDate && missingFiles) {
        return `Falta la fecha de ingreso al país en la ficha del cliente y documentos requeridos: ${missingFiles}.`;
      }
      return `Faltan documentos requeridos: ${missingFiles}. Súbelos y vuelve a intentar.`;
    }
    if (code === 'PAYMENT_PROOF_REQUIRED' && error.problem) {
      const specific = describePaymentProofMissing(error.problem);
      if (specific) return specific;
    }
    if (code && DOMAIN_MESSAGES[code]) return DOMAIN_MESSAGES[code];
    const sharedKnown = describeKnownApiErrorCode(extractApiErrorInfo(error));
    if (sharedKnown) return sharedKnown;
    // O-17 / B1: nunca mostrar el error técnico "estado Borrador".
    if (error.message && (error.message.includes('Borrador') || error.message.includes('DRAFT'))) {
      return 'No se pudo guardar, intenta de nuevo.';
    }
    // H-F1 (10-dic-2026): formalizar antes de evaluar notaría (compatibilidad con respuestas previas de RENTAL_STATE_CONFLICT).
    if (
      code === 'RENTAL_STATE_CONFLICT' &&
      /formalizar contrato/i.test(error.problem?.detail ?? error.message ?? '') &&
      /(NOTARY_EVALUATION|Etapa 3 de 5)/i.test(error.problem?.detail ?? error.message ?? '')
    ) {
      return DOMAIN_MESSAGES.NOTARY_EVALUATION_REQUIRED;
    }
    // H-19 (28-oct): el back nombra el estado con su clave interna ("...en estado CONTRACTING"); se muestra la etapa en español.
    if (code === 'RENTAL_STATE_CONFLICT' && error.message) {
      return error.message.replace(/\b([A-Z][A-Z_]{3,})\b/g, (token) => (RENTAL_STATUS_LABELS as Record<string, string>)[token] ?? token);
    }
    return describeApiError(error, fallback);
  }
  return describeApiError(error, fallback);
}
