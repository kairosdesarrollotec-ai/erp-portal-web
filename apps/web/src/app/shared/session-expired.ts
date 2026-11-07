import { forgetWorkContext } from '../auth/work-context-memory';
import { useWorkSession } from './useWorkSession';
import { usePermissionsStore } from './usePermissions';

export const SESSION_EXPIRED_PATH = '/?motivo=sesion-expirada';

/**
 * O-56: Ante un 401 del backend, limpia la sesión local y redirige a la pantalla
 * de login con el aviso "Tu sesión expiró. Vuelve a iniciar sesión".
 */
export function handleSessionExpired(): void {
  try {
    forgetWorkContext();
    useWorkSession.getState().clearSession();
    usePermissionsStore.getState().reset();
  } catch {
    // Sin memoria o fuera de react no bloquea la navegación
  }
  if (typeof window !== 'undefined' && window.location.pathname !== '/') {
    window.location.assign(SESSION_EXPIRED_PATH);
  }
}
