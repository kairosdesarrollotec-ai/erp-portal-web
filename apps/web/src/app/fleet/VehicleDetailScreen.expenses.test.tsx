import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehicleDetailScreen } from './VehicleDetailScreen';
import { clearPermissions, setPermissions } from '../../test/permissions';

vi.mock('./VehicleDocumentsSection', () => ({
  VehicleDocumentsSection: () => <div data-testid="vehicle-documents-section" />,
}));

const getVehicleMock = vi.fn();
const getWorkContextAssignmentsMock = vi.fn();

const rioDenied = vi.hoisted(() => ({ value: false }));
vi.mock('../shared/useRolePermissions', () => ({
  useRolePermissions: () => ({
    can: (module: string, action: string) => !(rioDenied.value && module === 'FLEET' && action === 'VIEW_VEHICLE_OPERATIONAL_FORMAT'),
  }),
}));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { email: 'operaciones@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') } }),
}));
vi.mock('./fleet-client', async () => {
  const actual = await vi.importActual<typeof import('./fleet-client')>('./fleet-client');
  return {
    ...actual,
    getVehicle: (...args: unknown[]) => getVehicleMock(...args),
    listVehicleOperationalRecords: vi.fn().mockResolvedValue({ items: [] }),
    listVehicleOperationalReminders: vi.fn().mockResolvedValue({ items: [] }),
  };
});
vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));
vi.mock('./operational-formats/VehicleDigitalFileSection', () => ({
  VehicleDigitalFileSection: () => <div data-testid="vehicle-digital-file-section" />,
}));
vi.mock('../expenses/VehicleExpensesTab', () => ({
  VehicleExpensesTab: ({ vehicleId, vehiclePlate }: { vehicleId: string; vehiclePlate: string }) => (
    <div data-testid="vehicle-expenses-tab">{vehicleId}:{vehiclePlate}</div>
  ),
}));

const vehicle = {
  id: 'veh-1', organizationId: 'org-1', operatingCompanyId: 'c1', branchId: 'b1', plate: 'D0Y-704', brand: 'Toyota', model: 'Hilux',
  year: 2024, color: 'Blanco', category: 'PICK-UP 4X4', status: 'AVAILABLE', dailyRate: 350, depositMinimum: 800, passengerCapacity: 5,
  fuelPrice: 4.5, photoUrl: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
};

function renderScreen() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <MemoryRouter initialEntries={[{ pathname: '/flota/veh-1', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } }]}>
        <Routes>
          <Route path="/flota/:id" element={<VehicleDetailScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('VehicleDetailScreen — pestaña Gastos', () => {
  beforeEach(() => {
    rioDenied.value = false;
    getVehicleMock.mockReset();
    getVehicleMock.mockResolvedValue(vehicle);
    getWorkContextAssignmentsMock.mockResolvedValue([
      { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' },
    ]);
    clearPermissions();
  });

  it('sin EXPENSE.READ ni permiso RIO no hay pestañas y la ficha queda como antes', async () => {
    rioDenied.value = true;
    setPermissions(['FLEET.READ']);
    renderScreen();
    expect(await screen.findByText('Toyota Hilux')).toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Secciones del vehículo' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Gastos' })).toBeNull();
    expect(screen.getByTestId('vehicle-digital-file-section')).toBeInTheDocument();
  });

  it('con EXPENSE.READ aparece la pestaña «Gastos» y alterna con la ficha', async () => {
    setPermissions(['EXPENSE.READ']);
    renderScreen();
    expect(await screen.findByText('Toyota Hilux')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Ficha' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByTestId('vehicle-expenses-tab')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Gastos' }));
    expect(screen.getByTestId('vehicle-expenses-tab')).toHaveTextContent('veh-1:D0Y-704');
    expect(screen.getByRole('tab', { name: 'Gastos' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Toyota Hilux')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Ficha' }));
    expect(screen.getByText('Toyota Hilux')).toBeInTheDocument();
  });
});
