import { FleetCommandError } from '../fleet/fleet-client';
import { describeApiError } from '../shared/errors/api-error-message';

const BASE = 'No se pudieron guardar los formatos FIV, FCKE y RNC.';

/**
 * Explica por qué falló el guardado de los formatos operativos (entrega paso 4 y devolución).
 * Preserva siempre el `detail` real del servidor (p. ej. qué foto RNC falta o qué ítem M
 * necesita observación) y solo habla de conexión cuando no hubo respuesta del servidor.
 */
export function describeFormatsSaveError(error: unknown): string {
  if (error instanceof FleetCommandError) {
    const code = error.problem?.code;
    if (code === 'ROLE_NOT_ALLOWED' || error.status === 403) {
      return `${BASE} Tu rol no tiene permiso para registrar los formatos operativos del vehículo. Pide a Administración que habilite la acción «Registrar formato operativo» para tu rol en la matriz de permisos y vuelve a intentar.`;
    }
    if (error.status === 401) {
      return `${BASE} Tu sesión expiró. Vuelve a iniciar sesión y retoma el proceso.`;
    }
    const reason = describeApiError(error, '');
    if (reason) {
      return `${BASE} ${reason}`;
    }
    return `${BASE} El servidor rechazó la operación; intenta de nuevo y, si persiste, avisa a soporte.`;
  }
  const extracted = describeApiError(error, '');
  if (extracted) return `${BASE} ${extracted}`;
  return `${BASE} Revisa la conexión e intenta de nuevo.`;
}
