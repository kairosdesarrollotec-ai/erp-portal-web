/**
 * Colores de urgencia en las bandejas de Devoluciones y Alquileres (reunion 27/30-nov, seccion 2.5; pedido de Piero):
 * rojo = atrasado, ambar = proximo a vencer; el resto queda neutro. Logica pura, sin React.
 *
 * Zona horaria: se comparan instantes (UTC), asi que el resultado no depende de la hora del navegador; las fechas que se
 * muestran siguen usando `lima-time` (America/Lima).
 */

/**
 * Umbral de "proximo a vencer", en horas antes de la fecha prevista de devolucion.
 * SUPUESTO (la especificacion no lo define): 24 h, coherente con las notificaciones de 24 h. Confirmar con Fiorella.
 */
export const URGENCY_SOON_HOURS = 24;

export type UrgencyLevel = 'OVERDUE' | 'SOON';

export const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  OVERDUE: 'Atrasado',
  SOON: 'Próximo a vencer',
};

/**
 * Urgencia de una fecha prevista de devolucion.
 * @param dueAt fecha prevista (ISO) o null si no hay.
 * @param isOpen false si el alquiler/devolucion ya esta cerrado o cancelado: nunca se colorea.
 * @returns 'OVERDUE' si ya paso, 'SOON' si falta URGENCY_SOON_HOURS o menos, null en el resto.
 */
export function urgencyFor(dueAt: string | null | undefined, isOpen: boolean, now: Date = new Date()): UrgencyLevel | null {
  if (!isOpen || !dueAt) return null;
  const due = new Date(dueAt).getTime();
  if (Number.isNaN(due)) return null;
  const diff = due - now.getTime();
  if (diff < 0) return 'OVERDUE';
  if (diff <= URGENCY_SOON_HOURS * 60 * 60 * 1000) return 'SOON';
  return null;
}
