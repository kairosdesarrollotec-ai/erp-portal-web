/**
 * Ola 2 (T3): la verificación RENIEC se confirma en la evaluación notarial (paso 3), junto con la biometría.
 * Se confirma manualmente o, solo con permiso de Gerencia (RENTAL.APPROVE_NOTARY_EXCEPTION), con una excepción motivada.
 */
export interface ReniecVerification {
  confirmed: boolean;
  exception: boolean;
  reason: string;
}

export const EMPTY_RENIEC: ReniecVerification = { confirmed: false, exception: false, reason: '' };

export const RENIEC_EXCEPTION_MIN_REASON = 5;

export function isReniecOk(reniec: ReniecVerification, canException: boolean): boolean {
  return reniec.confirmed || (canException && reniec.exception && reniec.reason.trim().length >= RENIEC_EXCEPTION_MIN_REASON);
}

/** Cuerpo que se envía a evaluate-notary (la excepción solo viaja si no se confirmó RENIEC). */
export function reniecPayload(reniec: ReniecVerification): { reniecVerified: boolean; reniecExceptionReason?: string } {
  if (reniec.confirmed) return { reniecVerified: true };
  return { reniecVerified: false, reniecExceptionReason: reniec.reason.trim() };
}
