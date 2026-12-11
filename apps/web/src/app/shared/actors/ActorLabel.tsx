import { resolveActorLines, type ActorLike } from './actor-display';
import styles from './ActorLabel.module.css';

export interface ActorLabelProps {
  /** Objeto estructurado (`registradoPor: { id, correo, nombre }`). */
  actor?: ActorLike | null;
  /** Correo electrónico del actor (prioritario en la primera línea). */
  email?: string | null;
  /** Nombre completo del actor (segunda línea tenue si es distinto del correo). */
  name?: string | null;
  /** Respaldo opcional si solo llegó un campo legado (nunca muestra UIDs crudos). */
  fallback?: string | null;
  /** Etiqueta cuando no hay correo ni nombre legible. */
  emptyLabel?: string;
  /** Resalta la línea principal en negrita (p. ej. en tarjetas o líneas de tiempo). */
  strong?: boolean;
  className?: string;
}

/**
 * Componente único compartido para mostrar al responsable de una acción:
 * - Primera línea: correo de la cuenta (si existe); si no, el nombre.
 * - Segunda línea (más tenue): nombre de la persona, solo si existe y es distinto del correo.
 * - Las celdas largas se ajustan con `overflow-wrap: anywhere` sin romper tablas ni vista móvil.
 */
export function ActorLabel({
  actor,
  email,
  name,
  fallback,
  emptyLabel = '—',
  strong = false,
  className,
}: ActorLabelProps) {
  const { primary, secondary } = resolveActorLines({ actor, email, name, fallback });

  if (!primary) {
    return (
      <span className={`${styles.missing}${className ? ` ${className}` : ''}`} data-testid="actor-label-empty">
        {emptyLabel}
      </span>
    );
  }

  return (
    <span className={`${styles.actor}${className ? ` ${className}` : ''}`} data-testid="actor-label">
      <span className={strong ? styles.primaryStrong : styles.primary} data-testid="actor-label-primary">
        {primary}
      </span>
      {secondary && (
        <span className={styles.secondary} data-testid="actor-label-secondary">
          {secondary}
        </span>
      )}
    </span>
  );
}
