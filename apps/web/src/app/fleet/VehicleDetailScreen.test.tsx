import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehicleDetailScreen } from './VehicleDetailScreen';
import { axe } from 'jest-axe';
import { FleetApiError, FleetCommandError } from './fleet-client';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

vi.mock('./VehicleDocumentsSection', () => ({
  VehicleDocumentsSection: () => <div data-testid="vehicle-documents-section" />,
}));

const getVehicleMock = vi.fn();
const updateVehicleStatusMock = vi.fn();
const updateVehicleMock = vi.fn();
const getWorkContextAssignmentsMock = vi.fn();

let canImpl: (module: string, action: string) => boolean = () => true;
vi.mock('../shared/useRolePermissions', () => ({
  useRolePermissions: () => ({ can: (module: string, action: string) => canImpl(module, action) }),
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
    getVehicle: (...args: unknown[]) => getVehicleMock(...args),
    updateVehicleStatus: (...args: unknown[]) => updateVehicleStatusMock(...args),
    updateVehicle: (...args: unknown[]) => updateVehicleMock(...args),
    listVehicleOperationalRecords: vi.fn().mockResolvedValue({ items: [] }),
    listVehicleOperationalReminders: vi.fn().mockResolvedValue({ items: [] }),
  };
});

const vehicleDigitalFileSectionProps = vi.fn();
vi.mock('./operational-formats/VehicleDigitalFileSection', () => ({
  VehicleDigitalFileSection: (props: unknown) => {
    vehicleDigitalFileSectionProps(props);
    return <div data-testid="vehicle-digital-file-section" />;
  },
}));

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

