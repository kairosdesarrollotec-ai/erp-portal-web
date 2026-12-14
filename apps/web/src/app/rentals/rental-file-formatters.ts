import { formatActorInline, isTechnicalActorId } from '../shared/actors/actor-display';

/**
 * W6 · Helpers de presentación del Expediente Digital del Alquiler:
 * - Nunca muestra un UID crudo de Firebase/UUID como nombre de usuario.
 * - Normaliza etiquetas de métodos de pago y URLs seguras (http/https, nunca gs://).
 * - Determina cuándo la biometría notarial es «No aplica» (p. ej. modalidad RENIEC).
 */

/** Detecta si una cadena parece un identificador técnico (UID Firebase, UUID, uid-*) y no un nombre de persona. */
export function isLikelyRawUid(value: string): boolean {
  return isTechnicalActorId(value);
}

/**
 * Muestra correo y/o nombre legible de un actor alineado con `formatActorInline`.
 * Si solo llega un UID técnico (sin correo ni nombre resuelto), devuelve «Usuario no identificado»;
 * si no existe dato, devuelve `emptyLabel` («No registrado» por defecto).
 */
export function formatActorDisplay(
  name: string | null | undefined,
  emailOrFallback?: string | null | undefined,
  emptyLabel = 'No registrado',
): string {
  const emailCandidate =
    typeof emailOrFallback === 'string' && emailOrFallback.includes('@') ? emailOrFallback : null;
  const fallbackCandidate = emailCandidate ? null : emailOrFallback;
  const hasAnyValue =
    (typeof name === 'string' && name.trim().length > 0) ||
    (typeof emailOrFallback === 'string' && emailOrFallback.trim().length > 0);
  const resolvedEmpty = hasAnyValue ? 'Usuario no identificado' : emptyLabel;
  return formatActorInline(
    {
      email: emailCandidate,
      name,
      fallback: fallbackCandidate,
    },
    resolvedEmpty,
  );
}

export function isSafeHttpUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  CASH: 'Efectivo',
  EFECTIVO: 'Efectivo',
  TRANSFER: 'Transferencia',
  TRANSFERENCIA: 'Transferencia',
  BANK_TRANSFER: 'Transferencia bancaria',
  CARD: 'Tarjeta',
  TARJETA: 'Tarjeta',
  POS: 'POS',
  YAPE: 'Yape',
  PLIN: 'Plin',
  DEPOSIT: 'Depósito bancario',
};

export function formatPaymentMethod(method: string | null | undefined): string {
  if (!method || !method.trim()) return 'No registrado';
  const normalized = method.trim().toUpperCase();
  return PAYMENT_METHOD_LABELS[normalized] ?? method.trim();
}

export function isNotaryBiometricNotApplicable(params: {
  notaryBiometricStatus?: string | null;
  notaryBiometricVerified?: boolean | null;
  reniecIdentityMode?: string | null;
  reniecStatus?: string | null;
}): boolean {
  if (params.notaryBiometricStatus === 'NOT_APPLICABLE') return true;
  if (params.reniecIdentityMode === 'RENIEC') return true;
  if (
    params.notaryBiometricVerified !== true &&
    (params.reniecStatus === 'VERIFIED' || params.reniecStatus === 'EXCEPTION')
  ) {
    return true;
  }
  return false;
}
