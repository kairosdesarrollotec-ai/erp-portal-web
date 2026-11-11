import { formatLimaDateTime } from '../shared/lima-time';
import type { Expense } from './expenses-client';
import styles from './ExpenseDetailScreen.module.css';

const short = (id: string | null | undefined) => (id ? id.slice(0, 8) : '—');

/**
 * Historial del gasto, armado con los campos de auditoría de la respuesta (el contrato 0.2.1 no expone un
 * endpoint de eventos): registro, última corrección de datos menores (version > 1) y anulación.
 */
export function ExpenseHistory({ expense }: { expense: Expense }) {
  const entries = [
    { key: 'created', at: expense.createdAt, text: `Registrado por ${short(expense.createdBy)}` },
    ...(expense.version > 1 && expense.updatedBy && expense.status !== 'VOIDED'
      ? [{ key: 'updated', at: expense.updatedAt, text: `Datos corregidos por ${short(expense.updatedBy)}` }]
      : []),
    ...(expense.status === 'VOIDED'
      ? [{ key: 'voided', at: expense.voidedAt ?? expense.updatedAt, text: `Anulado por ${short(expense.voidedBy)}${expense.voidReason ? ` — motivo: ${expense.voidReason}` : ''}` }]
      : []),
  ];
  return (
    <section aria-labelledby="expense-history-title" className={styles.card}>
      <h2 id="expense-history-title" className={styles.cardTitle}>Historial</h2>
      <ol className={styles.history}>
        {entries.map((entry) => (
          <li key={entry.key}>
            <span className={styles.historyAt}>{formatLimaDateTime(entry.at)}</span> {entry.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
