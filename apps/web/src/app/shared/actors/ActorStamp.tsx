import { formatLimaDateTime } from '../lima-time';
import styles from './ActorStamp.module.css';

interface Props {
  /** Nombre de quien registró; null/undefined = no consta (datos anteriores al control de responsables). */
  name: string | null | undefined;
  /** Instante ISO del registro; se muestra en hora de Lima. */
  at: string | null | undefined;
}

/** «Registrado por» + fecha y hora (Lima). Sin nombre muestra «Sin registro»: nunca inventa un responsable. */
export function ActorStamp({ name, at }: Props) {
  return (
    <span className={styles.stamp} data-testid="actor-stamp">
      <span className={name ? styles.name : styles.missing}>{name || 'Sin registro'}</span>
      <span className={styles.time}>{formatLimaDateTime(at)}</span>
    </span>
  );
}
