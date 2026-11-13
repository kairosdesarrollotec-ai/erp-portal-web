import { useQuery } from '@tanstack/react-query';
import { getFirebaseAuth } from '../providers/firebase';
import { getExpense, listExpenseCategories, listExpenses, type ListExpensesOptions } from './expenses-client';

export async function getIdToken(): Promise<string> {
  const user = getFirebaseAuth().currentUser;
  if (!user) throw new Error('Sesión no disponible');
  return user.getIdToken();
}

export const expenseKeys = {
  all: ['expenses'] as const,
  list: (companyId: string, options: ListExpensesOptions) => ['expenses', 'list', companyId, options] as const,
  detail: (id: string) => ['expenses', 'detail', id] as const,
  categories: (companyId: string, active: boolean | undefined) => ['expenses', 'categories', companyId, active ?? 'all'] as const,
};

/** GET /expenses con el contexto empresa/sede vigente (aislamiento por sede, BR-GAS-001). */
export function useExpensesQuery(context: { companyId: string; branchId: string } | null, options: ListExpensesOptions, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.list(context?.companyId ?? '', { ...options, branchId: context?.branchId }),
    queryFn: async () => {
      if (!context) throw new Error('Contexto no disponible');
      return listExpenses(await getIdToken(), context.companyId, { ...options, branchId: context.branchId });
    },
    enabled: enabled && !!context,
    retry: false,
  });
}

export function useExpenseDetailQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.detail(id ?? ''),
    queryFn: async () => getExpense(await getIdToken(), id as string),
    enabled: enabled && !!id,
    retry: false,
  });
}

/** `active: true` para el selector de gastos nuevos (una categoría desactivada no se puede elegir, BR-GAS-008). */
export function useExpenseCategoriesQuery(companyId: string | undefined, active?: boolean, enabled = true) {
  return useQuery({
    queryKey: expenseKeys.categories(companyId ?? '', active),
    queryFn: async () => listExpenseCategories(await getIdToken(), companyId as string, active === undefined ? {} : { active }),
    enabled: enabled && !!companyId,
    retry: false,
  });
}
