import { useMemo, useState } from 'react';

interface Row {
  createdBy?: string | null;
  createdByName?: string | null;
}

export interface ResponsibleOption {
  id: string;
  name: string;
}

function mergeSeen(prev: Record<string, string>, rows: readonly Row[]): Record<string, string> {
  let next: Record<string, string> | null = null;
  for (const row of rows) {
    if (!row.createdBy) continue;
    const name = row.createdByName ?? prev[row.createdBy] ?? 'Sin registro';
    if ((next ?? prev)[row.createdBy] !== name) next = { ...(next ?? prev), [row.createdBy]: name };
  }
  return next ?? prev;
}

/**
 * Opciones del filtro «Responsable», derivadas de las filas ya cargadas. Se acumulan entre cargas para que, al
 * filtrar por una persona, las demás no desaparezcan de la lista. Las personas sin nombre se muestran como «Sin registro».
 */
export function useResponsibleOptions(rows: readonly Row[]): ResponsibleOption[] {
  const [seen, setSeen] = useState<Record<string, string>>(() => mergeSeen({}, rows));
  const [lastRows, setLastRows] = useState(rows);
  if (lastRows !== rows) {
    setLastRows(rows);
    setSeen((prev) => mergeSeen(prev, rows));
  }

  return useMemo(
    () =>
      Object.entries(seen)
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [seen],
  );
}
