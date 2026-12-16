const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Formatea una fecha como `YYYY-MM-DD` usando la hora local del navegador (no UTC). */
export function toLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Construye el `inquiryDate` ISO para el registro rápido:
 * - Si el día elegido coincide con hoy en hora local (o está vacío), devuelve `undefined`
 *   para que el API registre la hora real del servidor.
 * - Si es un día anterior, devuelve las 12:00 hora local de ese día en ISO.
 */
export function buildInquiryDatePayload(selectedDay: string, now: Date = new Date()): string | undefined {
  if (!selectedDay || selectedDay === toLocalDateString(now)) {
    return undefined;
  }
  const match = DATE_ONLY_RE.exec(selectedDay);
  if (!match) return undefined;
  const [, yearStr, monthStr, dayStr] = match;
  const localNoon = new Date(Number(yearStr), Number(monthStr) - 1, Number(dayStr), 12, 0, 0, 0);
  if (Number.isNaN(localNoon.getTime())) return undefined;
  return localNoon.toISOString();
}
