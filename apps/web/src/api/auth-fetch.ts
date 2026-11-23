import { handleSessionExpired } from '../app/shared/session-expired';
import { getFirebaseAuth } from '../app/providers/firebase';

/**
 * Determina si el cuerpo de la respuesta 401 corresponde a un desafío de MFA
 * u otro código de negocio que no deba provocar cierre de sesión.
 */
async function isMfaOrNonAuthError(response: Response): Promise<boolean> {
  try {
    const clone = response.clone();
    const data = await clone.json();
    if (data && typeof data === 'object') {
      const code = String((data as { code?: string }).code ?? '').toUpperCase();
      const message = String(
        (data as { message?: string | string[]; detail?: string }).detail ??
        (data as { message?: string | string[] }).message ??
        ''
      ).toUpperCase();

      if (code.includes('MFA') || message.includes('MFA')) {
        return true;
      }

      const isTokenOrAuthError =
        code.includes('TOKEN') ||
        code.includes('EXPIRED') ||
        code.includes('UNAUTHORIZED') ||
        code.includes('AUTH') ||
        message.includes('EXPIRADO') ||
        message.includes('TOKEN') ||
        message.includes('AUTENTICACION');

      if (code && !isTokenOrAuthError) {
        return true;
      }
    }
  } catch {
    // Si el cuerpo no es JSON o ya fue consumido, no es un código estructurado
  }
  return false;
}

/**
 * Fetch interceptor que captura respuestas 401 del backend (O-56, Hallazgo 5).
 * Ante un 401:
 * 1. Si es por MFA u otro código específico, no cierra sesión ni reintenta en bucle.
 * 2. Intenta un refresco silencioso del token (getIdToken(true)) y un reintento único.
 * 3. Redirige a sesión expirada solo si el reintento da 401, no hay usuario o el cuerpo indica token expirado.
 */
export async function authenticatedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  isRetry = false,
): Promise<Response> {
  let requestForRetry: Request | null = null;
  if (input instanceof Request && !isRetry) {
    try {
      requestForRetry = input.clone();
    } catch {
      requestForRetry = null;
    }
  }

  const response = await globalThis.fetch(input, init);

  if (response.status !== 401) {
    return response;
  }

  // Si el 401 es por MFA u otro código de negocio, no cerrar sesión
  const isMfaOrCustom = await isMfaOrNonAuthError(response);
  if (isMfaOrCustom) {
    return response;
  }

  // Si ya era un reintento y sigue dando 401, redirigir a sesión expirada
  if (isRetry) {
    handleSessionExpired();
    return response;
  }

  // Refresco silencioso de token con Firebase
  const user = (() => {
    try {
      return getFirebaseAuth()?.currentUser ?? null;
    } catch {
      return null;
    }
  })();

  if (!user) {
    handleSessionExpired();
    return response;
  }

  let freshToken: string;
  try {
    freshToken = await user.getIdToken(true);
  } catch {
    handleSessionExpired();
    return response;
  }

  // Reintento único con el nuevo token
  let retryInput: RequestInfo | URL = input;
  let retryInit: RequestInit | undefined = init;

  if (requestForRetry) {
    const headers = new Headers(requestForRetry.headers);
    headers.set('Authorization', `Bearer ${freshToken}`);
    retryInput = new Request(requestForRetry, { headers });
    retryInit = undefined;
  } else if (typeof input === 'string' || input instanceof URL) {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${freshToken}`);
    retryInit = { ...init, headers };
  }

  return authenticatedFetch(retryInput, retryInit, true);
}
