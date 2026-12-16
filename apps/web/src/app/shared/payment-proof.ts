/**
 * Decision 22-oct (#8): pagos de reserva y de garantia de alquiler. Metodos aceptados y datos que se envian
 * al backend. El pago se verifica con el envio del comprobante (archivo adjunto, subido con el mecanismo de
 * documentos del modulo; el backend recibe el id del documento en `voucherDocumentId`).
 */
export type PaymentMethod = 'TRANSFERENCIA' | 'DEPOSITO' | 'PLIN' | 'YAPE' | 'EFECTIVO' | 'POS';
export type PayerType = 'TITULAR' | 'AGENTE_EXTERNO';

export const PAYMENT_METHODS: PaymentMethod[] = ['TRANSFERENCIA', 'DEPOSITO', 'PLIN', 'YAPE', 'EFECTIVO', 'POS'];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  TRANSFERENCIA: 'Transferencia',
  DEPOSITO: 'Depósito',
  PLIN: 'Plin',
  YAPE: 'Yape',
  EFECTIVO: 'Efectivo',
  POS: 'POS (tarjeta)',
};

export const PAYMENT_PROOF_ACCEPTED_TYPES = ['image/jpeg', 'image/webp', 'image/png', 'application/pdf'] as const;
export type PaymentProofContentType = (typeof PAYMENT_PROOF_ACCEPTED_TYPES)[number];
export const PAYMENT_PROOF_MAX_BYTES = 10 * 1024 * 1024;

/** Estado del formulario de pago (los campos de texto se guardan tal cual se escriben). */
export interface PaymentProofDraft {
  method: PaymentMethod;
  operationNumber: string;
  payerType: PayerType;
  /** Nombre de quien paga cuando es un agente externo (si paga el titular se usa el nombre del titular). */
  payerName: string;
  /** Solo agente externo (BR-ALQ-011, garantia de alquiler). */
  payerDocumentNumber: string;
  /** El personal confirma la verificacion adicional del agente externo (BR-ALQ-011). */
  externalAgentVerified: boolean;
  /** Monto realmente pagado (solo reserva; el servidor lo compara con el monto de la politica). */
  amount: string;
  file: File | null;
  /**
   * Pago dividido (16-dic-2026): segundo medio de pago de un mismo pago. Con él, `amount` sigue siendo el TOTAL y
   * `secondary.amount` es la parte que se paga con el segundo medio (debe ser menor que el total).
   */
  secondary: SecondaryPaymentDraft | null;
}

export interface SecondaryPaymentDraft {
  method: PaymentMethod;
  amount: string;
  operationNumber: string;
  file: File | null;
}

export function emptySecondaryPaymentDraft(): SecondaryPaymentDraft {
  return { method: 'EFECTIVO', amount: '', operationNumber: '', file: null };
}

export function emptyPaymentDraft(amount = ''): PaymentProofDraft {
  return {
    method: 'TRANSFERENCIA',
    operationNumber: '',
    payerType: 'TITULAR',
    payerName: '',
    payerDocumentNumber: '',
    externalAgentVerified: false,
    amount,
    file: null,
    secondary: null,
  };
}

export interface PaymentProofErrors {
  amount?: string;
  operationNumber?: string;
  payerName?: string;
  payerDocumentNumber?: string;
  externalAgentVerified?: string;
  file?: string;
  secondaryAmount?: string;
  secondaryOperationNumber?: string;
  secondaryFile?: string;
}

export interface PaymentProofRules {
  /** Pide y valida el monto pagado (reserva). */
  requireAmount?: boolean;
  /** Pide documento y verificacion del agente externo (garantia de alquiler, BR-ALQ-011). */
  externalAgentFields?: boolean;
}

/** Nº de operación coherente con un voucher: 3 a 30 caracteres alfanuméricos (se permiten guion y barra). Fase 1, sin OCR. */
export const OPERATION_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-/]{2,29}$/;
const OPERATION_NUMBER_FORMAT_MESSAGE =
  'El número de operación debe tener entre 3 y 30 caracteres (letras, números, guion o barra), tal como figura en el voucher.';

function hasMoreThanTwoDecimals(value: string): boolean {
  const [, decimals = ''] = value.trim().split('.');
  return decimals.length > 2;
}

