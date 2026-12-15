/**
 * Paso 3 (rentals.yaml 1.18.0): la verificación de identidad tiene dos modalidades.
 *  - NOTARY (con notaría): casilla de biometría favorable + hoja del biométrico adjunta (zona BIOMETRIC_SHEET).
 *  - RENIEC (sin notaría): verificación RENIEC (o excepción de Gerencia con motivo, permiso RENTAL.APPROVE_NOTARY_EXCEPTION)
 *    + constancia RENIEC adjunta (zona RENIEC_RECORD), siempre obligatoria. No disponible en Hilux, Colorado, Verna ni Yaris.
 */
import type { RentalEvidenceZone } from './rentals-client';

export type IdentityMode = 'NOTARY' | 'RENIEC';
export type ReniecResult = 'FAVORABLE' | 'APP_FALLO_CON_ANTECEDENTES' | 'OBSERVADO';

export interface ReniecVerification {
  confirmed: boolean;
  exception: boolean;
  reason: string;
}

/** Campos opcionales del registro de la verificación sin notaría. */
export interface ReniecExtras {
  verifierName: string;
  result: ReniecResult | '';
  backgroundCheckReviewed: boolean;
}

export interface IdentityDraft {
  mode: IdentityMode;
  biometricVerified: boolean;
  reniec: ReniecVerification;
  extras: ReniecExtras;
}

export const EMPTY_RENIEC: ReniecVerification = { confirmed: false, exception: false, reason: '' };
export const EMPTY_RENIEC_EXTRAS: ReniecExtras = { verifierName: '', result: '', backgroundCheckReviewed: false };
export const EMPTY_IDENTITY: IdentityDraft = {
  mode: 'NOTARY',
  biometricVerified: false,
  reniec: EMPTY_RENIEC,
  extras: EMPTY_RENIEC_EXTRAS,
};

export const RENIEC_EXCEPTION_MIN_REASON = 5;
export const RENIEC_VERIFIER_NAME_MAX = 150;

export const RENIEC_RESULT_LABELS: Record<ReniecResult, string> = {
  FAVORABLE: 'Favorable',
  APP_FALLO_CON_ANTECEDENTES: 'La app falló (se revisaron antecedentes)',
  OBSERVADO: 'Observado',
};

export const IDENTITY_MODE_LABELS: Record<IdentityMode, string> = {
  NOTARY: 'Con notaría',
  RENIEC: 'Sin notaría (verificación con RENIEC)',
};

/** Zona del adjunto obligatorio de cada modalidad. */
export const IDENTITY_ATTACHMENT_ZONE: Record<IdentityMode, Extract<RentalEvidenceZone, 'BIOMETRIC_SHEET' | 'RENIEC_RECORD'>> = {
  NOTARY: 'BIOMETRIC_SHEET',
  RENIEC: 'RENIEC_RECORD',
};

/** BR-ALQ-003: con estos modelos la modalidad sin notaría no está disponible (API: 422 PROHIBITED_VEHICLE_NOTARY_EXEMPTION). */
const RENIEC_PROHIBITED_MODELS = ['hilux', 'colorado', 'verna', 'yaris'];

export function isReniecProhibitedVehicle(model: string | null | undefined): boolean {
  const normalized = (model ?? '').toLowerCase();
  return RENIEC_PROHIBITED_MODELS.some((name) => normalized.includes(name));
}

export function isReniecOk(reniec: ReniecVerification, canException: boolean): boolean {
  return reniec.confirmed || (canException && reniec.exception && reniec.reason.trim().length >= RENIEC_EXCEPTION_MIN_REASON);
}

/** ¿Los datos de la modalidad elegida están completos? (sin contar el adjunto, que se evalúa aparte). */
export function isIdentityDataReady(identity: IdentityDraft, canException: boolean): boolean {
  if (identity.mode === 'NOTARY') return identity.biometricVerified;
  return isReniecOk(identity.reniec, canException) && identity.extras.verifierName.length <= RENIEC_VERIFIER_NAME_MAX;
}

export interface EvaluateNotaryIdentity {
  identityMode: IdentityMode;
  biometricVerified?: boolean;
  reniecVerified?: boolean;
  reniecExceptionReason?: string;
  reniecVerifierName?: string;
  reniecResult?: ReniecResult;
  backgroundCheckReviewed?: boolean;
  /** Bloque F (15-dic-2026): fecha/hora ISO-8601 de atención en notaría. Se envía solo si el personal la modificó (si no, el back usa «ahora»). */
  attendanceAt?: string;
}

/** Cuerpo de identidad para evaluate-notary: NOTARY ya no envía reniecVerified; RENIEC no envía biometricVerified. */
export function identityPayload(identity: IdentityDraft): EvaluateNotaryIdentity {
  if (identity.mode === 'NOTARY') return { identityMode: 'NOTARY', biometricVerified: true };
  const { reniec, extras } = identity;
  const verifierName = extras.verifierName.trim();
  return {
    identityMode: 'RENIEC',
    // La excepción de Gerencia solo viaja si no se confirmó RENIEC.
    ...(reniec.confirmed
      ? { reniecVerified: true }
      : { reniecVerified: false, reniecExceptionReason: reniec.reason.trim() }),
    ...(verifierName ? { reniecVerifierName: verifierName } : {}),
    ...(extras.result ? { reniecResult: extras.result } : {}),
    ...(extras.backgroundCheckReviewed ? { backgroundCheckReviewed: true } : {}),
  };
}
