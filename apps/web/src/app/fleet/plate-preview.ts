/**
 * Normaliza la placa al formato estándar peruano `XXX-000`:
 * - Pasa a mayúsculas y quita espacios / caracteres no alfanuméricos.
 * - Convierte la letra `O` en cero (`0`) en la parte numérica (últimos 3 caracteres).
 * - Inserta el guion tras los 3 primeros caracteres.
 */
export function normalizePlatePreview(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (clean.length <= 3) return clean;
  const prefix = clean.slice(0, 3);
  const suffix = clean.slice(3, 6).replace(/O/g, '0');
  return `${prefix}-${suffix}`;
}
