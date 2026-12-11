import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FleetListScreen } from './FleetListScreen';
import { axe } from 'jest-axe';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

const listVehiclesMock = vi.fn();
const createVehicleMock = vi.fn();
const updateVehicleStatusMock = vi.fn();
const updateVehicleMock = vi.fn();
const getWorkContextAssignmentsMock = vi.fn();

vi.mock('../shared/useRolePermissions', () => ({
  useRolePermissions: () => ({ can: () => true }),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: {
      email: 'operaciones@veloxrent.pe',
      getIdToken: vi.fn().mockResolvedValue('fake-id-token'),
    },
  }),
}));

vi.mock('./fleet-client', async () => {
  const actual = await vi.importActual<typeof import('./fleet-client')>('./fleet-client');
  return {
    ...actual,
    listVehicles: (...args: unknown[]) => listVehiclesMock(...args),
    createVehicle: (...args: unknown[]) => createVehicleMock(...args),
    updateVehicleStatus: (...args: unknown[]) => updateVehicleStatusMock(...args),
    updateVehicle: (...args: unknown[]) => updateVehicleMock(...args),
  };
});

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

const oneAssignment = [
  { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
];

function renderScreen() {
  const qc = createTestQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[{ pathname: '/flota', state: { companyId: 'c1', branchId: 'b1' } }]}>
        <Routes>
          <Route path="/flota" element={<FleetListScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FleetListScreen — DEC-FLT-CAP-001: vehículos sin capacidad registrada', () => {
  const baseVehicle = {
    organizationId: 'org-1',
    operatingCompanyId: 'c1',
    branchId: 'b1',
    brand: 'Nissan',
    model: 'Frontier',
    year: 2023,
    color: 'Gris',
    category: 'PICKUP',
    status: 'AVAILABLE',
    dailyRate: 280,
    fuelPenaltyPerLine: 35,
    fuelMaxLines: 16,
    photoUrl: null,
    createdAt: '2026-09-28T12:00:00.000Z',
    updatedAt: '2026-09-28T12:00:00.000Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    getWorkContextAssignmentsMock.mockResolvedValue(oneAssignment);
  });

  it('la lista marca «Falta el máximo de líneas de combustible» solo en los vehículos sin máximo', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        { ...baseVehicle, id: 'v-nomax', plate: 'NMX-001', passengerCapacity: 5, fuelMaxLines: null, fuelMaxLinesMissing: true },
        { ...baseVehicle, id: 'v-ok', plate: 'OKK-002', passengerCapacity: 5 },
      ],
      total: 2,
    });
    renderScreen();

    expect(await screen.findByText('NMX-001')).toBeInTheDocument();
    expect(screen.getByTestId('missing-fuel-max-lines-v-nomax')).toHaveTextContent('Falta el máximo de líneas');
    expect(screen.queryByTestId('missing-fuel-max-lines-v-ok')).not.toBeInTheDocument();
  });

  it('W7: al guardar el máximo de líneas en «Completar» invalida la lista y quita la etiqueta sin recargar', async () => {
    const missing = {
      ...baseVehicle,
      id: 'v-nomax',
      plate: 'NMX-001',
      passengerCapacity: 5,
      fuelMaxLines: null,
      fuelMaxLinesMissing: true,
    };
    const updated = {
      ...baseVehicle,
      id: 'v-nomax',
      plate: 'NMX-001',
      passengerCapacity: 5,
      fuelMaxLines: 12,
      fuelMaxLinesMissing: false,
    };
    listVehiclesMock
      .mockResolvedValueOnce({ items: [missing], total: 1 })
      .mockResolvedValueOnce({ items: [updated], total: 1 });
    updateVehicleMock.mockResolvedValue(updated);

    renderScreen();
    expect(await screen.findByTestId('missing-fuel-max-lines-v-nomax')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Completar máximo de líneas de NMX-001' }));
    fireEvent.change(screen.getByLabelText(/Máximo de líneas del medidor de combustible/i), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    await waitFor(() => {
      expect(updateVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        'v-nomax',
        expect.objectContaining({ fuelMaxLines: 12 }),
      );
    });
    await waitFor(() => expect(listVehiclesMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByTestId('missing-fuel-max-lines-v-nomax')).not.toBeInTheDocument());
  });

  it('la lista marca «Falta registrar la capacidad» solo en los vehículos sin capacidad', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        { ...baseVehicle, id: 'v-old', plate: 'OLD-001', passengerCapacity: null },
        { ...baseVehicle, id: 'v-ok', plate: 'OKK-002', passengerCapacity: 5 },
      ],
      total: 2,
    });
    renderScreen();

    expect(await screen.findByText('OLD-001')).toBeInTheDocument();
    expect(screen.getByTestId('missing-capacity-v-old')).toHaveTextContent('Falta registrar la capacidad');
    expect(screen.queryByTestId('missing-capacity-v-ok')).not.toBeInTheDocument();
  });

  it('permite completar la capacidad desde la lista reutilizando la edición', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [{ ...baseVehicle, id: 'v-old', plate: 'OLD-001', passengerCapacity: null }],
      total: 1,
    });
    updateVehicleMock.mockResolvedValue({ id: 'v-old' });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Completar capacidad de OLD-001' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Falta registrar la capacidad de este vehículo/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    await waitFor(() => {
      expect(updateVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        'v-old',
        expect.objectContaining({ passengerCapacity: 9 }),
      );
    });
  });

  it('Respuestas 2026-10-20 #3-#4: editar un vehículo antiguo exige completar la capacidad (nunca 0) y la guarda', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [{ ...baseVehicle, id: 'v-old', plate: 'OLD-001', passengerCapacity: null }],
      total: 1,
    });
    updateVehicleMock.mockResolvedValue({ id: 'v-old' });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    expect(screen.getByLabelText(/^Capacidad de pasajeros/)).toBeRequired();
    fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), { target: { value: 'Navara' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    expect(
      await screen.findByText('Indique cuántos pasajeros admite el vehículo (capacidad de pasajeros, de 1 a 60).'),
    ).toBeInTheDocument();
    expect(updateVehicleMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    expect(await screen.findByText('La capacidad de pasajeros debe ser un entero entre 1 y 60.')).toBeInTheDocument();
    expect(updateVehicleMock).not.toHaveBeenCalled();
  });

  it('el año admite el rango de la API (1950..2100) y muestra la ayuda de garantía/combustible', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [{ ...baseVehicle, id: 'v-ok', plate: 'OKK-002', passengerCapacity: 5 }],
      total: 1,
    });
    updateVehicleMock.mockResolvedValue({ id: 'v-ok' });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    expect(screen.getAllByText('Si no lo sabe, se le avisará al reservar o alquilar este vehículo.')).toHaveLength(2);
    fireEvent.change(screen.getByLabelText(/^Año/), { target: { value: '1985' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => {
      expect(updateVehicleMock).toHaveBeenCalledWith('fake-id-token', 'v-ok', expect.objectContaining({ year: 1985 }));
    });
  });

  it('no permite vaciar la capacidad de un vehículo que ya la tenía', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [{ ...baseVehicle, id: 'v-ok', plate: 'OKK-002', passengerCapacity: 5 }],
      total: 1,
    });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    expect(
      await screen.findByText('Indique cuántos pasajeros admite el vehículo (capacidad de pasajeros, de 1 a 60).'),
    ).toBeInTheDocument();
    expect(updateVehicleMock).not.toHaveBeenCalled();
  });

  it('garantía y precio del combustible son editables después del alta', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [{ ...baseVehicle, id: 'v-ok', plate: 'OKK-002', passengerCapacity: 5 }],
      total: 1,
    });
    updateVehicleMock.mockResolvedValue({ id: 'v-ok' });
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText(/^Garantía/), { target: { value: '600' } });
    fireEvent.change(screen.getByLabelText(/^Precio del combustible/), { target: { value: '5.2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    await waitFor(() => {
      expect(updateVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        'v-ok',
        expect.objectContaining({ depositMinimum: 600, fuelPrice: 5.2, passengerCapacity: 5 }),
      );
    });
  });

  it('axe: lista con aviso de capacidad y modal de registro sin violaciones', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [{ ...baseVehicle, id: 'v-old', plate: 'OLD-001', passengerCapacity: null }],
      total: 1,
    });
    const { container } = renderScreen();
    await screen.findByTestId('missing-capacity-v-old');
    expect(await axe(container)).toHaveNoViolations();

    fireEvent.click(screen.getByText('+ Nuevo Vehículo'));
    await screen.findByRole('dialog');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('muestra avisos de falta tarifa de planes en las filas de vehículos (DEC-R1-FIX-001)', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          ...baseVehicle,
          id: 'v-no-rates',
          plate: 'NOR-001',
          dailyRate: null,
          rateNormal: null,
          ratePlus: null,
          rateLibre: null,
        },
      ],
      total: 1,
    });
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('missing-rate-normal-v-no-rates')).toBeInTheDocument());
    expect(screen.getByTestId('missing-rate-normal-v-no-rates')).toHaveTextContent('Falta tarifa del plan Normal');
    expect(screen.getByTestId('missing-rate-plus-v-no-rates')).toHaveTextContent('Falta tarifa del plan Plus');
    expect(screen.getByTestId('missing-rate-libre-v-no-rates')).toHaveTextContent('Falta tarifa del plan Libre');
  });
});
