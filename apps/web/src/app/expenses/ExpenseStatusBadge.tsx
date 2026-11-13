import { StatusBadge } from '../../design-system';
import { EXPENSE_STATUS_LABELS, type ExpenseStatus } from './expense-domain';

/** Estado del gasto con las primitivas del sistema de diseño: vigente = éxito, anulado = neutro. */
export function ExpenseStatusBadge({ status }: { status: ExpenseStatus }) {
  return <StatusBadge status={status === 'ACTIVE' ? 'success' : 'neutral'} label={EXPENSE_STATUS_LABELS[status]} />;
}
