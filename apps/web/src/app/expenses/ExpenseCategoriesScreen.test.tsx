import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { ExpenseCategoriesScreen } from './ExpenseCategoriesScreen';
import { ExpenseCommandError } from './expenses-client';
import { CAT_LUZ, CAT_REPUESTOS, EXPENSE_ALL, makeCategory, renderAt } from './test-utils';
import { createCategoryMock, listCategoriesMock, resetExpenseMocks, updateCategoryMock } from './mocks';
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
    listExpenseCategories: (...a: unknown[]) => listCategoriesMock(...a),
    createExpenseCategory: (...a: unknown[]) => createCategoryMock(...a),
    updateExpenseCategory: (...a: unknown[]) => updateCategoryMock(...a),
  };
});

const inactiva = makeCategory({ id: 'cat-old', code: 'VIEJA', name: 'Peajes', group: 'OTROS', active: false });

function renderScreen() {
  return renderAt(<ExpenseCategoriesScreen />, '/gastos/categorias');
}

describe('ExpenseCategoriesScreen (GAS-04)', () => {
  beforeEach(() => {
    resetExpenseMocks();
    listCategoriesMock.mockResolvedValue([CAT_LUZ, CAT_REPUESTOS, inactiva]);
    setPermissions(EXPENSE_ALL);
  });

  it('lista todas las categorías (activas e inactivas) con su grupo y si exigen vehículo', async () => {
    renderScreen();
    const table = await screen.findByRole('table', { name: 'Listado de categorías de gasto' });
    expect(within(table).getByText('Luz')).toBeInTheDocument();
    expect(within(table).getByText('Mantenimiento de vehículos')).toBeInTheDocument();
    expect(within(table).getByText('Obligatorio')).toBeInTheDocument();
    expect(within(table).getByText('Peajes')).toBeInTheDocument();
    expect(within(table).getByText('Inactiva')).toBeInTheDocument();
    // Sin filtro `active`: el listado de administración trae también las inactivas.
    expect(listCategoriesMock.mock.calls[0][2]).toEqual({});
  });

  it('SC-GAS-004.01: desactivar una categoría con gastos la deja inactiva sin borrarla y avisa que los gastos anteriores siguen visibles', async () => {
    updateCategoryMock.mockResolvedValue({ ...CAT_LUZ, active: false });
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar categoría Luz' }));

    await waitFor(() => expect(updateCategoryMock).toHaveBeenCalledWith('tok', 'cat-luz', { active: false }));
    expect(await screen.findByText(/ya no se puede elegir en gastos nuevos y los gastos anteriores siguen visibles/)).toBeInTheDocument();
    // No existe ninguna acción de eliminar.
    expect(screen.queryByRole('button', { name: /eliminar|borrar/i })).toBeNull();
  });

  it('activa de nuevo una categoría inactiva', async () => {
    updateCategoryMock.mockResolvedValue({ ...inactiva, active: true });
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Activar categoría Peajes' }));
    await waitFor(() => expect(updateCategoryMock).toHaveBeenCalledWith('tok', 'cat-old', { active: true }));
    expect(await screen.findByText('Categoría «Peajes» activada.')).toBeInTheDocument();
  });

  it('renombra una categoría (solo cambia el nombre)', async () => {
    updateCategoryMock.mockResolvedValue({ ...CAT_LUZ, name: 'Luz eléctrica' });
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: 'Renombrar categoría Luz' }));
    const dialog = await screen.findByRole('dialog', { name: 'Renombrar categoría' });
    expect(within(dialog).queryByLabelText(/Código/)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Nombre/), { target: { value: 'Luz eléctrica' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar nombre' }));
    await waitFor(() => expect(updateCategoryMock).toHaveBeenCalledWith('tok', 'cat-luz', { name: 'Luz eléctrica' }));
    expect(await screen.findByText('Categoría renombrada.')).toBeInTheDocument();
  });

  it('crea una categoría con código sugerido; en Mantenimiento exige vehículo por defecto', async () => {
    createCategoryMock.mockResolvedValue(makeCategory({ id: 'cat-new', name: 'Taller mecánico' }));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: /Nueva categoría/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Nueva categoría' });

    fireEvent.change(within(dialog).getByLabelText(/^Nombre/), { target: { value: 'Taller mecánico' } });
    expect(within(dialog).getByLabelText(/^Código/)).toHaveValue('TALLER_MECANICO');
    fireEvent.change(within(dialog).getByLabelText('Grupo'), { target: { value: 'MANTENIMIENTO_VEHICULO' } });
    expect(within(dialog).getByLabelText(/Exige elegir el vehículo/)).toBeChecked();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear categoría' }));

    await waitFor(() => expect(createCategoryMock).toHaveBeenCalledWith('tok', { companyId: 'c1', name: 'Taller mecánico', code: 'TALLER_MECANICO', group: 'MANTENIMIENTO_VEHICULO', requiresVehicle: true }));
    expect(await screen.findByText('Categoría «Taller mecánico» creada.')).toBeInTheDocument();
  });

  it('un nombre vacío no se envía y un código repetido (409) se explica', async () => {
    createCategoryMock.mockRejectedValue(new ExpenseCommandError(409, null));
    renderScreen();
    fireEvent.click(await screen.findByRole('button', { name: /Nueva categoría/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Nueva categoría' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear categoría' }));
    expect(await within(dialog).findByText('El nombre debe tener al menos 2 caracteres.')).toBeInTheDocument();
    expect(createCategoryMock).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/^Nombre/), { target: { value: 'Luz' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Crear categoría' }));
    expect(await within(dialog).findByText('Ya existe una categoría con ese código en la empresa.')).toBeInTheDocument();
  });

  it('sin EXPENSE.MANAGE_CATEGORIES solo se lee: no hay alta ni acciones', async () => {
    setPermissions(['EXPENSE.READ']);
    renderScreen();
    await screen.findByRole('table');
    expect(screen.queryByRole('button', { name: /Nueva categoría/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Renombrar|Desactivar|Activar/ })).toBeNull();
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = renderScreen();
    await screen.findByRole('table');
    expect(await axe(container)).toHaveNoViolations();
  });
});
