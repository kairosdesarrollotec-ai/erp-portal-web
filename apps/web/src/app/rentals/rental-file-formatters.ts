/**
 * W6 · Helpers de presentación del Expediente Digital del Alquiler:
 * - Nunca muestra un UID crudo de Firebase/UUID como nombre de usuario.
 * - Normaliza etiquetas de métodos de pago y URLs seguras (http/https, nunca gs://).
 * - Determina cuándo la biometría notarial es «No aplica» (p. ej. modalidad RENIEC).
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UID_PREFIX_REGEX = /^uid[-_][A-Za-z0-9_-]+$/i;
const FIREBASE_UID_REGEX = /^[A-Za-z0-9_-]{20,36}$/;

/** Detecta si una cadena parece un identificador técnico (UID Firebase, UUID, uid-*) y no un nombre de persona. */
export function isLikelyRawUid(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (UUID_REGEX.test(trimmed) || UID_PREFIX_REGEX.test(trimmed)) return true;
  if (FIREBASE_UID_REGEX.test(trimmed) && /[a-zA-Z]/.test(trimmed) && /\d/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Muestra el nombre legible de un actor. Si solo llega un UID técnico (sin nombre resuelto),
 * devuelve «Usuario no identificado»; si no existe dato, devuelve «No registrado».
 */
export function formatActorDisplay(
  name: string | null | undefined,
  fallbackId?: string | null | undefined,
  emptyLabel = 'No registrado',
): string {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (cleanName && !isLikelyRawUid(cleanName)) return cleanName;

  const cleanFallback = typeof fallbackId === 'string' ? fallbackId.trim() : '';
  if (cleanFallback) {
    return isLikelyRawUid(cleanFallback) ? 'Usuario no identificado' : cleanFallback;
  }
  if (cleanName) return 'Usuario no identificado';
  return emptyLabel;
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