/** En EFECTIVO el "nº de operacion" es el nº de recibo y es opcional si se adjunta el comprobante; en los demas metodos es obligatorio. */
export function validatePaymentDraft(draft: PaymentProofDraft, rules: PaymentProofRules = {}): PaymentProofErrors {
  const errors: PaymentProofErrors = {};
  if (rules.requireAmount) {
    const amount = Number(draft.amount);
    if (draft.amount.trim() === '' || !Number.isFinite(amount) || amount <= 0) {
      errors.amount = 'Ingresa el monto pagado.';
    } else if (hasMoreThanTwoDecimals(draft.amount)) {
      errors.amount = 'El monto admite como máximo 2 decimales.';
    }
  }
  const primaryOp = draft.operationNumber.trim();
  if (draft.method !== 'EFECTIVO' && primaryOp.length === 0) {
    errors.operationNumber = 'Ingresa el número de operación.';
  } else if (primaryOp.length > 0 && !OPERATION_NUMBER_PATTERN.test(primaryOp)) {
    errors.operationNumber = OPERATION_NUMBER_FORMAT_MESSAGE;
  }
  if (draft.payerType === 'AGENTE_EXTERNO') {
    if (draft.payerName.trim().length === 0) errors.payerName = 'Ingresa el nombre de quien paga.';
    if (rules.externalAgentFields) {
      if (draft.payerDocumentNumber.trim().length === 0) {
        errors.payerDocumentNumber = 'Ingresa el documento del agente externo.';
      }
      if (!draft.externalAgentVerified) {
        errors.externalAgentVerified = 'Confirma la verificación adicional del agente externo.';
      }
    }
  }
  if (draft.secondary) {
    const part = Number(draft.secondary.amount);
    if (draft.secondary.amount.trim() === '' || !Number.isFinite(part) || part <= 0) {
      errors.secondaryAmount = 'Ingresa el monto del segundo medio de pago.';
    } else if (hasMoreThanTwoDecimals(draft.secondary.amount)) {
      errors.secondaryAmount = 'El monto admite como máximo 2 decimales.';
    } else if (rules.requireAmount && Number.isFinite(Number(draft.amount)) && part >= Number(draft.amount)) {
      errors.secondaryAmount = 'El monto del segundo medio debe ser menor que el total pagado.';
    }
    if (draft.secondary.method !== 'EFECTIVO' && draft.secondary.operationNumber.trim().length === 0) {
      errors.secondaryOperationNumber = 'Ingresa el número de operación del segundo medio.';
    } else if (draft.secondary.operationNumber.trim().length > 0) {
      const secondaryOp = draft.secondary.operationNumber.trim();
      if (!OPERATION_NUMBER_PATTERN.test(secondaryOp)) {
        errors.secondaryOperationNumber = OPERATION_NUMBER_FORMAT_MESSAGE;
      } else if (secondaryOp.toLowerCase() === primaryOp.toLowerCase()) {
        errors.secondaryOperationNumber = 'Cada medio de pago debe tener su propio número de operación.';
      }
    }
    if (!draft.secondary.file) {
      errors.secondaryFile = 'Adjunta el comprobante del segundo medio de pago.';
    } else if (!(PAYMENT_PROOF_ACCEPTED_TYPES as readonly string[]).includes(draft.secondary.file.type)) {
      errors.secondaryFile = 'El comprobante debe ser JPG, PNG, WebP o PDF.';
    } else if (draft.secondary.file.size > PAYMENT_PROOF_MAX_BYTES) {
      errors.secondaryFile = 'El comprobante supera el tamaño máximo de 10 MB.';
    }
  }
  if (!draft.file) {
    errors.file = 'Adjunta el comprobante de pago.';
  } else if (!(PAYMENT_PROOF_ACCEPTED_TYPES as readonly string[]).includes(draft.file.type)) {
    errors.file = 'El comprobante debe ser JPG, PNG, WebP o PDF.';
  } else if (draft.file.size > PAYMENT_PROOF_MAX_BYTES) {
    errors.file = 'El comprobante supera el tamaño máximo de 10 MB.';
  }
  return errors;
}

