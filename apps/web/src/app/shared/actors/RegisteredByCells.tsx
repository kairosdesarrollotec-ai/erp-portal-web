import { formatLimaDateTime } from '../lima-time';
import { ActorLabel } from './ActorLabel';

export interface RegisteredByActor {
  id: string;
  correo?: string | null;
  nombre: string;
}

export interface WithRegisteredBy {
  registradoPor?: RegisteredByActor | null;
  registradoEn?: string | null;
  createdByEmail?: string | null;
  createdByName?: string | null;
  createdAt?: string | null;
  registeredAt?: string | null;
}

function resolveRegisteredAt(item: WithRegisteredBy): string | null {
  return item.registradoEn ?? item.createdAt ?? item.registeredAt ?? null;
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
 * Muestra correo (línea 1) y nombre (línea 2) mediante ActorLabel; si no hay dato muestra `emptyLabel`.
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
  const at = resolveRegisteredAt(item);
  return (
    <>
      <td data-label="Registrado por" data-testid="registered-by-cell">
        <ActorLabel
          actor={item.registradoPor}
          email={item.createdByEmail}
          name={item.createdByName}
          emptyLabel={emptyLabel}
        />
      </td>
      <td data-label="Fecha y hora" data-testid="registered-at-cell">
        {at ? formatLimaDateTime(at) : '—'}
      </td>
    </>
  );
}
