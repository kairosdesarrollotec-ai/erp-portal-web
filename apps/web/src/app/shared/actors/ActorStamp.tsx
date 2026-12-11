import { formatLimaDateTime } from '../lima-time';
import styles from './ActorStamp.module.css';

interface Props {
  /** Nombre de quien registró; null/undefined = no consta (muestra «—», nunca «Sin registro»). */
  name: string | null | undefined;
  /** Objeto estructurado H-N21 (`registradoPor: { id, nombre }`), prioritario sobre `name`. */
  actor?: { id: string; nombre: string } | null;
  /** Instante ISO del registro; se muestra en hora de Lima (dd/mm/aaaa hh:mm). */
  at: string | null | undefined;
}

/** «Registrado por» + fecha y hora (Lima). Sin nombre muestra «—»: nunca inventa un responsable. */
export function ActorStamp({ name, actor, at }: Props) {
  const displayName = actor?.nombre?.trim() || name?.trim() || null;
  return (
    <span className={styles.stamp} data-testid="actor-stamp">
      <span className={displayName ? styles.name : styles.missing}>{displayName || '—'}</span>
      <span className={styles.time}>{at ? formatLimaDateTime(at) : '—'}</span>
    </span>
  );
}
