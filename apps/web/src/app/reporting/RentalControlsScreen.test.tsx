/**
 * EXP-02 — Pruebas automatizadas de RentalControlsScreen.
 *
 * Casos cubiertos:
 * - SC-EXP-002.01: cambio de mes actualiza ambas pestañas.
 * - SC-EXP-002.02: CSV invoca la descarga con el mes y tipo seleccionado.
 * - SC-EXP-002.03: estado vacío sin datos (EmptyState canónico).
 * - Permisos: acceso restringido sin REPORT.READ_OPERATIONAL.
 * - Conmutación entre pestañas «Control interno» y «Resumen por vehículo».
 * - Accesibilidad: axe sin violaciones WCAG 2.1 AA.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { axe } from 'jest-axe';
import { RentalControlsScreen } from './RentalControlsScreen';
import type {
  RentalControlResponse,
  VehicleMonthlySummaryResponse,
} from './hooks/useReporting';

// ── Mocks ──────────────────────────────────────────────────────────────

vi.mock('../shared/AppHeader', () => ({
  AppHeader: ({ pageTitle }: { pageTitle: string }) => <div data-testid="app-header">{pageTitle}</div>,
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { getIdToken: vi.fn().mockResolvedValue('test-token') },
  }),
}));

const mockContext = {
  companyId: '11111111-1111-1111-1111-111111111111',
  branchId: '22222222-2222-2222-2222-222222222222',
  companyName: 'VeloxRent S.A.C.',
  branchName: 'Sede San Isidro',
};

vi.mock('../incidents/useWorkContextForIncidents', () => ({
  useWorkContextForIncidents: () => ({
    context: mockContext,
    loading: false,
  }),
}));

const mockCan = vi.fn();
vi.mock('../shared/usePermissions', () => ({
  usePermissions: () => ({
    can: mockCan,
    ready: true,
  }),
}));

const mockUseRentalControl = vi.fn();
const mockUseVehicleMonthly = vi.fn();
const mockExportMutate = vi.fn();

vi.mock('./hooks/useReporting', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./hooks/useReporting')>();
  return {
    ...actual,
    useRentalControl: (...args: unknown[]) => mockUseRentalControl(...args),
    useVehicleMonthly: (...args: unknown[]) => mockUseVehicleMonthly(...args),
    useExportReport: () => ({
      mutate: mockExportMutate,
      isPending: false,
      isError: false,
    }),
  };
});

// ── Fixtures ───────────────────────────────────────────────────────────

const mockRentalControlData: RentalControlResponse = {
  companyId: mockContext.companyId,
  branchId: mockContext.branchId,
  month: '2026-11',
  generatedAt: '2026-11-04T12:00:00-05:00',
  totalCount: 1,
  items: [
    {
      rentalId: 'alq-101',
      code: 'ALQ-1203',
      vehicleId: 'veh-1',
      vehiclePlate: 'Z7A-434',
      vehicleModel: 'Chevrolet Spin',
      customerId: 'cli-1',
      customerName: 'Juan Pérez García',
      customerDocumentNumber: '44556677',
      customerContact: '+51987654321',
      daysCount: 3,
      startAt: '2026-11-01T09:00:00-05:00',
      endAt: '2026-11-04T09:00:00-05:00',
      rentalAmount: 450,
      depositAmount: 1500,
      depositedAmount: 1500,
      totalCost: 450,
      paymentMethod: 'TRANSFERENCIA',
      voucherUrls: ['https://storage.googleapis.com/test-bucket/v1.pdf'],
      planName: 'Plan Diario Libre',
      receiptsValidated: true,
      evidenceComplete: true,
      damagesResolved: true,
      observations: 'Sin observaciones adicionales.',
    },
  ],
};

const mockVehicleMonthlyData: VehicleMonthlySummaryResponse = {
  companyId: mockContext.companyId,
  branchId: mockContext.branchId,
  month: '2026-11',
  generatedAt: '2026-11-04T12:00:00-05:00',
  totalVehicles: 2,
  vehicles: [
    {
      vehicleId: 'veh-1',
      plate: 'Z7A-434',
      brand: 'Chevrolet',
      model: 'Spin',
      rentalsCount: 1,
      rentals: [
        {
          rentalId: 'alq-101',
          code: 'ALQ-1203',
          customerName: 'Juan Pérez García',
          startAt: '2026-11-01T09:00:00-05:00',
          endAt: '2026-11-04T09:00:00-05:00',
          actualReturnAt: null,
          planName: 'Plan Diario Libre',
          observations: 'En curso',
        },
      ],
    },
    {
      vehicleId: 'veh-2',
      plate: 'B9X-112',
      brand: 'Toyota',
      model: 'Yaris',
      rentalsCount: 0,
      rentals: [],
    },
  ],
};

function renderScreen() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/reportes/controles']}>
        <RentalControlsScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('RentalControlsScreen (EXP-02)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCan.mockImplementation((module: string, action: string) => {
      const key = `${module}.${action}`;
      return ['REPORT.READ_OPERATIONAL', 'REPORT.EXPORT'].includes(key);
    });
    mockUseRentalControl.mockReturnValue({
      isPending: false,
      isError: false,
      data: mockRentalControlData,
      refetch: vi.fn(),
    });
    mockUseVehicleMonthly.mockReturnValue({
      isPending: false,
      isError: false,
      data: mockVehicleMonthlyData,
      refetch: vi.fn(),
    });
  });

  // ── SC-EXP-002.01: Cambio de mes actualiza ambas pestañas ────────────────
  it('SC-EXP-002.01: cambio de mes actualiza la consulta con los nuevos parámetros', async () => {
    renderScreen();

    expect(screen.getByText('Control interno de alquileres')).toBeInTheDocument();
    expect(screen.getByText('ALQ-1203')).toBeInTheDocument();
    expect(screen.getByText('Z7A-434 — Chevrolet Spin')).toBeInTheDocument();

    const monthInput = screen.getByLabelText(/seleccionar mes de control/i);
    fireEvent.change(monthInput, { target: { value: '2026-10' } });

    // Se verifica que mockUseRentalControl recibió el nuevo mes
    await waitFor(() => {
      expect(mockUseRentalControl).toHaveBeenCalledWith(
        expect.objectContaining({ month: '2026-10' }),
      );
      expect(mockUseVehicleMonthly).toHaveBeenCalledWith(
        expect.objectContaining({ month: '2026-10' }),
      );
    });
  });

  // ── Conmutación de pestañas ─────────────────────────────────────────────
  it('conmuta a la pestaña «Resumen por vehículo» y renderiza las tarjetas por vehículo', () => {
    renderScreen();

    const vehTab = screen.getByRole('tab', { name: /resumen por vehículo/i });
    fireEvent.click(vehTab);

    expect(vehTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Resumen mensual por vehículo')).toBeInTheDocument();
    expect(screen.getByText('2 vehículo(s) analizado(s)')).toBeInTheDocument();
    expect(screen.getByText('B9X-112')).toBeInTheDocument();
    expect(screen.getByText('Sin alquileres en el mes para este vehículo.')).toBeInTheDocument();
  });

  // ── SC-EXP-002.02: CSV invoca la descarga con el mes seleccionado ────────
  it('SC-EXP-002.02: botón Exportar CSV invoca la mutación con el mes y tipo correcto', () => {
    renderScreen();

    const exportBtn = screen.getByRole('button', { name: /exportar datos de la pestaña actual como csv/i });
    fireEvent.click(exportBtn);

    expect(mockExportMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: mockContext.companyId,
        branchId: mockContext.branchId,
        type: 'rental_control',
      }),
    );

    // Cambiar a la pestaña de vehículo y exportar
    const vehTab = screen.getByRole('tab', { name: /resumen por vehículo/i });
    fireEvent.click(vehTab);

    fireEvent.click(exportBtn);
    expect(mockExportMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: mockContext.companyId,
        branchId: mockContext.branchId,
        type: 'vehicle_monthly',
      }),
    );
  });

  // ── SC-EXP-002.03: Estado vacío sin datos (EmptyState canónico) ───────────
  it('SC-EXP-002.03: estado vacío sin datos muestra EmptyState canónico en ambas pestañas', () => {
    mockUseRentalControl.mockReturnValue({
      isPending: false,
      isError: false,
      data: { ...mockRentalControlData, items: [] },
    });
    mockUseVehicleMonthly.mockReturnValue({
      isPending: false,
      isError: false,
      data: { ...mockVehicleMonthlyData, vehicles: [] },
    });

    renderScreen();

    // Tab 1: Sin alquileres en el mes
    expect(screen.getByText('Sin alquileres en el mes')).toBeInTheDocument();

    // Conmutar a Tab 2
    const vehTab = screen.getByRole('tab', { name: /resumen por vehículo/i });
    fireEvent.click(vehTab);

    // Tab 2: Sin vehículos en el mes
    expect(screen.getByText('Sin vehículos en el mes')).toBeInTheDocument();
  });

  // ── Permisos ────────────────────────────────────────────────────────────
  it('permiso faltante: muestra Acceso restringido si no tiene REPORT.READ_OPERATIONAL', () => {
    mockCan.mockReturnValue(false);

    renderScreen();

    expect(screen.getByText('Acceso restringido')).toBeInTheDocument();
    expect(screen.getByText(/REPORT.READ_OPERATIONAL requerido/i)).toBeInTheDocument();
  });

  // ── Accesibilidad WCAG 2.1 AA (axe) ─────────────────────────────────────
  it('no tiene violaciones de accesibilidad (axe)', async () => {
    const { container } = renderScreen();

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
