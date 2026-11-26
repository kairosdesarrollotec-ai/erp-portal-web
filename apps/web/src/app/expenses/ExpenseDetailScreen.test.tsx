import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ExpenseDetailScreen } from './ExpenseDetailScreen';
import { ExpenseCommandError } from './expenses-client';
import { EXPENSE_ALL, makeExpense, renderAt } from './test-utils';
import { getExpenseMock, resetExpenseMocks, updateExpenseMock, voidExpenseMock } from './mocks';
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
    getExpense: (...a: unknown[]) => getExpenseMock(...a),
    updateExpense: (...a: unknown[]) => updateExpenseMock(...a),
    voidExpense: (...a: unknown[]) => voidExpenseMock(...a),
  };
});

function renderScreen() {
  return renderAt(<ExpenseDetailScreen />, '/gastos/exp-1', '/gastos/:id');
}

describe('ExpenseDetailScreen (GAS-03)', () => {
  beforeEach(() => {
    resetExpenseMocks();
    getExpenseMock.mockResolvedValue(makeExpense({ version: 3 }));
    setPermissions(EXPENSE_ALL);
  });

  it('muestra datos, comprobante e historial', async () => {
    renderScreen();
    expect(await screen.findByRole('heading', { name: 'Pago recibo de luz de octubre', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Electrocentro S.A.')).toBeInTheDocument();
    expect(screen.getByText('Transferencia')).toBeInTheDocument();
    expect(screen.getByText('Vigente')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver comprobante' })).toHaveAttribute('href', 'https://storage.example.com/voucher.pdf');
    expect(screen.getByRole('link', { name: 'Ver comprobante' })).toHaveAttribute('rel', 'noopener noreferrer');
    const history = screen.getByRole('region', { name: 'Historial' });
    expect(within(history).getByText(/Registrado por Personal autorizado/)).toBeInTheDocument();
  });

  it('SC-GAS-002.01: anula con motivo de 5 o más caracteres; queda visible, deja de sumar y registra quién y cuándo', async () => {
    voidExpenseMock.mockResolvedValue(makeExpense({ status: 'VOIDED', version: 4, voidReason: 'Monto digitado por error', voidedBy: 'user-0002-bbbb', voidedAt: '2026-11-04T10:00:00Z' }));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Anular gasto' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo de la anulación'), { target: { value: 'Monto digitado por error' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar anulación' }));

    await waitFor(() => expect(voidExpenseMock).toHaveBeenCalledWith('tok', 'exp-1', 3, 'Monto digitado por error'));
    expect(await screen.findByText(/Este gasto está anulado y no suma en los totales/)).toBeInTheDocument();
    expect(screen.getByText('Anulado')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Historial' })).getByText(/Anulado por Personal autorizado.*Monto digitado por error/)).toBeInTheDocument();
    // Ya anulado: no se ofrece anular ni corregir de nuevo.
    expect(screen.queryByRole('button', { name: 'Anular gasto' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Corregir datos' })).toBeNull();
  });

  it('SC-GAS-002.02: sin motivo suficiente el formulario lo rechaza y no llama al API', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Anular gasto' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Motivo de la anulación'), { target: { value: 'ab' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar anulación' }));

    expect(await within(dialog).findByText('El motivo debe tener al menos 5 caracteres.')).toBeInTheDocument();
    expect(voidExpenseMock).not.toHaveBeenCalled();
  });

  it('SC-GAS-002.03: el monto no se edita; el formulario solo corrige datos menores y propone anular', async () => {
    updateExpenseMock.mockResolvedValue(makeExpense({ version: 4, description: 'Recibo de luz corregido', provider: null }));
    renderScreen();
    expect(await screen.findByText(/para corregirlos, anula el gasto y regístralo de nuevo/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Corregir datos' }));

    const form = await screen.findByRole('form', { name: 'Corregir datos del gasto' });
    expect(within(form).queryByLabelText(/monto/i)).toBeNull();
    expect(within(form).queryByLabelText(/fecha/i)).toBeNull();
    expect(within(form).queryByLabelText(/categor/i)).toBeNull();
    expect(within(form).queryByLabelText(/veh/i)).toBeNull();
    for (const label of ['Descripción', 'Proveedor', 'Medio de pago', 'Número de operación']) {
      expect(within(form).getByLabelText(label)).toBeInTheDocument();
    }

    fireEvent.change(within(form).getByLabelText('Descripción'), { target: { value: 'Recibo de luz corregido' } });
    fireEvent.change(within(form).getByLabelText('Proveedor'), { target: { value: '' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(updateExpenseMock).toHaveBeenCalledWith('tok', 'exp-1', 3, { description: 'Recibo de luz corregido', provider: null, paymentMethod: 'TRANSFERENCIA', operationNumber: 'OP-998822' }));
    expect(await screen.findByText('Datos del gasto corregidos.')).toBeInTheDocument();
  });

  it('una descripción de menos de 5 caracteres no se guarda', async () => {
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Corregir datos' }));
    const form = await screen.findByRole('form', { name: 'Corregir datos del gasto' });
    fireEvent.change(within(form).getByLabelText('Descripción'), { target: { value: 'abc' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(form).findByText(/al menos 5 caracteres/)).toBeInTheDocument();
    expect(updateExpenseMock).not.toHaveBeenCalled();
  });

  it('412 al guardar: avisa que otra persona modificó el gasto y recarga', async () => {
    updateExpenseMock.mockRejectedValue(new ExpenseCommandError(412, null));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Corregir datos' }));
    const form = await screen.findByRole('form', { name: 'Corregir datos del gasto' });
    fireEvent.click(within(form).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText(/Otra persona modificó este gasto/)).toBeInTheDocument();
    await waitFor(() => expect(getExpenseMock).toHaveBeenCalledTimes(2));
  });

  it('los botones respetan EXPENSE.CREATE y EXPENSE.VOID', async () => {
    setPermissions(['EXPENSE.READ']);
    const { unmount } = renderScreen();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Anular gasto' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Corregir datos' })).toBeNull();
    unmount();

    setPermissions(['EXPENSE.READ', 'EXPENSE.CREATE']);
    const second = renderScreen();
    await screen.findByRole('button', { name: 'Corregir datos' });
    expect(screen.queryByRole('button', { name: 'Anular gasto' })).toBeNull();
    second.unmount();

    setPermissions(['EXPENSE.READ', 'EXPENSE.VOID']);
    renderScreen();
    await screen.findByRole('button', { name: 'Anular gasto' });
    expect(screen.queryByRole('button', { name: 'Corregir datos' })).toBeNull();
  });

  it('sin EXPENSE.READ muestra acceso restringido y no consulta el gasto (BR-GAS-011)', () => {
    setPermissions(['EXPENSE.VOID']);
    renderScreen();
    expect(screen.getByRole('region', { name: 'Acceso restringido' })).toBeInTheDocument();
    expect(getExpenseMock).not.toHaveBeenCalled();
  });

  it('gasto inexistente: EmptyState «Gasto no encontrado»', async () => {
    getExpenseMock.mockRejectedValue(Object.assign(new Error('nf'), { name: 'ExpenseApiError', status: 404 }));
    renderScreen();
    expect(await screen.findByRole('region', { name: 'Gasto no encontrado' })).toBeInTheDocument();
  });

  it('historial muestra nombres completos de quien registró, corrigió y anuló cuando el backend los provee', async () => {
    getExpenseMock.mockResolvedValue(
      makeExpense({
        status: 'VOIDED',
        version: 2,
        createdBy: 'uid-registrador-123',
        createdByName: 'Ana Contador',
        updatedBy: 'uid-editor-456',
        updatedByName: 'Beatriz Supervisor',
        voidedBy: 'uid-anulador-789',
        voidedByName: 'Carlos Gerente',
        voidReason: 'Duplicado con factura F-002',
      }),
    );
    renderScreen();
    const history = await screen.findByRole('region', { name: 'Historial' });
    expect(within(history).getByText(/Registrado por Ana Contador/)).toBeInTheDocument();
    expect(within(history).getByText(/Anulado por Carlos Gerente — motivo: Duplicado con factura F-002/)).toBeInTheDocument();
    expect(within(history).queryByText(/uid-registrador/)).toBeNull();
    expect(within(history).queryByText(/uid-anulador/)).toBeNull();
  });

  it('historial muestra «Personal autorizado» sin ID truncado visible cuando los nombres vienen null', async () => {
    getExpenseMock.mockResolvedValue(
      makeExpense({
        status: 'VOIDED',
        version: 2,
        createdBy: 'uid-registrador-123',
        createdByName: null,
        updatedBy: 'uid-editor-456',
        updatedByName: null,
        voidedBy: 'uid-anulador-789',
        voidedByName: null,
        voidReason: 'Error de digitación',
      }),
    );
    renderScreen();
    const history = await screen.findByRole('region', { name: 'Historial' });
    expect(within(history).getByText(/Registrado por Personal autorizado/)).toBeInTheDocument();
    expect(within(history).getByText(/Anulado por Personal autorizado — motivo: Error de digitación/)).toBeInTheDocument();
    expect(within(history).queryByText(/uid-regi/)).toBeNull();
    expect(within(history).queryByText(/uid-anul/)).toBeNull();
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = renderScreen();
    await screen.findByRole('heading', { level: 1 });
    expect(await axe(container)).toHaveNoViolations();
  });
});
