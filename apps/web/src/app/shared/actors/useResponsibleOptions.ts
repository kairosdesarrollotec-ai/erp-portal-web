import { useMemo, useState } from 'react';
import { formatActorInline, resolveActorLines, type ActorLike } from './actor-display';

interface Row {
  createdBy?: string | null;
  createdByEmail?: string | null;
  createdByName?: string | null;
  registradoPor?: ActorLike | null;
}

export interface ResponsibleOption {
  id: string;
  name: string;
}

interface SeenActor {
  email: string | null;
  name: string | null;
}

function mergeSeen(prev: Record<string, SeenActor>, rows: readonly Row[]): Record<string, SeenActor> {
  let next: Record<string, SeenActor> | null = null;
  for (const row of rows) {
    const id = row.createdBy || row.registradoPor?.id || null;
    if (!id) continue;
    const resolved = resolveActorLines({
      actor: row.registradoPor,
      email: row.createdByEmail,
      name: row.createdByName,
    });
    const existing: SeenActor | undefined = (next ?? prev)[id];
    const email: string | null = resolved.email ?? existing?.email ?? null;
    const name: string | null = resolved.name ?? existing?.name ?? null;
    if (!existing || existing.email !== email || existing.name !== name) {
      next = { ...(next ?? prev), [id]: { email, name } };
    }
  }
  return next ?? prev;
}

/**
 * Opciones del filtro «Responsable», derivadas de las filas ya cargadas. Se acumulan entre cargas para que, al
 * filtrar por una persona, las demás no desaparezcan de la lista. Formatea como `correo · nombre` (o `correo` / `nombre`
 * / `Sin registro`), manteniendo el filtrado por `id`.
 */
export function useResponsibleOptions(rows: readonly Row[]): ResponsibleOption[] {
  const [seen, setSeen] = useState<Record<string, SeenActor>>(() => mergeSeen({}, rows));
  const [lastRows, setLastRows] = useState(rows);
  if (lastRows !== rows) {
    setLastRows(rows);
    setSeen((prev) => mergeSeen(prev, rows));
  }

  return useMemo(
    () =>
      Object.entries(seen)
        .map(([id, actor]) => ({
          id,
          name: formatActorInline({ email: actor.email, name: actor.name }, 'Sin registro'),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [seen],
  );
}
