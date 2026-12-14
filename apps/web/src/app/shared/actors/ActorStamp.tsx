import { formatLimaDateTime } from '../lima-time';
import { type ActorLike } from './actor-display';
import { ActorLabel } from './ActorLabel';
import styles from './ActorStamp.module.css';

interface Props {
  /** Nombre de quien registró; null/undefined = no consta (muestra «—», nunca «Sin registro»). */
  name?: string | null;
  /** Correo electrónico de quien registró (prioritario en la primera línea). */
  email?: string | null;
  /** Objeto estructurado H-N21 (`registradoPor: { id, correo?, nombre }`), prioritario sobre `name`. */
  actor?: ActorLike | null;
  /** Instante ISO del registro; se muestra en hora de Lima (dd/mm/aaaa hh:mm). */
  at: string | null | undefined;
}

/** «Registrado por» (correo + nombre) + fecha y hora (Lima). Sin datos muestra «—»: nunca inventa un responsable. */
export function ActorStamp({ name, email, actor, at }: Props) {
  return (
    <span className={styles.stamp} data-testid="actor-stamp">
      <ActorLabel actor={actor} email={email} name={name} strong emptyLabel="—" />
      <span className={styles.time}>{at ? formatLimaDateTime(at) : '—'}</span>
    </span>
  );
}
