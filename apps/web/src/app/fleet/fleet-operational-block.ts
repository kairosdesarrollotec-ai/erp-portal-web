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
