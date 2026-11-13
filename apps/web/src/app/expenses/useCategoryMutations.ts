import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createExpenseCategory, updateExpenseCategory } from './expenses-client';
import { getIdToken } from './expense-queries';
import { describeExpenseError } from './expense-errors';
import type { CategoryFormResult } from './CategoryDialog';

const CATEGORY_ERRORS = { 409: 'Ya existe una categoría con ese código en la empresa.' } as const;

/** GAS-04 - alta, renombrado y activar/desactivar (una categoría con gastos se desactiva, no se elimina, BR-GAS-008). */
export function useCategoryMutations(companyId: string | undefined) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: (token: string) => Promise<unknown>, fallback: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action(await getIdToken());
      await queryClient.invalidateQueries({ queryKey: ['expenses', 'categories'] });
      return true;
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      setError(status === 409 ? CATEGORY_ERRORS[409] : describeExpenseError(err, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    error,
    clearError: () => setError(null),
    create: (input: CategoryFormResult) =>
      run((t) => createExpenseCategory(t, { companyId: companyId as string, ...input }), 'No pudimos crear la categoría. Intenta de nuevo.'),
    rename: (id: string, name: string) => run((t) => updateExpenseCategory(t, id, { name }), 'No pudimos renombrar la categoría. Intenta de nuevo.'),
    setActive: (id: string, active: boolean) =>
      run((t) => updateExpenseCategory(t, id, { active }), `No pudimos ${active ? 'activar' : 'desactivar'} la categoría. Intenta de nuevo.`),
  };
}
