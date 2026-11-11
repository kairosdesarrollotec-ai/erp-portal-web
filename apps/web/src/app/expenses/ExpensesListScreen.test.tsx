import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ExpensesListScreen } from './ExpensesListScreen';
import { CAT_LUZ, CAT_REPUESTOS, EXPENSE_ALL, makeExpense, renderAt } from './test-utils';
import { listCategoriesMock, listExpensesMock, listVehiclesMock, resetExpenseMocks, SAMPLE_VEHICLES } from './mocks';
import { setPermissions } from '../../test/permissions';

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

const activo = makeExpense({ id: 'exp-1', description: 'Pago recibo de luz de octubre', amount: 180.5 });
const anulado = makeExpense({ id: 'exp-2', description: 'Repuesto duplicado', amount: 50, status: 'VOIDED', category: CAT_REPUESTOS, vehiclePlate: 'Z7A-434', voidReason: 'Monto digitado por error' });

function renderScreen() {
  return renderAt(<ExpensesListScreen />, '/gastos', '/gastos', <></>);
}

describe('ExpensesListScreen (GAS-01)', () => {
  beforeEach(() => {
    resetExpenseMocks();
    listCategoriesMock.mockResolvedValue([CAT_LUZ, CAT_REPUESTOS]);
    listVehiclesMock.mockResolvedValue(SAMPLE_VEHICLES);
    setPermissions(EXPENSE_ALL);
  });

  it('SC-GAS-001.01: el gasto aparece en la bandeja y suma en el total del periodo', async () => {
    listExpensesMock.mockResolvedValue({ items: [activo], total: 1, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    renderScreen();

    const table = await screen.findByRole('table', { name: 'Listado de gastos' });
    expect(within(table).getByText('Pago recibo de luz de octubre')).toBeInTheDocument();
    expect(within(table).getByText('Vigente')).toBeInTheDocument();
    expect(screen.getByTestId('expenses-total')).toHaveTextContent(/180\.50/);
    // La consulta va con el contexto de empresa y sede (aislamiento por sede).
    const [, companyId, options] = listExpensesMock.mock.calls[0];
    expect(companyId).toBe('c1');
    expect(options.branchId).toBe('b1');
  });

  it('SC-GAS-002.01: el anulado sigue visible y no suma en el total', async () => {
    listExpensesMock.mockResolvedValue({ items: [activo, anulado], total: 2, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    renderScreen();

    const table = await screen.findByRole('table', { name: 'Listado de gastos' });
    expect(within(table).getByText('Repuesto duplicado')).toBeInTheDocument();
    expect(within(table).getByText('Anulado')).toBeInTheDocument();
    // El total es el que informa el backend sin anulados (180.50), no 230.50.
    expect(screen.getByTestId('expenses-total')).toHaveTextContent(/180\.50/);
    expect(screen.getByTestId('expenses-total')).not.toHaveTextContent(/230/);
  });

  it('los filtros de vehículo, categoría y estado viajan al API y reinician la página', async () => {
    listExpensesMock.mockResolvedValue({ items: [activo], total: 1, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    renderScreen();
    await screen.findByRole('table');
    await screen.findByRole('option', { name: /Z7A-434/ });

    fireEvent.change(screen.getByLabelText('Vehículo'), { target: { value: 'veh-1' } });
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'cat-rep' } });
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'VOIDED' } });

    await waitFor(() => {
      const last = listExpensesMock.mock.calls[listExpensesMock.mock.calls.length - 1][2];
      expect(last).toMatchObject({ vehicleId: 'veh-1', categoryId: 'cat-rep', status: 'VOIDED', offset: 0 });
    });
  });

  it('muestra el EmptyState canónico, con y sin filtros', async () => {
    listExpensesMock.mockResolvedValue({ items: [], total: 0, totalActiveAmount: 0, limit: 20, offset: 0 });
    renderScreen();
    expect(await screen.findByRole('region', { name: 'Sin gastos en el periodo' })).toBeInTheDocument();
    // Botón de la barra + acción del EmptyState.
    expect(screen.getAllByRole('button', { name: /Registrar gasto/ })).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'VOIDED' } });
    expect(await screen.findByRole('region', { name: 'No se encontraron gastos' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByRole('region', { name: 'Sin gastos en el periodo' })).toBeInTheDocument();
  });

  it('con un rango invertido avisa y no consulta el API con ese rango', async () => {
    listExpensesMock.mockResolvedValue({ items: [activo], total: 1, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    renderScreen();
    await screen.findByRole('table');
    const calls = listExpensesMock.mock.calls.length;

    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2999-01-01' } });
    expect(await screen.findByText(/«Desde» debe ser anterior o igual a «Hasta»/)).toBeInTheDocument();
    expect(listExpensesMock.mock.calls.length).toBe(calls);
  });

  it('un error del API muestra mensaje y permite reintentar', async () => {
    listExpensesMock.mockRejectedValueOnce(new Error('boom')).mockResolvedValue({ items: [activo], total: 1, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    renderScreen();
    expect(await screen.findByText(/No pudimos cargar la bandeja de gastos/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('«Registrar gasto» solo aparece con EXPENSE.CREATE', async () => {
    listExpensesMock.mockResolvedValue({ items: [activo], total: 1, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    setPermissions(['EXPENSE.READ']);
    const { unmount } = renderScreen();
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: /Registrar gasto/ })).toBeNull();
    unmount();

    setPermissions(['EXPENSE.READ', 'EXPENSE.CREATE']);
    renderScreen();
    await screen.findByRole('table');
    expect(screen.getByRole('button', { name: /Registrar gasto/ })).toBeInTheDocument();
  });

  it('no tiene violaciones de accesibilidad', async () => {
    listExpensesMock.mockResolvedValue({ items: [activo, anulado], total: 2, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    const { container } = renderScreen();
    await screen.findByRole('table');
    expect(await axe(container)).toHaveNoViolations();
  });
});
