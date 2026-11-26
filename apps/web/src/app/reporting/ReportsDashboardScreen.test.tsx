/**
 * REP-01 — Pruebas de componente para ReportsDashboardScreen.
 * Fuentes: BDD-REP-001, SDD-REP-001, TDD-REP-001, reporting.yaml v0.4.0.
 *
 * Estados cubiertos: tab por defecto, LOADING, READY con KPIs, cambio de tab,
 * validación de rango de fechas, botón de exportar CSV, permisos insuficientes.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReportsDashboardScreen } from './ReportsDashboardScreen';
import { ReportingApiError } from './reporting-errors';

// ── Mocks ──────────────────────────────────────────────────────────────

vi.mock('../shared/AppHeader', () => ({
  AppHeader: () => <div data-testid="app-header" />,
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { getIdToken: vi.fn().mockResolvedValue('test-token') },
  }),
}));

vi.mock('../incidents/useWorkContextForIncidents', () => ({
  useWorkContextForIncidents: vi.fn(),
}));

vi.mock('../shared/usePermissions', () => ({
  usePermissions: vi.fn(),
}));

const mockOperationalKpis = vi.fn();
const mockFinancialKpis = vi.fn();
const mockRoleIndicators = vi.fn();
const mockExportMutate = vi.fn();
let mockExportState: { isError?: boolean; error?: unknown } = {};

vi.mock('./hooks/useReporting', () => ({
  useOperationalKpis: (...args: unknown[]) => mockOperationalKpis(...args),
  useFinancialKpis: (...args: unknown[]) => mockFinancialKpis(...args),
  useRoleIndicators: (...args: unknown[]) => mockRoleIndicators(...args),
  useExportReport: () => ({
    mutate: mockExportMutate,
    isPending: false,
    ...mockExportState,
  }),
}));

// ── Importaciones después de mocks ─────────────────────────────────────

import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import { usePermissions } from '../shared/usePermissions';

const mockUseWorkContext = useWorkContextForIncidents as ReturnType<typeof vi.fn>;
const mockUsePermissions = usePermissions as ReturnType<typeof vi.fn>;

// ── Fixtures ───────────────────────────────────────────────────────────

const mockContext = {
  companyId: 'comp-1',
  branchId: 'branch-1',
  companyName: 'VeloxRent',
  branchName: 'Lima',
};

const mockOpKpis = {
  activeRentals: 12,
  pendingReturns: 3,
  availableVehicles: 20,
  activeReservations: 5,
  openIncidents: 2,
  fleetOccupancyRate: 0.37,
  dailyRentals: [
    { date: '2026-10-01', count: 4 },
    { date: '2026-10-02', count: 6 },
  ],
  recentActivity: [],
};

// ── Helpers ────────────────────────────────────────────────────────────

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

function renderScreen() {
  const qc = makeQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/reportes']}>
        <ReportsDashboardScreen />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setupAllPermissions() {
  mockUsePermissions.mockReturnValue({
    can: (module: string, action: string) => {
      const key = `${module}.${action}`;
      return [
        'REPORT.READ_OPERATIONAL',
        'REPORT.READ_FINANCIAL',
        'REPORT.EXPORT',
        'REPORT.READ_OWN_INDICATORS',
        'REPORT.READ_TEAM_INDICATORS',
      ].includes(key);
    },
  });
}

// ── Pruebas ────────────────────────────────────────────────────────────

describe('ReportsDashboardScreen (REP-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExportState = {};
    setupAllPermissions();
    mockUseWorkContext.mockReturnValue({ context: mockContext, loading: false });
    // Por defecto los hooks de KPIs retornan estado inactivo
    mockOperationalKpis.mockReturnValue({ isPending: false, isError: false, data: undefined });
    mockFinancialKpis.mockReturnValue({ isPending: false, isError: false, data: undefined });
    mockRoleIndicators.mockReturnValue({ isPending: false, isError: false, data: undefined });
  });

  it('tab "Operativo" está activo por defecto (aria-selected="true")', () => {
    renderScreen();
    const operativoTab = screen.getByRole('tab', { name: /operativo/i });
    expect(operativoTab).toHaveAttribute('aria-selected', 'true');
    const financieroTab = screen.getByRole('tab', { name: /financiero/i });
    expect(financieroTab).toHaveAttribute('aria-selected', 'false');
  });

  it('LOADING — muestra indicador de carga cuando el hook reporta isPending', async () => {
    mockOperationalKpis.mockReturnValue({ isPending: true, isError: false, data: undefined });

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/cargando kpis operativos/i)).toBeInTheDocument();
    });
  });

  it('READY — renderiza tarjetas KPI con los valores del hook', async () => {
    mockOperationalKpis.mockReturnValue({
      isPending: false,
      isError: false,
      data: { kpis: mockOpKpis },
    });

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Alquileres activos')).toBeInTheDocument();
    });

    expect(screen.getByText('12')).toBeInTheDocument(); // activeRentals
    expect(screen.getByText('3')).toBeInTheDocument();  // pendingReturns
    expect(screen.getByText('20')).toBeInTheDocument(); // availableVehicles
    expect(screen.getByText('5')).toBeInTheDocument();  // activeReservations
    expect(screen.getByText('2')).toBeInTheDocument();  // openIncidents
  });

  it('renderiza flota disponible real y línea informativa de bloqueados por pendientes', async () => {
    mockOperationalKpis.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        kpis: {
          ...mockOpKpis,
          activeRentals: 3,
          availableVehicles: 2,
          blockedVehicles: 2,
        },
      },
    });

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Flota disponible')).toBeInTheDocument();
    });

    const card = screen.getByText('Flota disponible').closest('div')!.parentElement!;
    expect(within(card).getByText('2')).toBeInTheDocument();
    expect(within(card).getByText('Bloqueados por pendientes: 2')).toBeInTheDocument();
  });

  it('muestra el total real de la flota del API y no la suma de segmentos', async () => {
    mockOperationalKpis.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        kpis: {
          ...mockOpKpis,
          activeRentals: 1,
          pendingReturns: 0,
          availableVehicles: 1,
          blockedVehicles: 1,
          totalVehicles: 4,
          rentedVehicles: 1,
        },
      },
    });

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('4 vehículos totales')).toBeInTheDocument();
    });
    expect(screen.queryByText('2 vehículos totales')).not.toBeInTheDocument();
  });

  it('cambio de tab — clic en "Financiero" conmuta el panel activo', async () => {
    renderScreen();

    const financieroTab = screen.getByRole('tab', { name: /financiero/i });
    fireEvent.click(financieroTab);

    expect(financieroTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /operativo/i })).toHaveAttribute('aria-selected', 'false');
  });

  it('validación rango — mostrar mensaje cuando el rango supera 90 días', async () => {
    renderScreen();

    const inputFrom = screen.getByLabelText(/desde/i);
    const inputTo = screen.getByLabelText(/hasta/i);

    fireEvent.change(inputFrom, { target: { value: '2026-01-01' } });
    fireEvent.change(inputTo, { target: { value: '2026-12-31' } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    expect(screen.getByRole('alert')).toHaveTextContent(/rango máximo/i);
  });

  it('exportar CSV — clic en botón llama a mutate del hook', async () => {
    renderScreen();

    const exportBtn = screen.getByRole('button', { name: /exportar datos como csv/i });
    fireEvent.click(exportBtn);

    expect(mockExportMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'comp-1',
        branchId: 'branch-1',
        type: 'combined',
      }),
    );
  });

  it('permisos insuficientes — muestra "Acceso restringido" si no tiene ningún permiso de reportes', () => {
    mockUsePermissions.mockReturnValue({ can: () => false });

    renderScreen();

    expect(screen.getByRole('alert')).toHaveTextContent(/acceso restringido/i);
  });

  it('sesión vencida / sin usuario — context null muestra estado sin KPIs (no crash)', () => {
    mockUseWorkContext.mockReturnValue({ context: null, loading: false });

    // No debe lanzar excepción y la pantalla debe renderizarse
    expect(() => renderScreen()).not.toThrow();
  });

  it('muestra el período aplicado e indica que ambos días se incluyen (hora de Lima)', () => {
    renderScreen();

    fireEvent.change(screen.getByLabelText(/desde/i), { target: { value: '2026-10-01' } });
    fireEvent.change(screen.getByLabelText(/hasta/i), { target: { value: '2026-10-11' } });

    expect(screen.getByText(/01\/10\/2026 al 11\/10\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/ambos días incluidos \(hora de Lima\)/i)).toBeInTheDocument();
  });

  it('envía dateFrom/dateTo (YYYY-MM-DD) a los hooks y exporta con el mismo rango', () => {
    renderScreen();

    fireEvent.change(screen.getByLabelText(/desde/i), { target: { value: '2026-10-01' } });
    fireEvent.change(screen.getByLabelText(/hasta/i), { target: { value: '2026-10-11' } });

    expect(mockFinancialKpis).toHaveBeenLastCalledWith(
      expect.objectContaining({ companyId: 'comp-1', branchId: 'branch-1', dateFrom: '2026-10-01', dateTo: '2026-10-11' }),
    );

    fireEvent.click(screen.getByRole('button', { name: /exportar datos como csv/i }));
    expect(mockExportMutate).toHaveBeenCalledWith(
      expect.objectContaining({ dateFrom: '2026-10-01', dateTo: '2026-10-11' }),
    );
  });

  it('rango inválido (inicio posterior al fin) no consulta (params null) y deshabilita exportar', () => {
    renderScreen();

    fireEvent.change(screen.getByLabelText(/desde/i), { target: { value: '2026-10-01' } });
    fireEvent.change(screen.getByLabelText(/hasta/i), { target: { value: '2026-10-11' } });
    fireEvent.change(screen.getByLabelText(/desde/i), { target: { value: '2026-10-12' } });

    expect(screen.getByRole('alert')).toHaveTextContent(/anterior o igual/i);
    expect(mockFinancialKpis).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('button', { name: /exportar datos como csv/i })).toBeDisabled();
  });

  it('fecha vaciada → pide seleccionar ambas fechas', () => {
    renderScreen();

    fireEvent.change(screen.getByLabelText(/desde/i), { target: { value: '' } });

    expect(screen.getByRole('alert')).toHaveTextContent(/selecciona la fecha de inicio y la fecha de fin/i);
  });

  it('error RANGE_EXCEEDS_MAX del backend en el tab financiero muestra el mensaje específico', () => {
    mockFinancialKpis.mockReturnValue({
      isPending: false,
      isError: true,
      error: new ReportingApiError('Error al cargar KPIs financieros', 400, 'RANGE_EXCEEDS_MAX'),
      data: undefined,
    });

    renderScreen();
    fireEvent.click(screen.getByRole('tab', { name: /financiero/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/rango máximo permitido es 90 días/i);
  });

  it('error genérico en KPIs mantiene el texto genérico', () => {
    mockOperationalKpis.mockReturnValue({ isPending: false, isError: true, error: new Error('x'), data: undefined });

    renderScreen();

    expect(screen.getByRole('alert')).toHaveTextContent(/no pudimos cargar los kpis operativos/i);
  });

  it('error de exportación INVALID_DATE se informa en pantalla', () => {
    mockExportState = { isError: true, error: new ReportingApiError('Error al exportar reporte', 400, 'INVALID_DATE') };

    renderScreen();

    expect(screen.getByRole('alert')).toHaveTextContent(/alguna de las fechas no es válida/i);
  });

  it('SC-REP-GAS-PERM-01 / 02 (Fase 2 Ítem A): oculta el bloque de gastos (incluida Planilla) en el tab Financiero si falta EXPENSE.READ, y lo muestra cuando posee ambos permisos', () => {
    const finData = {
      kpis: {
        rentalRevenue: 18500,
        depositsHeld: 7000,
        depositsReturned: 14000,
        depositsRetained: 1000,
        depositsPartiallyRetained: 450,
        netDepositsRetained: 1450,
      },
      expenses: {
        totalExpenses: 4500,
        byCategory: [
          {
            categoryId: 'cat-planilla',
            categoryName: 'Planilla',
            group: 'OTROS',
            amount: 4500,
            count: 1,
          },
        ],
        byVehicle: [],
        netIncomeReferential: 14000,
      },
    };
    mockFinancialKpis.mockReturnValue({ isPending: false, isError: false, data: finData });

    // 1. Con REPORT.READ_FINANCIAL pero SIN EXPENSE.READ (setupAllPermissions no incluye EXPENSE.READ)
    const { unmount } = renderScreen();
    fireEvent.click(screen.getByRole('tab', { name: /financiero/i }));
    expect(screen.getByLabelText('KPIs financieros')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gastos del periodo' })).toBeNull();
    expect(screen.queryByText('Planilla')).toBeNull();
    unmount();

    // 2. Con REPORT.READ_FINANCIAL y EXPENSE.READ
    mockUsePermissions.mockReturnValue({
      can: (module: string, action: string) =>
        ['REPORT.READ_OPERATIONAL', 'REPORT.READ_FINANCIAL', 'REPORT.EXPORT', 'EXPENSE.READ'].includes(
          `${module}.${action}`,
        ),
    });
    renderScreen();
    fireEvent.click(screen.getByRole('tab', { name: /financiero/i }));
    expect(screen.getByRole('heading', { name: 'Gastos del periodo' })).toBeInTheDocument();
    expect(screen.getByText('Planilla')).toBeInTheDocument();
  });

  it('Fase 2 Ítem D: renderiza pestaña "Indicadores por rol" si tiene permisos y permite alternar al panel', () => {
    mockRoleIndicators.mockReturnValue({
      isPending: false,
      isError: false,
      data: {
        companyId: 'comp-1',
        branchId: 'branch-1',
        dateFrom: '2026-10-01',
        dateTo: '2026-10-10',
        scope: 'TEAM',
        indicators: {
          customerService: {
            inquiriesAttended: 25,
            convertedInquiries: 10,
            unfollowedOpenInquiries: 4,
            conversionRate: 0.4,
          },
        },
        generatedAt: '2026-10-10T20:00:00Z',
      },
    });

    renderScreen();

    const indicadoresTab = screen.getByRole('tab', { name: /indicadores por rol/i });
    expect(indicadoresTab).toBeInTheDocument();
    expect(indicadoresTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(indicadoresTab);
    expect(indicadoresTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Indicadores de desempeño por rol')).toBeInTheDocument();
    expect(screen.getByText('Consultas atendidas')).toBeInTheDocument();
  });

  it('Fase 2 Ítem D: oculta pestaña "Indicadores por rol" si no tiene permisos de indicadores', () => {
    mockUsePermissions.mockReturnValue({
      can: (module: string, action: string) =>
        ['REPORT.READ_OPERATIONAL'].includes(`${module}.${action}`),
    });

    renderScreen();
    expect(screen.queryByRole('tab', { name: /indicadores por rol/i })).toBeNull();
  });
});
