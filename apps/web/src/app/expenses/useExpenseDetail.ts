import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { expenseKeys, getIdToken, useExpenseDetailQuery } from './expense-queries';
import { updateExpense, voidExpense, type Expense, type UpdateExpenseInput } from './expenses-client';
import { describeExpenseError, isForbiddenError, isStaleExpenseError } from './expense-errors';

export type ExpenseDetailState = 'LOADING' | 'READY' | 'NOT_FOUND' | 'FORBIDDEN' | 'RECOVERABLE_ERROR';

/** GAS-03 - detalle, corrección de datos menores (If-Match) y anulación con motivo (If-Match + Idempotency-Key). */
export function useExpenseDetail(enabled: boolean) {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const query = useExpenseDetailQuery(id, enabled);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const state: ExpenseDetailState = (() => {
    if (query.isLoading) return 'LOADING';
    if (query.isError) {
      if (isForbiddenError(query.error)) return 'FORBIDDEN';
      return (query.error as { status?: number } | null)?.status === 404 ? 'NOT_FOUND' : 'RECOVERABLE_ERROR';
    }
    return query.data ? 'READY' : 'LOADING';
  })();

  async function run(action: (idToken: string, expense: Expense) => Promise<Expense>, fallback: string): Promise<boolean> {
    const current = query.data;
    if (!current) return false;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await action(await getIdToken(), current);
      queryClient.setQueryData(expenseKeys.detail(current.id), updated);
      await queryClient.invalidateQueries({ queryKey: ['expenses', 'list'] });
      return true;
    } catch (err) {
      setActionError(describeExpenseError(err, fallback));
      if (isStaleExpenseError(err)) void query.refetch();
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    state,
    expense: query.data ?? null,
    busy,
    actionError,
    clearActionError: () => setActionError(null),
    reload: () => void query.refetch(),
    save: (input: UpdateExpenseInput) =>
      run((token, e) => updateExpense(token, e.id, e.version, input), 'No pudimos guardar los cambios. Intenta de nuevo.'),
    voidIt: (reason: string) =>
      run((token, e) => voidExpense(token, e.id, e.version, reason), 'No pudimos anular el gasto. Intenta de nuevo.'),
  };
}
