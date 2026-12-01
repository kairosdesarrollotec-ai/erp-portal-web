import { URGENCY_LABELS, type UrgencyLevel } from './urgency';
import styles from './UrgencyBadge.module.css';

/** Etiqueta de texto de urgencia: el color nunca va solo (accesibilidad). */
export function UrgencyBadge({ level }: { level: UrgencyLevel | null }) {
  if (!level) return null;
  return (
    <span className={`${styles.badge} ${level === 'OVERDUE' ? styles.overdue : styles.soon}`} data-testid="urgency-badge">
      {URGENCY_LABELS[level]}
    </span>
  );
}
