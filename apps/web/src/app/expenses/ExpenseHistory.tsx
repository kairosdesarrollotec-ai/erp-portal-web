import { formatLimaDateTime } from '../shared/lima-time';
import type { Expense } from './expenses-client';
import styles from './ExpenseDetailScreen.module.css';

const DEFAULT_ACTOR_LABEL = 'Personal autorizado';

function actorName(name?: string | null): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : DEFAULT_ACTOR_LABEL;
}

/**
 * Historial del gasto, armado con los campos de auditoría de la respuesta:
 * registro, última corrección de datos menores (version > 1) y anulación.
 * Muestra el nombre resuelto del actor (createdByName, updatedByName, voidedByName)
 * y si viene null, muestra «Personal autorizado» (sin ID visible).
 */
export function ExpenseHistory({ expense }: { expense: Expense }) {
  const entries = [
    {
      key: 'created',
      at: expense.createdAt,
      text: `Registrado por ${actorName(expense.createdByName)}`,
      uid: expense.createdBy,
    },
    ...(expense.version > 1 && expense.status !== 'VOIDED'
      ? [
          {
            key: 'updated',
            at: expense.updatedAt,
            text: `Datos corregidos por ${actorName(expense.updatedByName)}`,
            uid: expense.updatedBy ?? undefined,
          },
        ]
      : []),
    ...(expense.status === 'VOIDED'
      ? [
          {
            key: 'voided',
            at: expense.voidedAt ?? expense.updatedAt,
            text: `Anulado por ${actorName(expense.voidedByName)}${expense.voidReason ? ` — motivo: ${expense.voidReason}` : ''}`,
            uid: expense.voidedBy ?? undefined,
          },
        ]
      : []),
  ];
  return (
    <section aria-labelledby="expense-history-title" className={styles.card}>
      <h2 id="expense-history-title" className={styles.cardTitle}>Historial</h2>
      <ol className={styles.history}>
        {entries.map((entry) => (
          <li key={entry.key}>
            <span className={styles.historyAt}>{formatLimaDateTime(entry.at)}</span>{' '}
            <span title={entry.uid ? `ID: ${entry.uid}` : undefined}>{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
