import { Receipt } from 'lucide-react';
import { EmptyState, StatusBadge } from '../../design-system';
import { CATEGORY_GROUP_LABELS, formatPen } from '../expenses/expense-domain';
import type { components } from '../../api/reporting.generated';
import styles from './FinancialExpensesBlock.module.css';

type ExpensesBlock = components['schemas']['FinancialExpensesBlock'];

/**
 * REP-01 financiero - «Gastos del periodo» (total, por categoría y por vehículo; los anulados no suman)
 * e «Ingresos menos gastos» marcado como REFERENCIAL (BR-GAS-009/010). Los ingresos son los de alquileres
 * cerrados que ya muestra el informe; las garantías en custodia no cuentan como ingreso.
 */
export function FinancialExpensesBlock({ expenses }: { expenses: ExpensesBlock }) {
  const empty = expenses.byCategory.length === 0 && expenses.byVehicle.length === 0 && expenses.totalExpenses === 0;

  return (
    <section className={styles.block} aria-labelledby="fin-expenses-title">
      <h3 id="fin-expenses-title" className={styles.title}>Gastos del periodo</h3>

      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>Total de gastos (sin anulados)</p>
          <p className={styles.kpiValue} data-testid="fin-total-expenses">{formatPen(expenses.totalExpenses)}</p>
        </div>
        <div className={styles.kpi}>
          <p className={styles.kpiLabel}>
            Ingresos menos gastos <StatusBadge status="warning" label="Referencial" />
          </p>
          <p className={styles.kpiValue} data-testid="fin-net-income">{formatPen(expenses.netIncomeReferential)}</p>
          <p className={styles.kpiHint}>Ingresos de alquileres cerrados menos gastos vigentes. Las garantías en custodia no se cuentan como ingreso.</p>
        </div>
      </div>

      {empty ? (
        <EmptyState icon={<Receipt size={28} />} title="Sin gastos en el periodo" description="No hay gastos vigentes registrados en el rango seleccionado." />
      ) : (
        <div className={styles.tables}>
          <div className={styles.tableWrapper}>
            <table className={styles.table} aria-label="Gastos por categoría">
              <thead>
                <tr>
                  <th scope="col">Categoría</th>
                  <th scope="col" className={styles.num}>Gastos</th>
                  <th scope="col" className={styles.num}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {expenses.byCategory.map((c) => (
                  <tr key={c.categoryId}>
                    <td>{c.categoryName} <span className={styles.group}>{CATEGORY_GROUP_LABELS[c.group]}</span></td>
                    <td className={styles.num}>{c.count}</td>
                    <td className={styles.num}>{formatPen(c.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.tableWrapper}>
            <table className={styles.table} aria-label="Gastos por vehículo">
              <thead>
                <tr>
                  <th scope="col">Vehículo</th>
                  <th scope="col" className={styles.num}>Gastos</th>
                  <th scope="col" className={styles.num}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {expenses.byVehicle.length === 0 ? (
                  <tr><td colSpan={3} className={styles.muted}>Ningún gasto del periodo está asociado a un vehículo.</td></tr>
                ) : (
                  expenses.byVehicle.map((v) => (
                    <tr key={v.vehicleId}>
                      <td>{v.vehiclePlate}</td>
                      <td className={styles.num}>{v.count}</td>
                      <td className={styles.num}>{formatPen(v.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
