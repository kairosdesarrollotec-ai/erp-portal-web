import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { Route } from 'react-router-dom';
import { NewExpenseScreen } from './NewExpenseScreen';
import { VoucherStorageError, ExpenseCommandError } from './expenses-client';
import { CAT_LUZ, CAT_REPUESTOS, EXPENSE_ALL, makeExpense, pdfFile, renderAt } from './test-utils';
import { createExpenseMock, listCategoriesMock, listVehiclesMock, putVoucherMock, requestUrlMock, resetExpenseMocks, SAMPLE_VEHICLES } from './mocks';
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
    createExpense: (...a: unknown[]) => createExpenseMock(...a),
    requestVoucherUploadUrl: (...a: unknown[]) => requestUrlMock(...a),
    putVoucherToStorage: (...a: unknown[]) => putVoucherMock(...a),
  };
});
vi.mock('../fleet/fleet-client', async () => {
  const actual = await vi.importActual<typeof import('../fleet/fleet-client')>('../fleet/fleet-client');
  return { ...actual, listVehicles: (...a: unknown[]) => listVehiclesMock(...a) };
});

const SESSION = { documentId: 'doc-1', uploadUrl: 'https://storage.example.com/u', expiresAt: '2026-11-04T12:00:00Z', headers: { 'x-goog-content-length-range': '1,12582912' } };

function renderScreen() {
  return renderAt(<NewExpenseScreen />, '/gastos/nuevo', '/gastos/nuevo', <Route path="/gastos/:id" element={<div>detalle de gasto</div>} />);
}

async function chooseCategory(id: string, name: string) {
  await screen.findByRole('option', { name });
  fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: id } });
}

function fillValid({ amount = '180.50', description = 'Pago recibo de luz de octubre', file = pdfFile() } = {}) {
  fireEvent.change(screen.getByLabelText(/^Monto/), { target: { value: amount } });
  fireEvent.change(screen.getByLabelText('Descripción'), { target: { value: description } });
  if (file) fireEvent.change(screen.getByLabelText('Comprobante'), { target: { files: [file] } });
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: /Registrar gasto|Reintentar subida/ }));

