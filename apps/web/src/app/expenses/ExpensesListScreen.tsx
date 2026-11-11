import { useNavigate } from 'react-router-dom';
import { Plus, Receipt, Tags } from 'lucide-react';
import { AppHeader } from '../shared/AppHeader';
import { Button, EmptyState, LoadingState } from '../../design-system';
import { useExpensesList } from './useExpensesList';
import { useExpensePermissions } from './expense-permissions';
import { useExpenseCategoriesQuery } from './expense-queries';
import { useVehicleOptions } from './useVehicleOptions';
import { ExpenseFilters } from './ExpenseFilters';
import { ExpensesTable } from './ExpensesTable';
import { formatPen } from './expense-domain';
import type { Expense } from './expenses-client';
import styles from './ExpensesListScreen.module.css';

/**
 * GAS-01 - Bandeja de gastos (/gastos). Fuente: especificación duodécima tanda §1.5 + expenses.yaml 0.2.1.
 * Filtros por fechas, categoría, vehículo y estado; total del periodo SIN anulados (BR-GAS-006);
 * «Registrar gasto» solo con EXPENSE.CREATE. Estados LOADING / READY / EMPTY / error / acceso restringido.
 */
export function ExpensesListScreen() {
  const navigate = useNavigate();
  const { canCreate } = useExpensePermissions();
  const list = useExpensesList();
  const { context } = list;
  const categories = useExpenseCategoriesQuery(context?.companyId);
  const vehicles = useVehicleOptions(context);

  const hasFilters = Boolean(list.filters.categoryId || list.filters.vehicleId || list.filters.status);

  function open(expense: Expense) {
    navigate(`/gastos/${expense.id}`, { state: context ?? undefined });
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Gastos" />
      <div className={styles.content}>
        <div className={styles.toolbar}>
          <ExpenseFilters
            filters={list.filters}
            categories={categories.data ?? []}
            vehicles={vehicles.data ?? []}
            rangeInvalid={list.rangeInvalid}
            onChange={list.setFilter}
          />
          <div className={styles.toolbarActions}>
            <Button type="button" variant="secondary" onClick={() => navigate('/gastos/categorias', { state: context ?? undefined })}>
              <Tags size={16} aria-hidden="true" />
              Categorías
            </Button>
            {canCreate && (
              <Button type="button" variant="primary" onClick={() => navigate('/gastos/nuevo', { state: context ?? undefined })}>
                <Plus size={16} aria-hidden="true" />
                Registrar gasto
              </Button>
            )}
          </div>
        </div>

        {(list.state === 'READY' || list.state === 'EMPTY') && !list.rangeInvalid && (
          <section className={styles.summary} aria-label="Resumen del periodo">
            <p className={styles.summaryLabel}>Total del periodo (sin anulados)</p>
            <p className={styles.summaryValue} data-testid="expenses-total">{formatPen(list.totalActiveAmount)}</p>
            <p className={styles.summaryMeta}>{list.total} {list.total === 1 ? 'gasto' : 'gastos'} en el periodo</p>
          </section>
        )}

        {list.state === 'LOADING' && <LoadingState message="Cargando gastos…" />}

        {list.state === 'FORBIDDEN' && (
          <p className={styles.statusText} role="alert">No tienes permiso para ver los gastos de esta empresa y sede.</p>
        )}

        {list.state === 'RECOVERABLE_ERROR' && (
          <div role="alert">
            <p className={styles.statusText}>No pudimos cargar la bandeja de gastos. Intenta de nuevo en unos segundos.</p>
            <Button type="button" variant="secondary" size="sm" onClick={list.reload}>Reintentar</Button>
          </div>
        )}

        {list.state === 'EMPTY' && (
          <EmptyState
            icon={<Receipt size={28} />}
            title={hasFilters ? 'No se encontraron gastos' : 'Sin gastos en el periodo'}
            description={hasFilters ? 'Ningún gasto coincide con los filtros.' : 'Todavía no hay gastos registrados en este periodo.'}
            action={
              hasFilters ? (
                <Button type="button" variant="outline" size="sm" onClick={list.resetFilters}>Limpiar filtros</Button>
              ) : canCreate ? (
                <Button type="button" variant="primary" size="sm" onClick={() => navigate('/gastos/nuevo', { state: context ?? undefined })}>
                  <Plus size={16} aria-hidden="true" />
                  Registrar gasto
                </Button>
              ) : undefined
            }
          />
        )}

        {list.state === 'READY' && (
          <>
            <ExpensesTable items={list.items} label="Listado de gastos" onOpen={open} />
            {(list.hasPrev || list.hasNext) && (
              <nav className={styles.pager} aria-label="Paginación de gastos">
                <Button type="button" variant="secondary" size="sm" disabled={!list.hasPrev} onClick={list.prevPage}>Anterior</Button>
                <Button type="button" variant="secondary" size="sm" disabled={!list.hasNext} onClick={list.nextPage}>Siguiente</Button>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  );
}
