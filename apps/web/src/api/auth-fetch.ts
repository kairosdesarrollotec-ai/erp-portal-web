import { handleSessionExpired } from '../app/shared/session-expired';
import { getFirebaseAuth } from '../app/providers/firebase';

/**
 * Determina si el cuerpo de la respuesta 401 corresponde a un desafío de MFA.
 * Solo los retos de MFA deben continuar sin cerrar la sesión para permitir que el
 * usuario introduzca su segundo factor en la interfaz.
 */
async function isMfaChallenge(response: Response): Promise<boolean> {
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
    }
  } catch {
    // Si el cuerpo no es JSON o ya fue consumido, no es un código estructurado
  }
  return false;
}

/**
 * Fetch interceptor que captura respuestas 401 del backend (O-56, Hallazgo 5).
 * Ante un 401:
 * 1. Si es por MFA (desafío o reautenticación), NO cierra sesión ni reintenta en bucle.
 * 2. Cualquier otro 401 intenta un refresco silencioso (getIdToken(true)) y un reintento único.
 * 3. Redirige a sesión expirada si el reintento da 401, no hay usuario o el refresco falla.
 * (Nota: la inactividad de 30/15 min y sesión absoluta de 8 h se controlan en el frontend via session-timeout.ts, no en el backend).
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

  // 1. Si el 401 es por MFA, no cerrar sesión
  if (await isMfaChallenge(response)) {
    return response;
  }

  // 2. Si ya era un reintento y sigue dando 401, redirigir a sesión expirada
  if (isRetry) {
    handleSessionExpired();
    return response;
  }

  // 4. Refresco silencioso de token con Firebase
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
