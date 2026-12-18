/** Texto visible del motivo de bloqueo operativo de un vehículo (siempre con prefijo «No disponible»). */
export function formatOperationalBlockReason(reason?: string | null): string {
  if (!reason || !reason.trim()) {
    return 'No disponible: observación operativa pendiente';
  }
  const trimmed = reason.trim();
  return trimmed.toLowerCase().startsWith('no disponible')
    ? trimmed
    : `No disponible: ${trimmed}`;
}

/** Estado del FIVI que el API agrega a cada vehículo de la lista (opcional hasta regenerar el cliente). */
export type FiviStatus = 'AL_DIA' | 'VENCE_HOY' | 'VENCIDO' | 'SIN_REGISTRO';

export interface FiviStatusFields {
  fiviDueAt?: string | null;
  fiviStatus?: FiviStatus | null;
}

export const FIVI_VENCE_HOY_LABEL = 'Haz el FIVI hoy antes de las 16:00; después no se podrá alquilar';
export const FIVI_VENCIDO_LABEL = 'FIVI vencido: el vehículo no se puede alquilar hasta registrar el FIVI';

/**
 * Etiqueta roja del FIVI para una fila de vehículo. VENCE_HOY solo avisa (no bloquea acciones);
 * VENCIDO reutiliza el patrón «No disponible: ...». Sin `fiviStatus` (o AL_DIA/SIN_REGISTRO) no muestra nada.
 */
export function getFiviRowLabel(fiviStatus?: FiviStatus | string | null): string | null {
  if (fiviStatus === 'VENCE_HOY') return FIVI_VENCE_HOY_LABEL;
  if (fiviStatus === 'VENCIDO') return FIVI_VENCIDO_LABEL;
  return null;
}