export function hasPaymentErrors(errors: PaymentProofErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Nombre del pagador: el titular, o el agente externo que se escribio. */
export function payerNameOf(draft: PaymentProofDraft, holderName: string): string {
  return (draft.payerType === 'AGENTE_EXTERNO' ? draft.payerName : holderName).trim() || holderName.trim();
}

/** Segunda parte de un pago dividido en dos medios (campo `secondary` del API). */
export interface SecondaryPaymentBody {
  amount: string;
  method: PaymentMethod;
  operationNumber?: string;
  voucherDocumentId?: string;
}

export function toSecondaryPaymentBody(
  draft: PaymentProofDraft,
  secondaryVoucherId?: string,
): { secondary: SecondaryPaymentBody } | Record<string, never> {
  if (!draft.secondary) return {};
  const operationNumber = draft.secondary.operationNumber.trim();
  return {
    secondary: {
      amount: Number(draft.secondary.amount).toFixed(2),
      method: draft.secondary.method,
      ...(operationNumber ? { operationNumber } : {}),
      ...(secondaryVoucherId ? { voucherDocumentId: secondaryVoucherId } : {}),
    },
  };
}

/** Cuerpo de `register-payment` de la reserva (el monto requerido y la version de politica los lee el servidor). */
export interface ReservationPaymentBody {
  amount: string;
  method: PaymentMethod;
  operationNumber?: string;
  payerName: string;
  voucherDocumentId?: string;
  secondary?: SecondaryPaymentBody;
}

export function toReservationPaymentBody(
  draft: PaymentProofDraft,
  holderName: string,
  voucherDocumentId?: string,
  secondaryVoucherId?: string,
): ReservationPaymentBody {
  const operationNumber = draft.operationNumber.trim();
  return {
    amount: Number(draft.amount).toFixed(2),
    method: draft.method,
    ...(operationNumber ? { operationNumber } : {}),
    payerName: payerNameOf(draft, holderName),
    ...(voucherDocumentId ? { voucherDocumentId } : {}),
    ...toSecondaryPaymentBody(draft, secondaryVoucherId),
  };
}

/** Objeto `payment` de `formalize-contract` (cobro de la garantia, BR-ALQ-011). */
export interface GuaranteePaymentBody {
  method: PaymentMethod;
  operationNumber?: string;
  payerName: string;
  payerDocumentNumber?: string;
  payerIsExternalAgent: boolean;
  externalAgentVerified?: boolean;
  voucherDocumentId?: string;
  secondary?: SecondaryPaymentBody;
}

export function toGuaranteePaymentBody(
  draft: PaymentProofDraft,
  holderName: string,
  voucherDocumentId?: string,
  secondaryVoucherId?: string,
): GuaranteePaymentBody {
  const operationNumber = draft.operationNumber.trim();
  const external = draft.payerType === 'AGENTE_EXTERNO';
  const docNumber = draft.payerDocumentNumber.trim();
  return {
    method: draft.method,
    ...(operationNumber ? { operationNumber } : {}),
    payerName: payerNameOf(draft, holderName),
    ...(external && docNumber ? { payerDocumentNumber: docNumber } : {}),
    payerIsExternalAgent: external,
    ...(external ? { externalAgentVerified: draft.externalAgentVerified } : {}),
    ...(voucherDocumentId ? { voucherDocumentId } : {}),
    ...toSecondaryPaymentBody(draft, secondaryVoucherId),
  };
}

/** Objeto `rentPayment` de `formalize-contract` (cobro del alquiler, obligatorio desde la Ola 2). */
export interface RentPaymentBody {
  method: PaymentMethod;
  amount: string;
  currency: 'PEN';
  operationNumber?: string;
  payerName?: string;
  payerDocumentNumber?: string;
  voucherDocumentId?: string;
  secondary?: SecondaryPaymentBody;
}

export function toRentPaymentBody(
  draft: PaymentProofDraft,
  holderName: string,
  voucherDocumentId?: string,
  secondaryVoucherId?: string,
): RentPaymentBody {
  const operationNumber = draft.operationNumber.trim();
  const docNumber = draft.payerDocumentNumber.trim();
  return {
    method: draft.method,
    amount: Number(draft.amount).toFixed(2),
    currency: 'PEN',
    ...(operationNumber ? { operationNumber } : {}),
    payerName: payerNameOf(draft, holderName),
    ...(draft.payerType === 'AGENTE_EXTERNO' && docNumber ? { payerDocumentNumber: docNumber } : {}),
    ...(voucherDocumentId ? { voucherDocumentId } : {}),
    ...toSecondaryPaymentBody(draft, secondaryVoucherId),
  };
}
