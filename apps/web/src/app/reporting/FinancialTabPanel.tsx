import { LoadingState } from '../../design-system';
import type { components } from '../../api/reporting.generated';
import { FinancialExpensesBlock } from './FinancialExpensesBlock';
import styles from './ReportsDashboardScreen.module.css';

type FinancialKpis = components['schemas']['FinancialKpisResponse']['kpis'];
type FinancialVehicleItem = components['schemas']['FinancialVehicleBreakdownItem'];

interface Props {
  canFinancial: boolean;
  /** Fase 2 Ítem A: solo quien posee EXPENSE.READ además de REPORT.READ_FINANCIAL ve el bloque de gastos (incluida Planilla). */
  canReadExpenses?: boolean;
  isPending: boolean;
  isError: boolean;
  /** Mensaje específico (p. ej. error de fechas del backend); si falta se usa el texto genérico. */
  errorMessage?: string | null;
  finKpis: FinancialKpis | undefined;
  /** Fase 2 Ítem C: cruce por vehículo de ingresos desglosados y gastos. */
  byVehicle?: FinancialVehicleItem[];
  /** Bloque de gastos del periodo (BR-GAS-009/010); ausente si el usuario no tiene EXPENSE.READ o en respuestas antiguas. */
  expenses?: components['schemas']['FinancialExpensesBlock'];
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN', minimumFractionDigits: 2 }).format(value);
}