describe('NewExpenseScreen / formulario (GAS-02)', () => {
  beforeEach(() => {
    resetExpenseMocks();
    listCategoriesMock.mockResolvedValue([CAT_LUZ, CAT_REPUESTOS]);
    listVehiclesMock.mockResolvedValue(SAMPLE_VEHICLES);
    requestUrlMock.mockResolvedValue(SESSION);
    putVoucherMock.mockResolvedValue(undefined);
    createExpenseMock.mockResolvedValue(makeExpense());
    setPermissions(EXPENSE_ALL);
  });

  it('solo ofrece categorías activas (una desactivada no se elige en gastos nuevos)', async () => {
    renderScreen();
    await screen.findByRole('option', { name: 'Luz' });
    expect(listCategoriesMock.mock.calls[0][2]).toEqual({ active: true });
  });

  it('SC-GAS-001.01: gasto de servicios con comprobante — flujo de 3 pasos en orden y con los headers firmados', async () => {
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    expect(screen.queryByLabelText('Vehículo')).toBeNull();
    fillValid();
    submit();

    await waitFor(() => expect(screen.getByText('detalle de gasto')).toBeInTheDocument());
    expect(requestUrlMock).toHaveBeenCalledWith('tok', expect.objectContaining({ companyId: 'c1', branchId: 'b1', contentType: 'application/pdf', fileName: 'recibo.pdf' }));
    expect(putVoucherMock).toHaveBeenCalledWith(SESSION, expect.any(File), 'application/pdf');
    const [, input, idemKey] = createExpenseMock.mock.calls[0];
    expect(input).toMatchObject({ companyId: 'c1', branchId: 'b1', categoryId: 'cat-luz', amount: 180.5, description: 'Pago recibo de luz de octubre', voucherDocumentId: 'doc-1', voucherFileType: 'application/pdf' });
    expect(input.vehicleId).toBeUndefined();
    expect(idemKey).toEqual(expect.any(String));
    expect(requestUrlMock.mock.invocationCallOrder[0]).toBeLessThan(putVoucherMock.mock.invocationCallOrder[0]);
    expect(putVoucherMock.mock.invocationCallOrder[0]).toBeLessThan(createExpenseMock.mock.invocationCallOrder[0]);
  });

  it('SC-GAS-001.02: Mantenimiento muestra el selector de vehículo y lo exige', async () => {
    renderScreen();
    await chooseCategory('cat-rep', 'Repuestos');
    expect(await screen.findByLabelText('Vehículo')).toBeInTheDocument();
    fillValid({ description: 'Repuestos para la Spin' });
    submit();

    expect(await screen.findByText('Esta categoría exige elegir el vehículo.')).toBeInTheDocument();
    expect(requestUrlMock).not.toHaveBeenCalled();
    expect(createExpenseMock).not.toHaveBeenCalled();

    await screen.findByRole('option', { name: /Z7A-434/ });
    fireEvent.change(screen.getByLabelText('Vehículo'), { target: { value: 'veh-1' } });
    submit();
    await waitFor(() => expect(createExpenseMock).toHaveBeenCalled());
    expect(createExpenseMock.mock.calls[0][1]).toMatchObject({ categoryId: 'cat-rep', vehicleId: 'veh-1' });
  });

  it('cambiar de Mantenimiento a una categoría sin vehículo oculta el selector y descarta el vehículo', async () => {
    renderScreen();
    await chooseCategory('cat-rep', 'Repuestos');
    await screen.findByRole('option', { name: /Z7A-434/ });
    fireEvent.change(screen.getByLabelText('Vehículo'), { target: { value: 'veh-1' } });
    fireEvent.change(screen.getByLabelText('Categoría'), { target: { value: 'cat-luz' } });
    expect(screen.queryByLabelText('Vehículo')).toBeNull();
    fillValid();
    submit();
    await waitFor(() => expect(createExpenseMock).toHaveBeenCalled());
    expect(createExpenseMock.mock.calls[0][1].vehicleId).toBeUndefined();
  });

  it('SC-GAS-001.03: sin comprobante el formulario lo rechaza y no llama al API', async () => {
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    fillValid({ file: null as unknown as File });
    submit();
    expect(await screen.findByText('Adjunta el comprobante del gasto.')).toBeInTheDocument();
    expect(requestUrlMock).not.toHaveBeenCalled();
    expect(createExpenseMock).not.toHaveBeenCalled();
  });

  it('SC-GAS-001.04: una fecha futura se rechaza', async () => {
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    fillValid();
    fireEvent.change(screen.getByLabelText(/^Fecha del gasto/), { target: { value: '2999-01-01' } });
    submit();
    expect(await screen.findByText('La fecha del gasto no puede ser futura (día de Lima).')).toBeInTheDocument();
    expect(createExpenseMock).not.toHaveBeenCalled();
  });

  it('valida monto (> 0, 2 decimales), descripción (5 a 500) y tipo/tamaño del comprobante', async () => {
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    fillValid({ amount: '0', description: 'abc', file: new File(['x'], 'a.gif', { type: 'image/gif' }) });
    submit();
    expect(await screen.findByText('El monto debe ser mayor que cero.')).toBeInTheDocument();
    expect(screen.getByText(/al menos 5 caracteres/)).toBeInTheDocument();
    expect(screen.getByText(/imagen JPEG, PNG o un PDF/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^Monto/), { target: { value: '10.123' } });
    expect(await screen.findByText(/hasta 2 decimales/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Comprobante'), { target: { files: [pdfFile('grande.pdf', 13 * 1024 * 1024)] } });
    expect(await screen.findByText('El comprobante supera el máximo de 12 MB.')).toBeInTheDocument();
    expect(requestUrlMock).not.toHaveBeenCalled();
  });

  it('503 en la subida: mensaje claro, no guarda el gasto y permite reintentar', async () => {
    putVoucherMock.mockRejectedValueOnce(new VoucherStorageError(503));
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    fillValid();
    submit();

    expect(await screen.findByText(/almacenamiento de comprobantes no está disponible/)).toBeInTheDocument();
    expect(createExpenseMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar subida' }));
    await waitFor(() => expect(screen.getByText('detalle de gasto')).toBeInTheDocument());
    expect(putVoucherMock).toHaveBeenCalledTimes(2);
    expect(createExpenseMock).toHaveBeenCalledTimes(1);
  });

  it('422 al pedir la URL firmada: explica tipo y tamaño permitidos', async () => {
    requestUrlMock.mockRejectedValueOnce(new ExpenseCommandError(422, null));
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    fillValid();
    submit();
    expect(await screen.findByText(/JPEG, PNG o un PDF de hasta 12 MB/)).toBeInTheDocument();
    expect(putVoucherMock).not.toHaveBeenCalled();
  });

  it('si falla el guardado después de subir, el reintento no vuelve a subir y reutiliza la Idempotency-Key', async () => {
    createExpenseMock.mockRejectedValueOnce(new ExpenseCommandError(400, { code: 'EXPENSE_REQUIRED_VEHICLE_MISSING' })).mockResolvedValue(makeExpense());
    renderScreen();
    await chooseCategory('cat-luz', 'Luz');
    fillValid();
    submit();
    expect(await screen.findByText('Las categorías de mantenimiento de vehículos exigen elegir el vehículo.')).toBeInTheDocument();

    submit();
    await waitFor(() => expect(screen.getByText('detalle de gasto')).toBeInTheDocument());
    expect(putVoucherMock).toHaveBeenCalledTimes(1);
    expect(createExpenseMock).toHaveBeenCalledTimes(2);
    expect(createExpenseMock.mock.calls[1][2]).toBe(createExpenseMock.mock.calls[0][2]);
  });

  it('sin EXPENSE.CREATE muestra acceso restringido y ni siquiera consulta categorías', () => {
    setPermissions(['EXPENSE.READ']);
    renderScreen();
    expect(screen.getByRole('region', { name: 'Acceso restringido' })).toBeInTheDocument();
    expect(screen.queryByRole('form')).toBeNull();
    expect(listCategoriesMock).not.toHaveBeenCalled();
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = renderScreen();
    await screen.findByRole('option', { name: 'Luz' });
    expect(await axe(container)).toHaveNoViolations();
  });
});
