import { EXPENSE_STATUS_LABELS, type ExpenseStatus } from './expense-domain';
import type { ExpenseFilters as Filters } from './useExpensesList';
import type { ExpenseCategory } from './expenses-client';
import type { VehicleOption } from './useVehicleOptions';
import styles from './ExpensesListScreen.module.css';

interface Props {
  filters: Filters;
  categories: readonly ExpenseCategory[];
  vehicles: readonly VehicleOption[];
  rangeInvalid: boolean;
  onChange: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
}

/** Filtros de GAS-01: fechas (días de Lima), categoría, vehículo y estado. */
export function ExpenseFilters({ filters, categories, vehicles, rangeInvalid, onChange }: Props) {
  return (
    <div className={styles.filters} role="group" aria-label="Filtros de gastos">
      <label className={styles.filter}>
        Desde
        <input type="date" className={styles.select} value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(e) => onChange('dateFrom', e.target.value)} />
      </label>
      <label className={styles.filter}>
        Hasta
        <input type="date" className={styles.select} value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(e) => onChange('dateTo', e.target.value)} />
      </label>
      <label className={styles.filter}>
        Categoría
        <select className={styles.select} value={filters.categoryId} onChange={(e) => onChange('categoryId', e.target.value)}>
          <option value="">Todas las categorías</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.active ? c.name : `${c.name} (inactiva)`}</option>
          ))}
        </select>
      </label>
      <label className={styles.filter}>
        Vehículo
        <select className={styles.select} value={filters.vehicleId} onChange={(e) => onChange('vehicleId', e.target.value)}>
          <option value="">Todos los vehículos</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>{v.label}</option>
          ))}
        </select>
      </label>
      <label className={styles.filter}>
        Estado
        <select className={styles.select} value={filters.status} onChange={(e) => onChange('status', e.target.value as ExpenseStatus | '')}>
          <option value="">Todos los estados</option>
          {(Object.keys(EXPENSE_STATUS_LABELS) as ExpenseStatus[]).map((s) => (
            <option key={s} value={s}>{EXPENSE_STATUS_LABELS[s]}</option>
          ))}
        </select>
      </label>
      {rangeInvalid && (
        <p className={styles.rangeError} role="alert">La fecha «Desde» debe ser anterior o igual a «Hasta».</p>
      )}
    </div>
  );
}
