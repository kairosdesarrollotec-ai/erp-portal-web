/**
 * Bloque F4 (15-dic-2026): utilidades de fecha/hora de la notaría. Todo se expresa en hora de Lima (America/Lima, UTC-5 sin horario de verano).
 */
import type { NotaryEvaluationResponse, NotaryScheduleWindow } from './rentals-client-types';

export const LIMA_TIMEZONE = 'America/Lima';
const LIMA_OFFSET = '-05:00';
const WEEKDAY_LABELS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const WEEKDAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function limaParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

/** Fecha/hora en formato de <input type="datetime-local"> (YYYY-MM-DDTHH:mm) vista en Lima. */
export function toLimaLocalInput(date: Date): string {
  const p = limaParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Convierte lo digitado en el campo (hora de Lima) a ISO-8601 con offset explícito. null si no es válido. */
export function limaLocalInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const iso = `${value}:00${LIMA_OFFSET}`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

/** Texto legible de una ventana por día: «Lun–Vie 08:30–13:00 y 15:00–19:00 · Sáb 09:00–13:00». */
export function describeScheduleWindows(windows: NotaryScheduleWindow[]): string[] {
  const byDay = new Map<number, string[]>();
  for (const w of [...windows].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))) {
    const list = byDay.get(w.dayOfWeek) ?? [];
    list.push(`${w.startTime}–${w.endTime}`);
    byDay.set(w.dayOfWeek, list);
  }
  // Agrupa días consecutivos con las mismas ventanas (lunes a viernes).
  const groups: { days: number[]; text: string }[] = [];
  for (const [day, ranges] of [...byDay.entries()].sort((a, b) => a[0] - b[0])) {
    const text = ranges.join(' y ');
    const last = groups[groups.length - 1];
    if (last && last.text === text && last.days[last.days.length - 1] === day - 1) last.days.push(day);
    else groups.push({ days: [day], text });
  }
  return groups.map((g) => {
    const first = WEEKDAY_SHORT[g.days[0]];
    const last = WEEKDAY_SHORT[g.days[g.days.length - 1]];
    return `${g.days.length > 1 ? `${first}–${last}` : first} ${g.text}`;
  });
}

export function weekdayLabel(day: number): string {
  return WEEKDAY_LABELS[day] ?? '';
}

/**
 * Bloque F3/F4: una evaluación que pasó por la política v3 con DOUBLE_DEPOSIT exige autorización de Gerencia
 * (las anteriores avanzaban solas y no se reabren).
 */
export function isDoubleDepositPendingApproval(
  evaluation: Pick<NotaryEvaluationResponse, 'result' | 'policyVersion'> | null | undefined,
): boolean {
  return evaluation?.result === 'DOUBLE_DEPOSIT' && (evaluation.policyVersion ?? 0) >= 3;
}

/** Minutos de aviso antes del cierre de la notaría (pedido de Fiorella, 15-dic-2026). */
export const NOTARY_CLOSING_WARNING_MINUTES = 20;

/**
 * Minutos que faltan para que cierre la ventana de atención en la que está `now` (hora de Lima),
 * solo si faltan más de 0 y como máximo `NOTARY_CLOSING_WARNING_MINUTES`. null si no corresponde avisar.
 * No conoce feriados: el aviso solo es informativo, la evaluación del horario la hace el API.
 */
export function minutesUntilNotaryCloses(
  windows: NotaryScheduleWindow[],
  now: Date,
  warningMinutes: number = NOTARY_CLOSING_WARNING_MINUTES,
): number | null {
  const p = limaParts(now);
  const weekday = new Date(`${p.year}-${p.month}-${p.day}T12:00:00${LIMA_OFFSET}`).getUTCDay();
  const nowMinutes = Number(p.hour) * 60 + Number(p.minute);
  for (const w of windows) {
    if (w.dayOfWeek !== weekday) continue;
    const [sh, sm] = w.startTime.split(':').map(Number);
    const [eh, em] = w.endTime.split(':').map(Number);
    const start = sh * 60 + sm;
    const end = eh * 60 + em;
    if (nowMinutes >= start && nowMinutes < end) {
      const left = end - nowMinutes;
      return left <= warningMinutes ? left : null;
    }
  }
  return null;
}
