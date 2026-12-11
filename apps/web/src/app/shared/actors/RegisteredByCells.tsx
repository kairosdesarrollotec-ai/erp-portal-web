import { formatLimaDateTime } from '../lima-time';

export interface RegisteredByActor {
  id: string;
  nombre: string;
}

export interface WithRegisteredBy {
  registradoPor?: RegisteredByActor | null;
  registradoEn?: string | null;
  createdByName?: string | null;
  createdAt?: string | null;
  registeredAt?: string | null;
}

function resolveRegisteredByDisplay(item: WithRegisteredBy): {
  name: string | null;
  at: string | null;
} {
  const rawName = item.registradoPor?.nombre?.trim() || item.createdByName?.trim() || null;
  const rawAt = item.registradoEn ?? item.createdAt ?? item.registeredAt ?? null;
  return { name: rawName, at: rawAt };
}

/**
 * H-N21 (10-dic-2026): encabezados compartidos «Registrado por» y «Fecha y hora»,
 * visibles únicamente para roles con permiso AUDIT.VIEW_ACTORS (Gerencia y Administrador de plataforma).
 */
export function RegisteredByHeaders({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <>
      <th scope="col">Registrado por</th>
      <th scope="col">Fecha y hora</th>
    </>
  );
}

/**
 * H-N21 (10-dic-2026): celdas compartidas «Registrado por» y «Fecha y hora» (dd/mm/aaaa hh:mm, hora de Lima).
 * Si no hay dato muestra «—» (nunca «Sin registro» ni UIDs crudos).
 */
export function RegisteredByCells({
  visible,
  item,
  emptyLabel = '—',
}: {
  visible: boolean;
  item: WithRegisteredBy;
  /** C3 (10-dic-2026): etiqueta cuando no consta actor histórico (default '—'; p. ej. 'Sin registro' en Clientes). */
  emptyLabel?: string;
}) {
  if (!visible) return null;
  const { name, at } = resolveRegisteredByDisplay(item);
  return (
    <>
      <td data-label="Registrado por" data-testid="registered-by-cell">
        {name || emptyLabel}
      </td>
      <td data-label="Fecha y hora" data-testid="registered-at-cell">
        {at ? formatLimaDateTime(at) : '—'}
      </td>
    </>
  );
}
