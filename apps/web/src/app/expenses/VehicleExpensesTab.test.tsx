import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { Route } from 'react-router-dom';
import { VehicleExpensesTab } from './VehicleExpensesTab';
import { EXPENSE_ALL, baseContext, makeExpense, renderAt } from './test-utils';
import { listExpensesMock, resetExpenseMocks } from './mocks';
import { setPermissions } from '../../test/permissions';

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { email: 'u@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('./expenses-client', async () => {
  const actual = await vi.importActual<typeof import('./expenses-client')>('./expenses-client');
  return { ...actual, listExpenses: (...a: unknown[]) => listExpensesMock(...a) };
});

const gasto = makeExpense({ id: 'exp-7', vehicleId: 'veh-1', vehiclePlate: 'Z7A-434', description: 'Cambio de aceite', amount: 120 });

function renderTab() {
  return renderAt(<VehicleExpensesTab vehicleId="veh-1" vehiclePlate="Z7A-434" context={baseContext} />, '/flota/veh-1', '/flota/:id', <Route path="/gastos/:id" element={<div>detalle de gasto</div>} />);
}

describe('VehicleExpensesTab (pestaña Gastos de /flota/:id)', () => {
  beforeEach(() => {
    resetExpenseMocks();
    setPermissions(EXPENSE_ALL);
  });

  it('lista los gastos del vehículo con su total (sin anulados) y filtra por vehicleId', async () => {
    listExpensesMock.mockResolvedValue({ items: [gasto], total: 1, totalActiveAmount: 120, limit: 50, offset: 0 });
    renderTab();

    const table = await screen.findByRole('table', { name: 'Gastos del vehículo Z7A-434' });
    expect(within(table).getByText('Cambio de aceite')).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'Vehículo' })).toBeNull();
    expect(screen.getByTestId('vehicle-expenses-total')).toHaveTextContent(/120\.00/);
    const [, companyId, options] = listExpensesMock.mock.calls[0];
    expect(companyId).toBe('c1');
    expect(options).toMatchObject({ vehicleId: 'veh-1', branchId: 'b1' });
  });

  it('abre el detalle del gasto', async () => {
    listExpensesMock.mockResolvedValue({ items: [gasto], total: 1, totalActiveAmount: 120, limit: 50, offset: 0 });
    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir gasto Cambio de aceite' }));
    expect(await screen.findByText('detalle de gasto')).toBeInTheDocument();
  });

  it('sin gastos muestra el EmptyState canónico', async () => {
    listExpensesMock.mockResolvedValue({ items: [], total: 0, totalActiveAmount: 0, limit: 50, offset: 0 });
    renderTab();
    expect(await screen.findByRole('region', { name: 'Sin gastos registrados' })).toBeInTheDocument();
  });

  it('«Registrar gasto» solo con EXPENSE.CREATE', async () => {
    listExpensesMock.mockResolvedValue({ items: [gasto], total: 1, totalActiveAmount: 120, limit: 50, offset: 0 });
    setPermissions(['EXPENSE.READ']);
    renderTab();
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: /Registrar gasto/ })).toBeNull();
  });

  it('un error del API permite reintentar', async () => {
    listExpensesMock.mockRejectedValueOnce(new Error('boom')).mockResolvedValue({ items: [gasto], total: 1, totalActiveAmount: 120, limit: 50, offset: 0 });
    renderTab();
    expect(await screen.findByText(/No pudimos cargar los gastos de este vehículo/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });
});
