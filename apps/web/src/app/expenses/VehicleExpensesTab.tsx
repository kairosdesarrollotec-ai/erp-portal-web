import { useNavigate } from 'react-router-dom';
import { Plus, Receipt } from 'lucide-react';
import { Button, EmptyState, LoadingState } from '../../design-system';
import { useExpensesQuery } from './expense-queries';
import { useExpensePermissions } from './expense-permissions';
import { ExpensesTable } from './ExpensesTable';
import { formatPen } from './expense-domain';
import type { Expense } from './expenses-client';
import styles from './VehicleExpensesTab.module.css';

const TAB_LIMIT = 50;

interface Props {
  vehicleId: string;
  vehiclePlate: string;
  context: { companyId: string; companyName?: string; branchId: string; branchName?: string };
}

/** Pestaña «Gastos» de la ficha del vehículo (/flota/:id): lista y total (sin anulados) del vehículo. Requiere EXPENSE.READ. */
export function VehicleExpensesTab({ vehicleId, vehiclePlate, context }: Props) {
  const navigate = useNavigate();
  const { canCreate } = useExpensePermissions();
  const query = useExpensesQuery(context, { vehicleId, limit: TAB_LIMIT });
  const data = query.data;
  const open = (expense: Expense) => navigate(`/gastos/${expense.id}`, { state: context });

  return (
    <section className={styles.panel} role="tabpanel" id="vehicle-panel-gastos" aria-labelledby="vehicle-tab-gastos">
      {query.isLoading && <LoadingState message="Cargando gastos del vehículo…" />}
      {query.isError && (
        <div role="alert">
          <p className={styles.status}>No pudimos cargar los gastos de este vehículo.</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => void query.refetch()}>Reintentar</Button>
        </div>
      )}
      {data && (
        <>
          <div className={styles.summary}>
            <div>
              <p className={styles.label}>Gastos del vehículo (sin anulados)</p>
              <p className={styles.value} data-testid="vehicle-expenses-total">{formatPen(data.totalActiveAmount)}</p>
            </div>
            {canCreate && (
              <Button type="button" variant="primary" size="sm" onClick={() => navigate('/gastos/nuevo', { state: context })}>
                <Plus size={16} aria-hidden="true" />
                Registrar gasto
              </Button>
            )}
          </div>
          {data.items.length === 0 ? (
            <EmptyState icon={<Receipt size={28} />} title="Sin gastos registrados" description={`El vehículo ${vehiclePlate} todavía no tiene gastos registrados.`} />
          ) : (
            <>
              <ExpensesTable items={data.items} label={`Gastos del vehículo ${vehiclePlate}`} onOpen={open} hideVehicle />
              {data.total > data.items.length && (
                <p className={styles.status}>Mostrando {data.items.length} de {data.total} gastos. Usa la bandeja de Gastos con el filtro de vehículo para ver todos.</p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