const oneAssignment = [
  { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
];

const sampleVehicle = {
  id: 'veh-1',
  organizationId: 'org-1',
  operatingCompanyId: 'c1',
  branchId: 'b1',
  plate: 'D0Y-704',
  brand: 'Toyota',
  model: 'Hilux',
  year: 2024,
  color: 'Blanco',
  category: 'PICK-UP 4X4',
  status: 'AVAILABLE',
  dailyRate: 350,
  depositMinimum: 800,
  passengerCapacity: 5,
  fuelPrice: 4.5,
  fuelPenaltyPerLine: 35,
  fuelMaxLines: 16,
  photoUrl: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function renderScreen(vehicleId = 'veh-1', extraState: Record<string, unknown> = {}) {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter
        initialEntries={[
          {
            pathname: `/flota/${vehicleId}`,
            state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central', ...extraState },
          },
        ]}
      >
        <Routes>
          <Route path="/flota/:id" element={<VehicleDetailScreen />} />
          <Route path="/flota" element={<div>Flota list</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  canImpl = () => true;
  getWorkContextAssignmentsMock.mockResolvedValue(oneAssignment);
  getVehicleMock.mockResolvedValue(sampleVehicle);
  updateVehicleStatusMock.mockResolvedValue({ ...sampleVehicle, status: 'MAINTENANCE' });
  updateVehicleMock.mockResolvedValue(sampleVehicle);
});

describe('VehicleDetailScreen', () => {
  it('abre el editor al llegar desde el aviso de datos faltantes (openEdit)', async () => {
    renderScreen('veh-1', { openEdit: true });
    expect(await screen.findByRole('dialog')).toHaveTextContent('Editar Vehículo');
  });

  it('no abre el editor si no llega openEdit', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  describe('tercera via notarial (DEC-ALQ-THIRDPATH-001)', () => {
    it('muestra si el vehiculo es elegible', async () => {
      getVehicleMock.mockResolvedValue({ ...sampleVehicle, thirdPathEligible: true });
      renderScreen();
      expect(await screen.findByTestId('third-path-eligible')).toHaveTextContent('Elegible');
    });

    it('Gerencia (FLEET.MANAGE_THIRD_PATH) edita la marca y se envia en el PATCH', async () => {
      renderScreen();
      await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: 'Editar vehículo' }));
      fireEvent.click(screen.getByLabelText(/Elegible para tercera vía notarial/));
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
      await waitFor(() =>
        expect(updateVehicleMock).toHaveBeenCalledWith(
          'fake-id-token',
          'veh-1',
          expect.objectContaining({ thirdPathEligible: true }),
        ),
      );
    });

    it('sin el permiso de la matriz no se ofrece la casilla ni se envia el campo', async () => {
      canImpl = (module, action) => !(module === 'FLEET' && action === 'MANAGE_THIRD_PATH');
      renderScreen();
      await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: 'Editar vehículo' }));
      expect(screen.queryByLabelText(/Elegible para tercera vía notarial/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
      await waitFor(() => expect(updateVehicleMock).toHaveBeenCalled());
      expect(updateVehicleMock.mock.calls[0][2]).not.toHaveProperty('thirdPathEligible');
    });
  });

  it('muestra estado LOADING mientras carga', () => {
    getVehicleMock.mockReturnValue(new Promise(() => { /* never resolves */ }));
    renderScreen();
    expect(screen.getByText(/cargando vehículo/i)).toBeInTheDocument();
  });

  it('muestra los datos del vehículo en estado READY', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getAllByText('D0Y-704').length).toBeGreaterThan(0);
    expect(screen.getByText(/S\/ 350\.00 \/ día/)).toBeInTheDocument();
    expect(screen.getByText('PICK-UP 4X4')).toBeInTheDocument();
    expect(screen.getByText('Año: 2024')).toBeInTheDocument();
    expect(screen.getByText('S/ 800.00')).toBeInTheDocument();
    expect(screen.getByText('Capacidad de pasajeros')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('indica «Falta registrar la capacidad» y "Sin registrar" el combustible cuando el vehículo no tiene esos datos', async () => {
    getVehicleMock.mockResolvedValue({ ...sampleVehicle, passengerCapacity: null, fuelPrice: null, depositMinimum: null });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getByText('Falta registrar la capacidad')).toBeInTheDocument();
    expect(screen.getByTestId('vehicle-seat-count')).toHaveTextContent('Sin registrar');
    expect(screen.getByTestId('vehicle-chassisSerial')).toHaveTextContent('Sin registrar');
  });

  it('muestra asientos y el video 360° en solo lectura', async () => {
    getVehicleMock.mockResolvedValue({
      ...sampleVehicle,
      seatCount: 7,
      video360Url: 'https://storage.googleapis.com/b/v360.mp4',
    });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getByTestId('vehicle-seat-count')).toHaveTextContent('7');
    expect(screen.getByRole('link', { name: 'Ver video 360°' })).toHaveAttribute(
      'href',
      'https://storage.googleapis.com/b/v360.mp4',
    );
  });

  it('no muestra el aviso cuando el vehículo ya tiene capacidad', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.queryByText('Falta registrar la capacidad')).not.toBeInTheDocument();
  });

  it('«Completar capacidad» abre la edición y guarda la capacidad', async () => {
    getVehicleMock.mockResolvedValue({ ...sampleVehicle, passengerCapacity: null });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Completar capacidad' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() =>
      expect(updateVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        'veh-1',
        expect.objectContaining({ passengerCapacity: 5 }),
      ),
    );
  });

  it('axe: detalle con aviso de capacidad faltante sin violaciones', async () => {
    getVehicleMock.mockResolvedValue({ ...sampleVehicle, passengerCapacity: null });
    const { container } = renderScreen();
    await screen.findByText('Falta registrar la capacidad');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('muestra el estado operativo actual', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getAllByText('Disponible').length).toBeGreaterThan(0);
  });

  it('permite cambiar el estado operativo vía el select', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByLabelText(/cambiar estado operativo/i)).toBeInTheDocument());
    const select = screen.getByLabelText(/cambiar estado operativo/i) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'MAINTENANCE' } });
    await waitFor(() =>
      expect(updateVehicleStatusMock).toHaveBeenCalledWith(
        'fake-id-token',
        'veh-1',
        expect.objectContaining({ status: 'MAINTENANCE', companyId: 'c1', branchId: 'b1' }),
      ),
    );
  });

  it('muestra RECOVERABLE_ERROR cuando getVehicle falla', async () => {
    getVehicleMock.mockRejectedValue(new Error('Network error'));
    renderScreen();
    await waitFor(() =>
      expect(screen.getByText(/no pudimos cargar este vehículo/i)).toBeInTheDocument(),
    );
  });

  it('muestra FORBIDDEN cuando el servidor devuelve 403', async () => {
    getVehicleMock.mockRejectedValue(new FleetApiError('Forbidden', 403));
    renderScreen();
    await waitFor(() =>
      expect(screen.getByText(/no tienes permisos para ver este vehículo/i)).toBeInTheDocument(),
    );
  });

  it('muestra error de estado cuando updateVehicleStatus falla', async () => {
    updateVehicleStatusMock.mockRejectedValue(
      new FleetCommandError(422, { code: 'INVALID_STATUS', detail: 'No se puede cambiar a ese estado.' }),
    );
    renderScreen();
    await waitFor(() => expect(screen.getByLabelText(/cambiar estado operativo/i)).toBeInTheDocument());
    const select = screen.getByLabelText(/cambiar estado operativo/i);
    fireEvent.change(select, { target: { value: 'MAINTENANCE' } });
    await waitFor(() =>
      expect(screen.getByRole('alert')).toBeInTheDocument(),
    );
  });

  it('HU-15: muestra mensaje claro de compromiso activo si se intenta cambiar a fuera de servicio (OUT_OF_SERVICE)', async () => {
    updateVehicleStatusMock.mockRejectedValue(
      new FleetCommandError(422, {
        code: 'VEHICLE_HAS_ACTIVE_COMMITMENT',
        detail: 'No se puede poner fuera de servicio el vehículo: tiene un contrato de alquiler activo.',
      }),
    );
    renderScreen();
    await waitFor(() => expect(screen.getByLabelText(/cambiar estado operativo/i)).toBeInTheDocument());
    const select = screen.getByLabelText(/cambiar estado operativo/i);
    fireEvent.change(select, { target: { value: 'OUT_OF_SERVICE' } });
    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toHaveTextContent(/tiene un contrato de alquiler activo/i);
    });
  });

  it('muestra el botón Editar vehículo', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /editar vehículo/i })).toBeInTheDocument();
  });

  it('tiene botón para volver a Flota', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /volver a la lista de flota/i })).toBeInTheDocument();
  });

  it('muestra avisos cuando faltan tarifas de planes (DEC-R1-FIX-001)', async () => {
    getVehicleMock.mockResolvedValue({
      ...sampleVehicle,
      dailyRate: null,
      rateNormal: null,
      ratePlus: null,
      rateLibre: null,
    });
    renderScreen();
    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    expect(screen.getByTestId('missing-rate-normal')).toHaveTextContent('Falta tarifa del plan Normal');
    expect(screen.getByTestId('missing-rate-plus')).toHaveTextContent('Falta tarifa del plan Plus');
    expect(screen.getByTestId('missing-rate-libre')).toHaveTextContent('Falta tarifa del plan Libre');
  });

  it('solo pasa canSubsanate true si el usuario tiene FLEET.SUBSANATE_OPERATIONAL_OBSERVATION (no por canWrite)', async () => {
    canImpl = (module: string, action: string) => {
      if (module === 'FLEET' && action === 'WRITE') return true;
      if (module === 'FLEET' && action === 'SUBSANATE_OPERATIONAL_OBSERVATION') return false;
      return true;
    };
    renderScreen();
    await waitFor(() => expect(screen.getByTestId('vehicle-digital-file-section')).toBeInTheDocument());
    expect(vehicleDigitalFileSectionProps).toHaveBeenCalledWith(
      expect.objectContaining({ canSubsanate: false }),
    );
  });

  it('muestra el único estado rojo «No disponible: ...» (sin badge verde) cuando el vehículo AVAILABLE está bloqueado operativamente', async () => {
    getVehicleMock.mockResolvedValue({
      ...sampleVehicle,
      id: 'veh-1',
      plate: 'D0Y-704',
      status: 'AVAILABLE',
      operationalAvailable: false,
      operationalBlockReason: 'No disponible: Formato 05 (RIO) con observación pendiente de subsanación',
    });
    renderScreen();

    await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
    const card = screen.getByText('Toyota Hilux').closest('[class*="vehicleCard"]')!;
    expect(within(card as HTMLElement).queryByText('Disponible')).not.toBeInTheDocument();
    const status = within(card as HTMLElement).getByTestId('vehicle-availability-status');
    expect(status).toHaveAttribute('data-availability', 'blocked');
    expect(status).toHaveTextContent('No disponible: Formato 05 (RIO) con observación pendiente de subsanación');
  });

  describe('transmisión (Fiorella 18-dic-2026)', () => {
    it('muestra «Mecánica» o «Automática» cuando el vehículo la tiene registrada', async () => {
      getVehicleMock.mockResolvedValue({ ...sampleVehicle, transmission: 'MANUAL' });
      renderScreen();
      await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
      expect(screen.getByTestId('vehicle-transmission')).toHaveTextContent('Mecánica');
      expect(screen.queryByTestId('btn-complete-transmission')).not.toBeInTheDocument();
    });

    it('sin valor muestra «Sin registrar» y permite completarla desde la edición', async () => {
      getVehicleMock.mockResolvedValue({ ...sampleVehicle, transmission: null });
      renderScreen();
      await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
      expect(screen.getByTestId('vehicle-transmission')).toHaveTextContent('Sin registrar');
      fireEvent.click(screen.getByTestId('btn-complete-transmission'));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      fireEvent.change(screen.getByTestId('vehicle-transmission-select'), { target: { value: 'AUTOMATIC' } });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
      await waitFor(() =>
        expect(updateVehicleMock).toHaveBeenCalledWith(
          'fake-id-token',
          'veh-1',
          expect.objectContaining({ transmission: 'AUTOMATIC' }),
        ),
      );
    });

    it('al editar un vehículo sin transmisión se puede guardar sin elegirla (no se envía el campo)', async () => {
      getVehicleMock.mockResolvedValue({ ...sampleVehicle, transmission: null });
      renderScreen('veh-1', { openEdit: true });
      expect(await screen.findByRole('dialog')).toHaveTextContent('Editar Vehículo');
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
      await waitFor(() => expect(updateVehicleMock).toHaveBeenCalled());
      expect(updateVehicleMock.mock.calls[0][2]).not.toHaveProperty('transmission');
    });

    it('sin permiso de escritura no ofrece completar la transmisión', async () => {
      canImpl = (module, action) => !(module === 'FLEET' && action === 'WRITE');
      getVehicleMock.mockResolvedValue({ ...sampleVehicle, transmission: null });
      renderScreen();
      await waitFor(() => expect(screen.getByText('Toyota Hilux')).toBeInTheDocument());
      expect(screen.queryByTestId('btn-complete-transmission')).not.toBeInTheDocument();
    });
  });
});

