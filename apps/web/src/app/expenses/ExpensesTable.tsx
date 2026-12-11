import { Button } from '../../design-system';
import { formatLimaDate } from '../shared/lima-time';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { RegisteredByCells, RegisteredByHeaders, type WithRegisteredBy } from '../shared/actors/RegisteredByCells';
import { formatPen } from './expense-domain';
import { ExpenseStatusBadge } from './ExpenseStatusBadge';
import type { Expense } from './expenses-client';
import styles from './ExpensesTable.module.css';

interface Props {
  items: readonly Expense[];
  label: string;
  onOpen: (expense: Expense) => void;
  /** Oculta la columna Vehículo (p. ej. dentro de la ficha del propio vehículo). */
  hideVehicle?: boolean;
}

/**
 * Tabla (desktop) / tarjetas (móvil, vía CSS) de gastos. El anulado sigue visible, atenuado y tachado,
 * y no suma en los totales (BR-GAS-006). Compartida por GAS-01 y la pestaña Gastos del vehículo.
 */
export function ExpensesTable({ items, label, onOpen, hideVehicle = false }: Props) {
  const canViewActors = useCanViewActors();
  return (
    <div className={styles.tableWrapper}>
      <table className={styles.table} aria-label={label}>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Categoría</th>
            <th scope="col">Descripción</th>
            {!hideVehicle && <th scope="col">Vehículo</th>}
            <th scope="col" className={styles.amountCol}>Monto</th>
            <th scope="col">Estado</th>
            <RegisteredByHeaders visible={canViewActors} />
            <th scope="col"><span className={styles.srOnly}>Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const voided = item.status === 'VOIDED';
            return (
              <tr key={item.id} className={`${styles.row} ${voided ? styles.rowVoided : ''}`} onClick={() => onOpen(item)}>
                <td data-label="Fecha">{formatLimaDate(item.expenseDate)}</td>
                <td data-label="Categoría">{item.category?.name ?? '—'}</td>
                <td data-label="Descripción">{item.description}</td>
                {!hideVehicle && <td data-label="Vehículo">{item.vehiclePlate ?? '—'}</td>}
                <td data-label="Monto" className={`${styles.amountCol} ${voided ? styles.amountVoided : ''}`}>{formatPen(item.amount)}</td>
                <td data-label="Estado"><ExpenseStatusBadge status={item.status} /></td>
                <RegisteredByCells visible={canViewActors} item={item as typeof item & WithRegisteredBy} />
                <td data-label="Acciones" className={styles.actions}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    aria-label={`Abrir gasto ${item.description}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onOpen(item);
                    }}
                  >
                    Abrir
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
