import React from 'react';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  /** Icono representativo (generalmente de lucide-react) */
  icon?: React.ReactNode;
  /** Título principal del estado vacío */
  title: string;
  /** Descripción o mensaje orientativo */
  description?: string;
  /** Acción principal (ej. botón para crear o restablecer filtros) */
  action?: React.ReactNode;
  /** Acción secundaria opcional */
  secondaryAction?: React.ReactNode;
  /** Clase CSS adicional para el contenedor */
  className?: string;
  /** Identificador de test para pruebas automatizadas */
  'data-testid'?: string;
}

/**
 * EmptyState — componente oficial del Design System KAIROS ERP.
 * Presenta una interfaz visual centrada y profesional con tarjeta,
 * iconografía, jerarquía tipográfica y llamadas a la acción.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  'data-testid': testId,
}: EmptyStateProps) {
  const containerClasses = [styles.card, className].filter(Boolean).join(' ');

  return (
    <section className={containerClasses} data-testid={testId} aria-label={title}>
      {icon && (
        <div className={styles.iconWrapper} aria-hidden="true">
          {icon}
        </div>
      )}
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.description}>{description}</p>}
      {(action || secondaryAction) && (
        <div className={styles.actions}>
          {action}
          {secondaryAction}
        </div>
      )}
    </section>
  );
}
