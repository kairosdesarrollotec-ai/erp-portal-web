import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CorrectPlateModal } from './CorrectPlateModal';
import { normalizePlatePreview } from './plate-preview';
import { FleetCommandError, type FleetVehicle } from './fleet-client';
import { VehicleDetailScreen } from './VehicleDetailScreen';

vi.mock('./VehicleDocumentsSection', () => ({
  VehicleDocumentsSection: () => <div data-testid="vehicle-documents-section" />,
}));

const correctVehiclePlateMock = vi.fn();
const getVehicleMock = vi.fn();
const getWorkContextAssignmentsMock = vi.fn();

let canImpl: (module: string, action: string) => boolean = () => true;

vi.mock('../shared/useRolePermissions', () => ({
  useRolePermissions: () => ({ can: (module: string, action: string) => canImpl(module, action) }),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: {
      email: 'gerencia@veloxrent.pe',
      getIdToken: vi.fn().mockResolvedValue('fake-id-token'),
    },
  }),
}));

vi.mock('./fleet-client', async () => {
  const actual = await vi.importActual<typeof import('./fleet-client')>('./fleet-client');
  return {
    ...actual,
    correctVehiclePlate: (...args: unknown[]) => correctVehiclePlateMock(...args),
    getVehicle: (...args: unknown[]) => getVehicleMock(...args),
    listVehicleOperationalRecords: vi.fn().mockResolvedValue({ items: [] }),
    listVehicleOperationalReminders: vi.fn().mockResolvedValue({ items: [] }),
  };
});

vi.mock('./operational-formats/VehicleDigitalFileSection', () => ({
  VehicleDigitalFileSection: () => <div data-testid="vehicle-digital-file-section" />,
}));

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

const sampleVehicle = {
  id: 'veh-1',
  organizationId: 'org-1',
  operatingCompanyId: 'c1',
  branchId: 'b1',
  plate: 'DOY-704',
  brand: 'Toyota',
  model: 'Hilux',
  year: 2024,
  color: 'Blanco',
  category: 'PICKUP',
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
} as FleetVehicle;

describe('normalizePlatePreview (A3)', () => {
  it('normaliza a mayúsculas, inserta guion XXX-000 y convierte O en 0 en la parte numérica', () => {
    expect(normalizePlatePreview('abc123')).toBe('ABC-123');
    expect(normalizePlatePreview('d0y-7o4')).toBe('D0Y-704');
    expect(normalizePlatePreview('  a1b 2oO ')).toBe('A1B-200');
  });
});

