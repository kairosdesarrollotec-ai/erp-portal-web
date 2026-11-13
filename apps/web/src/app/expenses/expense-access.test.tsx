import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, renderHook, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RequirePermission } from '../router/RequirePermission';
import { MODULE_ITEMS } from '../modules/module-definitions';
import { isModuleVisible } from '../modules/module-visibility';
import { ExpensesListScreen } from './ExpensesListScreen';
import { canExpenseAction, useExpensePermissions } from './expense-permissions';
import { baseContext } from './test-utils';
import { listCategoriesMock, listExpensesMock, listVehiclesMock, resetExpenseMocks } from './mocks';
import { clearPermissions, setPermissions } from '../../test/permissions';
import { can } from '../shared/usePermissions';

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { email: 'u@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('../notifications/useNotifications', () => ({
  useNotifications: () => ({ unreadCount: 0, notifications: [], markRead: vi.fn(), reload: vi.fn() }),
}));
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
vi.mock('./expenses-client', async () => {
  const actual = await vi.importActual<typeof import('./expenses-client')>('./expenses-client');
  return {
    ...actual,
    listExpenses: (...a: unknown[]) => listExpensesMock(...a),
    listExpenseCategories: (...a: unknown[]) => listCategoriesMock(...a),
  };
});
vi.mock('../fleet/fleet-client', async () => {
  const actual = await vi.importActual<typeof import('../fleet/fleet-client')>('../fleet/fleet-client');
  return { ...actual, listVehicles: (...a: unknown[]) => listVehiclesMock(...a) };
});

/** Mismo guard que router.tsx para /gastos: basta EXPENSE.READ. */
function renderGuardedList() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[{ pathname: '/gastos', state: baseContext }]}>
        <Routes>
          <Route element={<RequirePermission anyOf={[{ module: 'EXPENSE', action: 'READ' }]} />}>
            <Route path="/gastos" element={<ExpensesListScreen />} />
          </Route>
          <Route path="/tablero" element={<div>tablero</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('permisos de Gastos', () => {
  beforeEach(() => {
    resetExpenseMocks();
    listExpensesMock.mockResolvedValue({ items: [], total: 0, totalActiveAmount: 0, limit: 20, offset: 0 });
    listCategoriesMock.mockResolvedValue([]);
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    clearPermissions();
  });

  it('SC-GAS-003.03: sin EXPENSE.READ, /gastos muestra acceso restringido y no consulta el API', () => {
    setPermissions(['REPORT.READ_FINANCIAL', 'EXPENSE.CREATE']);
    renderGuardedList();
    expect(screen.getByRole('heading', { name: 'No tienes acceso a esta sección' })).toBeInTheDocument();
    expect(listExpensesMock).not.toHaveBeenCalled();
  });

  it('mientras los permisos cargan o fallan (deny-by-default) no deja pasar', () => {
    clearPermissions();
    renderGuardedList();
    expect(screen.queryByRole('table')).toBeNull();
    expect(listExpensesMock).not.toHaveBeenCalled();
  });

  it('con EXPENSE.READ la bandeja carga', async () => {
    setPermissions(['EXPENSE.READ']);
    renderGuardedList();
    expect(await screen.findByRole('region', { name: 'Sin gastos en el periodo' })).toBeInTheDocument();
  });

  it('el menú «Gastos» (hub y barra lateral) solo es visible con EXPENSE.READ', () => {
    const item = MODULE_ITEMS.find((m) => m.id === 'gastos');
    if (!item) throw new Error('El módulo Gastos no está en MODULE_ITEMS');
    expect(item.path).toBe('/gastos');
    const granted = (...perms: string[]) => (module: string, action: string) => can(new Set(perms), module, action);

    expect(isModuleVisible(item, granted('EXPENSE.READ'))).toBe(true);
    expect(isModuleVisible(item, granted('EXPENSE.CREATE', 'EXPENSE.VOID', 'EXPENSE.MANAGE_CATEGORIES'))).toBe(false);
    expect(isModuleVisible(item, granted())).toBe(false);
  });

  it('el hook y la función pura exponen un flag por acción, sin heredar entre permisos', () => {
    setPermissions(['EXPENSE.READ', 'EXPENSE.VOID']);
    const { result } = renderHook(() => useExpensePermissions());
    expect(result.current).toEqual({ canRead: true, canCreate: false, canVoid: true, canManageCategories: false });
    expect(canExpenseAction(new Set(['EXPENSE.MANAGE_CATEGORIES']), 'MANAGE_CATEGORIES')).toBe(true);
    expect(canExpenseAction(new Set(['EXPENSE.MANAGE_CATEGORIES']), 'READ')).toBe(false);
  });

  it('los permisos nuevos nacen denegados en matrices ya guardadas: sin EXPENSE.* no hay ninguna acción', () => {
    setPermissions(['INCIDENT.VIEW', 'REPORT.READ_FINANCIAL']);
    const { result } = renderHook(() => useExpensePermissions());
    expect(result.current).toEqual({ canRead: false, canCreate: false, canVoid: false, canManageCategories: false });
  });
});
