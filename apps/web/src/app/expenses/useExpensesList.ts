import { useMemo, useState } from 'react';
import { addDaysToDateOnly, limaToday } from '../shared/lima-time';
import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import { useExpensesQuery } from './expense-queries';
import type { ExpenseStatus } from './expense-domain';

export const EXPENSES_PAGE_SIZE = 20;

export interface ExpenseFilters {
  dateFrom: string;
  dateTo: string;
  categoryId: string;
  vehicleId: string;
  status: ExpenseStatus | '';
}

export type ExpensesListState = 'LOADING' | 'READY' | 'EMPTY' | 'RECOVERABLE_ERROR' | 'FORBIDDEN';

function defaultFilters(): ExpenseFilters {
  const today = limaToday();
  return { dateFrom: addDaysToDateOnly(today, -30) ?? today, dateTo: today, categoryId: '', vehicleId: '', status: '' };
}

/** GAS-01 - bandeja: filtros por fechas, categoría, vehículo y estado + paginación por offset. */
export function useExpensesList() {
  const { context, loading: contextLoading } = useWorkContextForIncidents();
  const [filters, setFilters] = useState<ExpenseFilters>(defaultFilters);
  const [offset, setOffset] = useState(0);

  const rangeInvalid = Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo);
  const options = useMemo(
    () => ({
      limit: EXPENSES_PAGE_SIZE,
      offset,
      ...(filters.dateFrom ? { dateFrom: filters.dateFrom } : {}),
      ...(filters.dateTo ? { dateTo: filters.dateTo } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.vehicleId ? { vehicleId: filters.vehicleId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
    }),
    [filters, offset],
  );
  const query = useExpensesQuery(context, options, !rangeInvalid);

  function setFilter<K extends keyof ExpenseFilters>(key: K, value: ExpenseFilters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setOffset(0);
  }

  function resetFilters() {
    setFilters(defaultFilters());
    setOffset(0);
  }

  const data = query.data;
  const state: ExpensesListState = (() => {
    if (contextLoading || (query.isLoading && !rangeInvalid)) return 'LOADING';
    if (!context) return 'RECOVERABLE_ERROR';
    if (query.isError) {
      const status = (query.error as { status?: number } | null)?.status;
      return status === 401 || status === 403 ? 'FORBIDDEN' : 'RECOVERABLE_ERROR';
    }
    if (rangeInvalid) return 'EMPTY';
    return data && data.items.length > 0 ? 'READY' : 'EMPTY';
  })();

  return {
    context,
    state,
    filters,
    setFilter,
    resetFilters,
    rangeInvalid,
    items: data?.items ?? [],
    total: data?.total ?? 0,
    totalActiveAmount: data?.totalActiveAmount ?? 0,
    offset,
    hasPrev: offset > 0,
    hasNext: data ? offset + data.items.length < data.total : false,
    prevPage: () => setOffset((o) => Math.max(0, o - EXPENSES_PAGE_SIZE)),
    nextPage: () => setOffset((o) => o + EXPENSES_PAGE_SIZE),
    reload: () => void query.refetch(),
  };
}