describe('CorrectPlateModal (A3)', () => {
  beforeEach(() => {
    canImpl = () => true;
    correctVehiclePlateMock.mockReset();
    getVehicleMock.mockReset();
    getWorkContextAssignmentsMock.mockReset().mockResolvedValue([
      { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
    ]);
  });

  it('muestra placa actual, vista previa normalizada, exige motivo >= 5 y confirmación explícita antes de enviar', async () => {
    const updatedVehicle = { ...sampleVehicle, plate: 'D0Y-704' };
    correctVehiclePlateMock.mockResolvedValue(updatedVehicle);
    const onClose = vi.fn();
    const onSuccess = vi.fn();

    render(
      <CorrectPlateModal
        isOpen
        vehicle={sampleVehicle}
        companyId="c1"
        branchId="b1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(screen.getByTestId('correct-plate-current')).toHaveTextContent('DOY-704');
    const submitBtn = screen.getByTestId('correct-plate-submit');
    expect(submitBtn).toBeDisabled();

    // Escribir placa con 'o' en la parte numérica -> se normaliza a D0Y-704
    fireEvent.change(screen.getByTestId('correct-plate-input'), { target: { value: 'd0y7o4' } });
    expect(screen.getByTestId('correct-plate-preview')).toHaveTextContent('D0Y-704');

    // Motivo corto (< 5 caracteres) mantiene botón deshabilitado
    fireEvent.change(screen.getByTestId('correct-plate-reason'), { target: { value: 'Erro' } });
    fireEvent.click(screen.getByTestId('correct-plate-confirm-checkbox'));
    expect(submitBtn).toBeDisabled();

    // Motivo >= 5 caracteres habilita botón
    fireEvent.change(screen.getByTestId('correct-plate-reason'), {
      target: { value: 'Error de digitación: cero por letra O' },
    });
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);

    await waitFor(() =>
      expect(correctVehiclePlateMock).toHaveBeenCalledWith('fake-id-token', 'veh-1', {
        companyId: 'c1',
        branchId: 'b1',
        plate: 'D0Y-704',
        reason: 'Error de digitación: cero por letra O',
      }),
    );
    expect(onSuccess).toHaveBeenCalledWith(updatedVehicle);
    expect(onClose).toHaveBeenCalled();
  });

  it('muestra el detail real del API cuando correctVehiclePlate devuelve 409/422', async () => {
    correctVehiclePlateMock.mockRejectedValue(
      new FleetCommandError(409, {
        code: 'VEHICLE_PLATE_ALREADY_EXISTS',
        detail: 'Ya existe otro vehículo con la placa D0Y-704.',
      } as never),
    );
    const onClose = vi.fn();

    render(
      <CorrectPlateModal
        isOpen
        vehicle={sampleVehicle}
        companyId="c1"
        branchId="b1"
        onClose={onClose}
        onSuccess={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByTestId('correct-plate-input'), { target: { value: 'D0Y-704' } });
    fireEvent.change(screen.getByTestId('correct-plate-reason'), {
      target: { value: 'Corrección por error al registrar' },
    });
    fireEvent.click(screen.getByTestId('correct-plate-confirm-checkbox'));
    fireEvent.click(screen.getByTestId('correct-plate-submit'));

    expect(await screen.findByTestId('correct-plate-error')).toHaveTextContent(
      'Ya existe otro vehículo con la placa D0Y-704.',
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it('en VehicleDetailScreen solo ofrece «Corregir placa» con permiso FLEET.CORRECT_PLATE y refresca al confirmar', async () => {
    const corrected = { ...sampleVehicle, plate: 'D0Y-704' };
    getVehicleMock.mockResolvedValueOnce(sampleVehicle).mockResolvedValueOnce(corrected);
    correctVehiclePlateMock.mockResolvedValue(corrected);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/flota/veh-1',
              state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
            },
          ]}
        >
          <Routes>
            <Route path="/flota/:id" element={<VehicleDetailScreen />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const btn = await screen.findByTestId('btn-correct-plate');
    fireEvent.click(btn);
    expect(screen.getByRole('dialog')).toHaveTextContent('Corregir placa');

    fireEvent.change(screen.getByTestId('correct-plate-input'), { target: { value: 'D0Y-704' } });
    fireEvent.change(screen.getByTestId('correct-plate-reason'), { target: { value: 'Placa mal digitada en el alta' } });
    fireEvent.click(screen.getByTestId('correct-plate-confirm-checkbox'));
    fireEvent.click(screen.getByTestId('correct-plate-submit'));

    await waitFor(() => expect(getVehicleMock).toHaveBeenCalledTimes(2));
  });

  it('oculta «Corregir placa» en VehicleDetailScreen y en modo edición si falta permiso FLEET.CORRECT_PLATE', async () => {
    canImpl = (module, action) => !(module === 'FLEET' && action === 'CORRECT_PLATE');
    getVehicleMock.mockResolvedValue(sampleVehicle);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/flota/veh-1',
              state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
            },
          ]}
        >
          <Routes>
            <Route path="/flota/:id" element={<VehicleDetailScreen />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await screen.findByText('Toyota Hilux');
    expect(screen.queryByTestId('btn-correct-plate')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar vehículo' }));
    expect(screen.queryByTestId('btn-correct-plate-in-edit')).not.toBeInTheDocument();
  });
});
