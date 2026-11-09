import { handleSessionExpired } from '../app/shared/session-expired';

/**
 * Fetch interceptor que captura respuestas 401 del backend para activar la redirección
 * de sesión expirada (O-56).
 */
export async function authenticatedFetch(...args: Parameters<typeof fetch>): Promise<Response> {
  const response = await globalThis.fetch(...args);
  if (response.status === 401) {
    handleSessionExpired();
  }
  return response;
}
