import { formatLimaDateTime } from '../shared/lima-time';
import { ActorLabel } from '../shared/actors/ActorLabel';
import type { Expense } from './expenses-client';
import styles from './ExpenseDetailScreen.module.css';

const DEFAULT_ACTOR_LABEL = 'Personal autorizado';

/**
 * Historial del gasto, armado con los campos de auditoría de la respuesta:
 * registro, última corrección de datos menores (version > 1) y anulación.
 * Muestra correo (línea 1) y nombre (línea 2) mediante ActorLabel; si no hay datos, «Personal autorizado».
 */
export function ExpenseHistory({ expense }: { expense: Expense }) {
  const entries = [
    {
      key: 'created',
      at: expense.createdAt,
      prefix: 'Registrado por ',
      email: expense.createdByEmail ?? expense.registradoPor?.correo,
      name: expense.createdByName ?? expense.registradoPor?.nombre,
      suffix: '',
    },
    ...(expense.version > 1 && expense.status !== 'VOIDED'
      ? [
          {
            key: 'updated',
            at: expense.updatedAt,
            prefix: 'Datos corregidos por ',
            email: expense.updatedByEmail,
            name: expense.updatedByName,
            suffix: '',
          },
        ]
      : []),
    ...(expense.status === 'VOIDED'
      ? [
          {
            key: 'voided',
            at: expense.voidedAt ?? expense.updatedAt,
            prefix: 'Anulado por ',
            email: expense.voidedByEmail,
            name: expense.voidedByName,
            suffix: expense.voidReason ? ` — motivo: ${expense.voidReason}` : '',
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
            <span>
              {entry.prefix}
              <ActorLabel email={entry.email} name={entry.name} emptyLabel={DEFAULT_ACTOR_LABEL} />
              {entry.suffix}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