export function FinancialTabPanel({
  canFinancial,
  canReadExpenses = true,
  isPending,
  isError,
  errorMessage,
  finKpis,
  byVehicle,
  expenses,
}: Props) {
  if (!canFinancial) {
    return (
      <div className={styles.accessDenied} role="status">
        <p className={styles.accessDeniedTitle}>Sin acceso al reporte financiero</p>
        <p className={styles.accessDeniedBody}>
          Necesitas el permiso REPORT.READ_FINANCIAL para ver esta información.
        </p>
      </div>
    );
  }

  if (isPending) return <LoadingState message="Cargando KPIs financieros…" />;
  if (isError) return <p className={styles.statusText} role="alert">{errorMessage ?? 'No pudimos cargar los KPIs financieros. Intenta ajustar el rango de fechas.'}</p>;
  if (!finKpis) return null;

  return (
    <>
    <div className={styles.financialGrid} aria-label="KPIs financieros">
      <div className={styles.kpiCard}>
        <div className={styles.kpiCardHead}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="1" x2="12" y2="23" /><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>
          </span>
          <span className={styles.kpiLabel}>Total facturable/devengado</span>
        </div>
        <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`} style={{ fontSize: '1.375rem' }}>{formatMoney(finKpis.rentalRevenue)}</p>
        {finKpis.revenueBreakdown && (
          <ul className={styles.breakdownList} aria-label="Desglose de ingresos del alquiler">
            <li className={styles.breakdownItem}>
              <span>Tarifa de plan:</span>
              <strong>{formatMoney(finKpis.revenueBreakdown.planTariffAmount)}</strong>
            </li>
            <li className={styles.breakdownItem}>
              <span>Cargo por mora:</span>
              <strong>{formatMoney(finKpis.revenueBreakdown.lateFeeAmount)}</strong>
            </li>
            <li className={styles.breakdownItem}>
              <span>Combustible:</span>
              <strong>{formatMoney(finKpis.revenueBreakdown.fuelPenaltyAmount)}</strong>
            </li>
            <li className={styles.breakdownItem}>
              <span>Paralización:</span>
              <strong>{formatMoney(finKpis.revenueBreakdown.immobilizationAmount)}</strong>
            </li>
            <li className={styles.breakdownItem}>
              <span>Aeropuertos:</span>
              <strong>{formatMoney(finKpis.revenueBreakdown.airportServiceAmount)}</strong>
            </li>
          </ul>
        )}
        {Boolean(finKpis.revenueBreakdown?.closedRentalsWithoutCloseDateCount) && (
          <p className={styles.breakdownWarning} role="note">
            * {finKpis.revenueBreakdown?.closedRentalsWithoutCloseDateCount} alquileres cerrados sin fecha de cierre real no incluidos.
          </p>
        )}
      </div>

      <div className={styles.kpiCard}>
        <div className={styles.kpiCardHead}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>
          </span>
          <span className={styles.kpiLabel}>Garantías en custodia</span>
        </div>
        <p className={styles.financialValue}>{formatMoney(finKpis.depositsHeld)}</p>
      </div>

      <div className={styles.kpiCard}>
        <div className={styles.kpiCardHead}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconTeal}`} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 14 4 9 9 4" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></svg>
          </span>
          <span className={styles.kpiLabel}>Garantías devueltas</span>
        </div>
        <p className={styles.financialValue}>{formatMoney(finKpis.depositsReturned)}</p>
      </div>

      <div className={styles.kpiCard}>
        <div className={styles.kpiCardHead}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconRed}`} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
          </span>
          <span className={styles.kpiLabel}>Garantías retenidas</span>
        </div>
        <p className={styles.financialValue}>{formatMoney(finKpis.depositsRetained)}</p>
      </div>

      <div className={styles.kpiCard}>
        <div className={styles.kpiCardHead}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconAmber}`} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
          </span>
          <span className={styles.kpiLabel}>Parcialmente retenidas</span>
        </div>
        <p className={styles.financialValue}>{formatMoney(finKpis.depositsPartiallyRetained)}</p>
      </div>

      <div className={styles.kpiCard}>
        <div className={styles.kpiCardHead}>
          <span className={`${styles.kpiIcon} ${styles.kpiIconOrange}`} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
          </span>
          <span className={styles.kpiLabel}>Neto retenido</span>
        </div>
        <p className={`${styles.financialValue} ${styles.kpiValueOrange}`}>{formatMoney(finKpis.netDepositsRetained)}</p>
      </div>
    </div>

    {byVehicle && byVehicle.length > 0 && (
      <section className={styles.tableSection} aria-label="Ingresos y gastos por vehículo">
        <div className={styles.tableHeader}>
          <h3 className={styles.tableTitle}>Ingresos y gastos por vehículo</h3>
        </div>
        <div className={styles.tableContainer}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Vehículo</th>
                <th className={styles.num}>Tarifa plan</th>
                <th className={styles.num}>Mora</th>
                <th className={styles.num}>Combustible</th>
                <th className={styles.num}>Paralización</th>
                <th className={styles.num}>Aeropuerto</th>
                <th className={styles.num}>Subtotal alquiler</th>
                <th className={styles.num}>Garantía retenida</th>
                {canReadExpenses && <th className={styles.num}>Gastos</th>}
                {canReadExpenses && <th className={styles.num}>Resultado neto</th>}
              </tr>
            </thead>
            <tbody>
              {byVehicle.map((v) => (
                <tr key={v.vehicleId}>
                  <td>
                    <strong>{v.vehiclePlate}</strong> {v.vehicleModel ? `(${v.vehicleModel})` : ''}
                  </td>
                  <td className={styles.num}>{formatMoney(v.planTariffAmount)}</td>
                  <td className={styles.num}>{formatMoney(v.lateFeeAmount)}</td>
                  <td className={styles.num}>{formatMoney(v.fuelPenaltyAmount)}</td>
                  <td className={styles.num}>{formatMoney(v.immobilizationAmount)}</td>
                  <td className={styles.num}>{formatMoney(v.airportServiceAmount)}</td>
                  <td className={`${styles.num} ${styles.positive}`}>{formatMoney(v.rentalRevenue)}</td>
                  <td className={styles.num}>{formatMoney(v.retainedDeposits)}</td>
                  {canReadExpenses && (
                    <td className={styles.num}>
                      {v.expensesAmount !== undefined ? formatMoney(v.expensesAmount) : '—'}
                    </td>
                  )}
                  {canReadExpenses && (
                    <td
                      className={`${styles.num} ${
                        (v.netResultReferential ?? 0) >= 0 ? styles.positive : styles.negative
                      }`}
                    >
                      {v.netResultReferential !== undefined ? formatMoney(v.netResultReferential) : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )}

    {canReadExpenses && expenses && <FinancialExpensesBlock expenses={expenses} />}
    </>
  );
}
