/**
 * T5 - bloqueo suave de reservas en borrador (reunión 27/30-nov). Lógica pura de la cuenta regresiva y del tope de ampliación.
 * Colores: verde > 10 min, ámbar 5–10 min, rojo < 5 min, «Vencido» al llegar a cero. Comparación por instantes (UTC);
 * las horas que se muestran van en hora de Lima (`lima-time`).
 */

/** Tope total del bloqueo presencial: 30 min iniciales + ampliación de Front Office hasta 60 min. */
export const HOLD_EXTEND_LIMIT_MINUTES = 60;
export const HOLD_AMBER_MAX_MINUTES = 10;
export const HOLD_RED_BELOW_MINUTES = 5;

export type HoldLevel = 'GREEN' | 'AMBER' | 'RED' | 'EXPIRED';

export interface HoldRemaining {
  remainingMs: number;
  level: HoldLevel;
  /** `mm:ss`, o `h:mm:ss` si pasa de una hora (remoto: 2 h). «00:00» al vencer. */
  label: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function holdRemaining(holdExpiresAt: string | null | undefined, now: Date = new Date()): HoldRemaining | null {
  if (!holdExpiresAt) return null;
  const end = new Date(holdExpiresAt).getTime();
  if (Number.isNaN(end)) return null;
  const remainingMs = Math.max(0, end - now.getTime());
  const totalSeconds = Math.floor(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const label = hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  if (remainingMs <= 0) return { remainingMs, level: 'EXPIRED', label };
  const remainingMinutes = remainingMs / 60000;
  const level: HoldLevel =
    remainingMinutes < HOLD_RED_BELOW_MINUTES ? 'RED' : remainingMinutes <= HOLD_AMBER_MAX_MINUTES ? 'AMBER' : 'GREEN';
  return { remainingMs, level, label };
}

/** El canal del bloqueo llega como «presencial»/«remoto» (o PRESENCIAL/VIRTUAL): solo el presencial se amplía. */
export function isPresencialHold(holdChannel: string | null | undefined): boolean {
  return (holdChannel ?? '').toUpperCase() === 'PRESENCIAL';
}

/** Minutos totales del bloqueo desde que se creó el borrador hasta su vencimiento actual. */
export function totalHoldMinutes(createdAt: string, holdExpiresAt: string): number {
  return (new Date(holdExpiresAt).getTime() - new Date(createdAt).getTime()) / 60000;
}

/** El tope de 60 min ya se alcanzó (con 1 s de tolerancia por redondeos del servidor). */
export function isHoldLimitReached(createdAt: string, holdExpiresAt: string): boolean {
  return totalHoldMinutes(createdAt, holdExpiresAt) >= HOLD_EXTEND_LIMIT_MINUTES - 1 / 60;
}

/** T5 - mensaje del 409 VEHICLE_HELD_BY_DRAFT: solo la hora (Lima), sin datos personales del otro borrador. */
export function heldByDraftMessage(heldUntil: string | null | undefined, formatTime: (value: string) => string): string {
  return heldUntil
    ? `Otro borrador tiene este vehículo hasta las ${formatTime(heldUntil)}. Espera a que venza o elige otro vehículo.`
    : 'Otro borrador tiene este vehículo reservado por unos minutos. Espera a que venza o elige otro vehículo.';
}
