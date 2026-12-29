import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FleetListScreen } from './FleetListScreen';
import { FleetApiError } from './fleet-client';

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
const requestPhotoUploadSessionMock = vi.fn();
const uploadPhotoToGcsMock = vi.fn();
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
    requestPhotoUploadSession: (...args: unknown[]) => requestPhotoUploadSessionMock(...args),
    uploadPhotoToGcs: (...args: unknown[]) => uploadPhotoToGcsMock(...args),
  };
});

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

const oneAssignment = [
  { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
];

function renderScreen() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/flota',
            state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
          },
        ]}
      >
        <Routes>
          <Route path="/flota" element={<FleetListScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('FleetListScreen', () => {
  beforeEach(() => {
    listVehiclesMock.mockReset();
    createVehicleMock.mockReset();
    updateVehicleStatusMock.mockReset();
    updateVehicleMock.mockReset();
    requestPhotoUploadSessionMock.mockReset();
    uploadPhotoToGcsMock.mockReset();
    getWorkContextAssignmentsMock.mockReset().mockResolvedValue(oneAssignment);
  });

  it('muestra la tabla de vehículos con sus datos y badges de estado', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          id: 'v-1',
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          plate: 'ABC-123',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2024,
          color: 'Blanco',
          category: 'PICKUP',
          status: 'AVAILABLE',
          dailyRate: 250,
          photoUrl: null,
          createdAt: '2026-09-28T12:00:00.000Z',
          updatedAt: '2026-09-28T12:00:00.000Z',
        },
      ],
      total: 1,
    });

    renderScreen();

    expect(await screen.findByText('ABC-123')).toBeInTheDocument();
    expect(screen.getByText('Toyota Hilux')).toBeInTheDocument();
    expect(screen.getByText('Pick-up')).toBeInTheDocument();
    expect(screen.getByText('S/ 250.00')).toBeInTheDocument();
    expect(screen.getAllByText('Disponible').length).toBeGreaterThan(0);
    expect(screen.getByText('+ Nuevo Vehículo')).toBeInTheDocument();
  });

  it('Fiorella 18-dic: la lista muestra la transmisión de cada vehículo o «Transmisión sin registrar»', async () => {
    const base = {
      organizationId: 'org-1',
      operatingCompanyId: 'c1',
      branchId: 'b1',
      brand: 'Toyota',
      color: 'Blanco',
      category: 'PICKUP',
      status: 'AVAILABLE',
      dailyRate: 250,
      photoUrl: null,
      createdAt: '2026-09-28T12:00:00.000Z',
      updatedAt: '2026-09-28T12:00:00.000Z',
    };
    listVehiclesMock.mockResolvedValue({
      items: [
        { ...base, id: 'v-1', plate: 'ABC-123', model: 'Hilux', transmission: 'MANUAL' },
        { ...base, id: 'v-2', plate: 'DEF-456', model: 'Yaris', transmission: 'AUTOMATIC' },
        { ...base, id: 'v-3', plate: 'GHI-789', model: 'Rav4', transmission: null },
      ],
      total: 3,
    });
    renderScreen();

    expect(await screen.findByText('ABC-123')).toBeInTheDocument();
    expect(screen.getByTestId('transmission-v-1')).toHaveTextContent('Mecánica');
    expect(screen.getByTestId('transmission-v-2')).toHaveTextContent('Automática');
    expect(screen.getByTestId('transmission-v-3')).toHaveTextContent('Transmisión sin registrar');
  });

  it('muestra el estado vacío cuando no hay vehículos', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    renderScreen();

    expect(
      await screen.findByText('Todavía no hay vehículos registrados en la flota de esta empresa.'),
    ).toBeInTheDocument();
  });

  it('muestra error recuperable si la API falla', async () => {
    listVehiclesMock.mockRejectedValue(new Error('Network error'));
    renderScreen();

    expect(
      await screen.findByText(/No pudimos cargar el catálogo de flota vehicular/),
    ).toBeInTheDocument();
  });

  it('muestra estado FORBIDDEN si la API devuelve 403', async () => {
    listVehiclesMock.mockRejectedValue(new FleetApiError('Forbidden', 403));
    renderScreen();

    expect(
      await screen.findByText(/No tienes permisos para ver la flota de esta sede o empresa/),
    ).toBeInTheDocument();
  });

  it('aplica debounce al escribir en el buscador', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    renderScreen();

    const searchInput = screen.getByLabelText('Buscar vehículos');
    fireEvent.change(searchInput, { target: { value: 'H' } });
    fireEvent.change(searchInput, { target: { value: 'Hi' } });
    fireEvent.change(searchInput, { target: { value: 'Hilux' } });

    await waitFor(() => {
      const lastCall = listVehiclesMock.mock.calls[listVehiclesMock.mock.calls.length - 1];
      expect(lastCall?.[1]).toMatchObject({ search: 'Hilux' });
    });

    expect(listVehiclesMock.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('permite filtrar por estado', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    renderScreen();

    const select = screen.getByLabelText('Filtrar por estado');
    fireEvent.change(select, { target: { value: 'MAINTENANCE' } });

    await waitFor(() => {
      const lastCall = listVehiclesMock.mock.calls[listVehiclesMock.mock.calls.length - 1];
      expect(lastCall?.[1]).toMatchObject({ status: 'MAINTENANCE' });
    });
  });

  it('permite cambiar el estado de un vehículo directamente desde la tabla', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          id: 'v-1',
          plate: 'ABC-123',
          brand: 'Toyota',
          model: 'Hilux',
          category: 'PICKUP',
          status: 'AVAILABLE',
          dailyRate: 250,
          createdAt: '2026-09-28T12:00:00.000Z',
          updatedAt: '2026-09-28T12:00:00.000Z',
        },
      ],
      total: 1,
    });
    updateVehicleStatusMock.mockResolvedValue({ id: 'v-1', status: 'MAINTENANCE' });

    renderScreen();

    expect(await screen.findByText('ABC-123')).toBeInTheDocument();

    const changeStatusSelect = screen.getByLabelText('Cambiar estado de ABC-123');
    fireEvent.change(changeStatusSelect, { target: { value: 'MAINTENANCE' } });

    await waitFor(() => {
      expect(updateVehicleStatusMock).toHaveBeenCalledWith('fake-id-token', 'v-1', {
        companyId: 'c1',
        branchId: 'b1',
        status: 'MAINTENANCE',
      });
    });
  });

  it('abre el modal y registra un nuevo vehículo', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    createVehicleMock.mockResolvedValue({ id: 'v-new', plate: 'XYZ-789' });

    renderScreen();

    const newBtn = await screen.findByText('+ Nuevo Vehículo');
    fireEvent.click(newBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Registrar Vehículo' })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('ABC-123'), {
      target: { value: 'XYZ-789' },
    });
    fireEvent.change(screen.getByPlaceholderText('Toyota, Hyundai, Nissan...'), {
      target: { value: 'Hyundai' },
    });
    fireEvent.change(screen.getByTestId('vehicle-transmission-select'), { target: { value: 'MANUAL' } });
    fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), {
      target: { value: 'Tucson' },
    });
    fireEvent.change(screen.getByLabelText(/^Garantía/), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/^Máximo de líneas/), { target: { value: '16' } });
    fireEvent.change(screen.getByLabelText(/^Asientos/), { target: { value: '5' } });

    fireEvent.change(screen.getByLabelText(/^Multa combustible por línea/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    await waitFor(() => {
      expect(createVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        expect.objectContaining({
          companyId: 'c1',
          branchId: 'b1',
          plate: 'XYZ-789',
          brand: 'HYUNDAI',
          model: 'TUCSON',
          depositMinimum: 500,
          passengerCapacity: 5,
          seatCount: 5,
          fuelPenaltyPerLine: 12.5,
        }),
        expect.any(String),
      );
    });
  });

  it('DEC-FLT-CAP-001: no registra sin capacidad de pasajeros y explica la regla de negocio', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    renderScreen();

    fireEvent.click(await screen.findByText('+ Nuevo Vehículo'));
    fireEvent.change(screen.getByPlaceholderText('ABC-123'), { target: { value: 'XYZ-789' } });
    fireEvent.change(screen.getByPlaceholderText('Toyota, Hyundai, Nissan...'), { target: { value: 'Hyundai' } });
    fireEvent.change(screen.getByTestId('vehicle-transmission-select'), { target: { value: 'MANUAL' } });
    fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), { target: { value: 'Tucson' } });
    expect(screen.getByLabelText(/^Capacidad de pasajeros/)).toBeRequired();
    fireEvent.change(screen.getByLabelText(/^Máximo de líneas/), { target: { value: '16' } });
    fireEvent.change(screen.getByLabelText(/^Multa combustible por línea/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    expect(
      await screen.findByText('Indique cuántos pasajeros admite el vehículo (capacidad de pasajeros, de 1 a 60).'),
    ).toBeInTheDocument();
    expect(createVehicleMock).not.toHaveBeenCalled();
  });

  it('DEC-FLT-CAP-001: registra solo con capacidad; garantía y precio del combustible son opcionales', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    createVehicleMock.mockResolvedValue({ id: 'v-new', plate: 'XYZ-789' });
    renderScreen();

    fireEvent.click(await screen.findByText('+ Nuevo Vehículo'));
    expect(screen.getByLabelText(/^Garantía/)).not.toBeRequired();
    expect(screen.getByLabelText(/^Asientos/)).not.toBeRequired();
    fireEvent.change(screen.getByPlaceholderText('ABC-123'), { target: { value: 'XYZ-789' } });
    fireEvent.change(screen.getByPlaceholderText('Toyota, Hyundai, Nissan...'), { target: { value: 'Hyundai' } });
    fireEvent.change(screen.getByTestId('vehicle-transmission-select'), { target: { value: 'MANUAL' } });
    fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), { target: { value: 'Tucson' } });
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText(/^Máximo de líneas/), { target: { value: '16' } });
    fireEvent.change(screen.getByLabelText(/^Multa combustible por línea/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    await waitFor(() => {
      expect(createVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        expect.objectContaining({ passengerCapacity: 7, depositMinimum: undefined, seatCount: undefined }),
        expect.any(String),
      );
    });
  });

  it('F-05/G-05: rechaza capacidad fuera de 1..60 con mensaje claro', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    renderScreen();

    fireEvent.click(await screen.findByText('+ Nuevo Vehículo'));
    fireEvent.change(screen.getByPlaceholderText('ABC-123'), { target: { value: 'XYZ-789' } });
    fireEvent.change(screen.getByPlaceholderText('Toyota, Hyundai, Nissan...'), { target: { value: 'Hyundai' } });
    fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), { target: { value: 'Tucson' } });
    fireEvent.change(screen.getByLabelText(/^Garantía/), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '61' } });
    fireEvent.change(screen.getByLabelText(/^Máximo de líneas/), { target: { value: '16' } });
    fireEvent.change(screen.getByLabelText(/^Asientos/), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/^Multa combustible por línea/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    expect(await screen.findByText('La capacidad de pasajeros debe ser un entero entre 1 y 60.')).toBeInTheDocument();
    expect(createVehicleMock).not.toHaveBeenCalled();
  });

  it('flujo GCS: requestPhotoUploadSession → uploadPhotoToGcs → createVehicle con objectUrl', async () => {
    listVehiclesMock.mockResolvedValue({ items: [], total: 0 });
    createVehicleMock.mockResolvedValue({ id: 'v-gcs', plate: 'GCS-001' });
    requestPhotoUploadSessionMock.mockResolvedValue({
      uploadUrl: 'https://storage.googleapis.com/upload/signed-url',
      objectUrl: 'https://storage.googleapis.com/kairos-bucket/vehicles/photo.jpg',
    });
    uploadPhotoToGcsMock.mockResolvedValue(undefined);

    renderScreen();

    const newBtn = await screen.findByText('+ Nuevo Vehículo');
    fireEvent.click(newBtn);

    // Rellena campos obligatorios
    fireEvent.change(screen.getByPlaceholderText('ABC-123'), { target: { value: 'GCS-001' } });
    fireEvent.change(screen.getByPlaceholderText('Toyota, Hyundai, Nissan...'), {
      target: { value: 'Toyota' },
    });
    fireEvent.change(screen.getByTestId('vehicle-transmission-select'), { target: { value: 'MANUAL' } });
    fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), {
      target: { value: 'Hilux' },
    });
    fireEvent.change(screen.getByLabelText(/^Garantía/), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText(/^Máximo de líneas/), { target: { value: '16' } });
    fireEvent.change(screen.getByLabelText(/^Asientos/), { target: { value: '5' } });

    // Simula selección de archivo de foto
    const photoFile = new File(['fake-jpeg-data'], 'foto.jpg', { type: 'image/jpeg' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(fileInput, 'files', { value: [photoFile], configurable: true });
    fireEvent.change(fileInput);

    // Envía el formulario
    fireEvent.change(screen.getByLabelText(/^Multa combustible por línea/), { target: { value: '12.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    await waitFor(() => {
      expect(requestPhotoUploadSessionMock).toHaveBeenCalledWith(
        'fake-id-token',
        expect.objectContaining({
          companyId: 'c1',
          branchId: 'b1',
          contentType: 'image/jpeg',
        }),
      );
      expect(uploadPhotoToGcsMock).toHaveBeenCalledWith(
        'https://storage.googleapis.com/upload/signed-url',
        photoFile,
      );
      expect(createVehicleMock).toHaveBeenCalledWith(
        'fake-id-token',
        expect.objectContaining({
          photoUrl: 'https://storage.googleapis.com/kairos-bucket/vehicles/photo.jpg',
        }),
        expect.any(String),
      );
    });
  });

  it('muestra controles de foto y permite quitar la foto precargada en edición', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          id: 'v-edit',
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          plate: 'FOT-001',
          brand: 'Nissan',
          model: 'Frontier',
          year: 2023,
          color: 'Gris',
          category: 'PICKUP',
          status: 'AVAILABLE',
          dailyRate: 280,
          photoUrl: 'data:image/jpeg;base64,fakephotodata',
          createdAt: '2026-09-28T12:00:00.000Z',
          updatedAt: '2026-09-28T12:00:00.000Z',
        },
      ],
      total: 1,
    });

    renderScreen();

    expect(await screen.findByText('FOT-001')).toBeInTheDocument();

    // Clic en editar
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByAltText('Vista previa del vehículo')).toHaveAttribute(
      'src',
      'data:image/jpeg;base64,fakephotodata',
    );
    expect(screen.getByRole('button', { name: 'Cambiar foto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quitar foto' })).toBeInTheDocument();

    // Quitar la foto
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto' }));
    expect(screen.queryByAltText('Vista previa del vehículo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adjuntar foto' })).toBeInTheDocument();
  });

  it('renderiza data-label en cada celda para contexto visual y semántico en vista móvil (F-01)', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-1',
          plate: 'ABC-123',
          brand: 'Toyota',
          model: 'Yaris',
          year: 2022,
          category: 'SEDAN',
          status: 'AVAILABLE',
          dailyRate: 150,
          color: 'Blanco',
          passengerCapacity: 5,
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('ABC-123')).toBeInTheDocument();
    const row = screen.getByText('ABC-123').closest('tr')!;
    const cells = Array.from(row.querySelectorAll('td'));
    expect(cells.map((c) => c.getAttribute('data-label'))).toEqual([
      'Placa',
      'Vehículo',
      'Categoría',
      'Tarifa diaria',
      'Estado',
      'Estado manual',
      'Acciones',
    ]);
  });

  it('muestra un único estado rojo «No disponible: ...» (sin «Disponible» verde) cuando el vehículo tiene bloqueo operativo', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-blocked',
          plate: 'BLK-001',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2023,
          category: 'CAMIONETA',
          status: 'AVAILABLE',
          operationalAvailable: false,
          operationalBlockReason: 'No disponible: Formato 05 (RIO) con observación pendiente de subsanación',
          dailyRate: 250,
          color: 'Gris',
          passengerCapacity: 5,
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('BLK-001')).toBeInTheDocument();
    const row = screen.getByText('BLK-001').closest('tr')!;
    const statusCell = row.querySelector('td[data-label="Estado"]') as HTMLElement;
    expect(within(statusCell).queryByText('Disponible')).not.toBeInTheDocument();
    expect(within(statusCell).getByTestId('vehicle-availability-v-blocked')).toHaveAttribute('data-availability', 'blocked');
    expect(
      within(statusCell).getByText('No disponible: Formato 05 (RIO) con observación pendiente de subsanación'),
    ).toBeInTheDocument();
    // El selector manual conserva su valor, pero aclara que el vehículo está bloqueado para alquilar.
    const manualCell = row.querySelector('td[data-label="Estado manual"]') as HTMLElement;
    expect(within(manualCell).getByTestId('manual-status-note-v-blocked')).toHaveTextContent('Bloqueado para alquilar (ver Estado)');
  });

  it('no muestra la nota de bloqueo en el estado manual cuando el vehículo está disponible', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-free',
          plate: 'FRE-001',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2023,
          category: 'CAMIONETA',
          status: 'AVAILABLE',
          operationalAvailable: true,
          dailyRate: 250,
          color: 'Gris',
          passengerCapacity: 5,
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('FRE-001')).toBeInTheDocument();
    expect(screen.queryByTestId('manual-status-note-v-free')).not.toBeInTheDocument();
  });

  it('muestra el aviso rojo del FIVI cuando vence hoy y no bloquea la fila', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-fivi',
          plate: 'FIV-001',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2023,
          category: 'CAMIONETA',
          status: 'AVAILABLE',
          dailyRate: 250,
          color: 'Gris',
          passengerCapacity: 5,
          fiviStatus: 'VENCE_HOY',
          fiviDueAt: '2026-12-18T21:00:00.000Z',
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('FIV-001')).toBeInTheDocument();
    const label = screen.getByTestId('fivi-label-v-fivi');
    expect(label).toHaveTextContent('Haz el FIVI hoy antes de las 16:00; después no se podrá alquilar');
    const row = screen.getByText('FIV-001').closest('tr')!;
    expect(within(row.querySelector('td[data-label="Estado"]') as HTMLElement).getByText('Disponible')).toBeInTheDocument();
  });

  it('muestra el texto de FIVI vencido cuando el FIVI está vencido', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-fivi',
          plate: 'FIV-001',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2023,
          category: 'CAMIONETA',
          status: 'AVAILABLE',
          dailyRate: 250,
          color: 'Gris',
          passengerCapacity: 5,
          fiviStatus: 'VENCIDO',
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('FIV-001')).toBeInTheDocument();
    expect(screen.getByTestId('fivi-label-v-fivi')).toHaveTextContent('FIVI vencido: el vehículo no se puede alquilar hasta registrar el FIVI');
  });

  it('no muestra etiqueta de FIVI cuando está al día', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-fivi',
          plate: 'FIV-001',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2023,
          category: 'CAMIONETA',
          status: 'AVAILABLE',
          dailyRate: 250,
          color: 'Gris',
          passengerCapacity: 5,
          fiviStatus: 'AL_DIA',
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('FIV-001')).toBeInTheDocument();
    expect(screen.queryByTestId('fivi-label-v-fivi')).not.toBeInTheDocument();
  });

  it('no muestra etiqueta de FIVI cuando el API no envía fiviStatus', async () => {
    listVehiclesMock.mockResolvedValue({
      items: [
        {
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          branchId: 'b1',
          id: 'v-fivi',
          plate: 'FIV-001',
          brand: 'Toyota',
          model: 'Hilux',
          year: 2023,
          category: 'CAMIONETA',
          status: 'AVAILABLE',
          dailyRate: 250,
          color: 'Gris',
          passengerCapacity: 5,
        },
      ],
      total: 1,
    });
    renderScreen();

    expect(await screen.findByText('FIV-001')).toBeInTheDocument();
    expect(screen.queryByTestId('fivi-label-v-fivi')).not.toBeInTheDocument();
    expect(screen.queryByText(/FIVI/)).not.toBeInTheDocument();
  });
});
