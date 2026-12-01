import { FleetCommandError } from '../fleet/fleet-client';

const BASE = 'No se pudieron guardar los formatos FIV, FCKE y RNC.';

/**
 * Explica por qué falló el guardado de los formatos operativos del paso 4 de la entrega.
 * Antes siempre decía "Revisa la conexión", aunque el servidor hubiera rechazado la acción
 * (por ejemplo, rol sin permiso en la matriz). Solo hablamos de conexión cuando de verdad
 * no hubo respuesta del servidor.
 */
export function describeFormatsSaveError(error: unknown): string {
  if (error instanceof FleetCommandError) {
    const code = error.problem?.code;
    if (code === 'ROLE_NOT_ALLOWED' || error.status === 403) {
      return `${BASE} Tu rol no tiene permiso para registrar los formatos operativos del vehículo. Pide a Administración que habilite la acción «Registrar formato operativo» para tu rol en la matriz de permisos y vuelve a intentar.`;
    }
    if (error.status === 401) {
      return `${BASE} Tu sesión expiró. Vuelve a iniciar sesión y retoma la entrega.`;
    }
    if (error.problem?.detail) {
      return `${BASE} ${error.problem.detail}`;
    }
    return `${BASE} El servidor rechazó la operación; intenta de nuevo y, si persiste, avisa a soporte.`;
  }
  return `${BASE} Revisa la conexión e intenta de nuevo.`;
}
