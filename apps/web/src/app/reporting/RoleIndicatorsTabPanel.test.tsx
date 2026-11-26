import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { RoleIndicatorsTabPanel } from './RoleIndicatorsTabPanel';
import type { RoleIndicatorsResponse } from './hooks/useReporting';

const mockData: RoleIndicatorsResponse = {
  companyId: 'comp-1',
  branchId: 'branch-1',
  dateFrom: '2026-10-01',
  dateTo: '2026-10-10',
  scope: 'TEAM',
  indicators: {
    customerService: {
      inquiriesAttended: 25,
      convertedInquiries: 10,
      unfollowedOpenInquiries: 3,
      conversionRate: 0.4,
    },
    administrative: {
      formalizedRentals: 8,
      closedFilesCompleteness100: 6,
      totalClosedRentals: 7,
      closedFilesCompletenessRate: 0.8571,
      returnsClosedWithin24h: 5,
      returnsEvaluated: 6,
      returnsWithoutReferenceDate: 1,
      returnsClosedWithin24hRate: 0.8333,
      pendingPayments: {
        unvalidatedReservations: {
          count: 11,
          averageAgeDays: 4.5,
          oldestAgeDays: 8.0,
        },
        unsettledDeposits: {
          count: 2,
          averageAgeDays: 3.0,
          oldestAgeDays: 6.0,
        },
        pendingSaleRefunds: {
          count: 9,
          averageAgeDays: 2.0,
          oldestAgeDays: 2.0,
        },
      },
    },
    operational: {
      openIncidents: 4,
      averageIncidentResolutionHours: 18.5,
      averageObservationClosureHours: 12.0,
    },
  },
  generatedAt: '2026-10-10T20:00:00Z',
};

describe('RoleIndicatorsTabPanel (Fase 2 Ítem D)', () => {
  it('SC-ROL-WEB-01: muestra mensaje de acceso denegado si no tiene ningún permiso', () => {
    render(
      <RoleIndicatorsTabPanel
        canReadOwn={false}
        canReadTeam={false}
        isPending={false}
        isError={false}
        data={undefined}
        roleFilter="ALL"
        onRoleFilterChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/sin acceso a los indicadores por rol/i)).toBeInTheDocument();
    expect(screen.getByText(/REPORT.READ_OWN_INDICATORS o REPORT.READ_TEAM_INDICATORS/i)).toBeInTheDocument();
  });

  it('SC-ROL-WEB-02: muestra estado de carga cuando isPending es true', () => {
    render(
      <RoleIndicatorsTabPanel
        canReadOwn={true}
        canReadTeam={false}
        isPending={true}
        isError={false}
        data={undefined}
        roleFilter="ALL"
        onRoleFilterChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/cargando indicadores por rol/i)).toBeInTheDocument();
  });

  it('SC-ROL-WEB-03: muestra mensaje de error cuando isError es true', () => {
    render(
      <RoleIndicatorsTabPanel
        canReadOwn={true}
        canReadTeam={false}
        isPending={false}
        isError={true}
        errorMessage="Error de rango de fechas"
        data={undefined}
        roleFilter="ALL"
        onRoleFilterChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/error de rango de fechas/i)).toBeInTheDocument();
  });

  it('SC-ROL-WEB-04: muestra todas las secciones de rol con la lista exacta aprobada y badge de ámbito TEAM', () => {
    render(
      <RoleIndicatorsTabPanel
        canReadOwn={false}
        canReadTeam={true}
        isPending={false}
        isError={false}
        data={mockData}
        roleFilter="ALL"
        onRoleFilterChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/ámbito: equipo \(sede\)/i)).toBeInTheDocument();

    // 1. Atención al cliente
    expect(screen.getByText('Consultas atendidas')).toBeInTheDocument();
    expect(screen.getByText('25')).toBeInTheDocument();
    expect(screen.getByText('Consultas convertidas')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('Consultas abiertas sin seguimiento')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    // 2. Administrativo
    expect(screen.getByText('Alquileres formalizados')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('Expedientes completos al cierre')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(screen.getByText('Devoluciones cerradas en 24 h')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText(/sin fecha ref/i)).toBeInTheDocument();

    // Pagos pendientes
    expect(screen.getByText('Pagos pendientes con antigüedad')).toBeInTheDocument();
    expect(screen.getByText('Reservas sin pago validado')).toBeInTheDocument();
    expect(screen.getByText('Garantías sin liquidar')).toBeInTheDocument();
    expect(screen.getByText('Reembolsos por venta pendientes')).toBeInTheDocument();

    // 3. Operativo
    expect(screen.getByText('Incidencias abiertas')).toBeInTheDocument();
    expect(screen.getByText('Tiempo de cierre de incidencias')).toBeInTheDocument();
    expect(screen.getByText('18.5 h')).toBeInTheDocument();
  });

  it('SC-ROL-WEB-05: muestra badge de ámbito Individual cuando scope es OWN', () => {
    render(
      <RoleIndicatorsTabPanel
        canReadOwn={true}
        canReadTeam={false}
        isPending={false}
        isError={false}
        data={{ ...mockData, scope: 'OWN' }}
        roleFilter="ALL"
        onRoleFilterChange={vi.fn()}
      />,
    );

    expect(screen.getByText(/ámbito: individual/i)).toBeInTheDocument();
    expect(screen.getByText('Cerradas por el usuario')).toBeInTheDocument();
  });

  it('SC-ROL-WEB-06: filtra y muestra solo la sección seleccionada cuando roleFilter no es ALL', () => {
    const handleFilterChange = vi.fn();
    const { rerender } = render(
      <RoleIndicatorsTabPanel
        canReadOwn={true}
        canReadTeam={true}
        isPending={false}
        isError={false}
        data={mockData}
        roleFilter="CUSTOMER_SERVICE"
        onRoleFilterChange={handleFilterChange}
      />,
    );

    expect(screen.getByRole('heading', { name: /atención al cliente/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /administrativo/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^operativo$/i })).not.toBeInTheDocument();

    const adminButton = screen.getByRole('button', { name: /^administrativo$/i });
    fireEvent.click(adminButton);
    expect(handleFilterChange).toHaveBeenCalledWith('ADMINISTRATIVE');

    rerender(
      <RoleIndicatorsTabPanel
        canReadOwn={true}
        canReadTeam={true}
        isPending={false}
        isError={false}
        data={mockData}
        roleFilter="ADMINISTRATIVE"
        onRoleFilterChange={handleFilterChange}
      />,
    );

    expect(screen.queryByRole('heading', { name: /atención al cliente/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /administrativo/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /^operativo$/i })).not.toBeInTheDocument();
  });

  it('muestra el indicador de tiempo de cierre de observaciones en el panel operativo', () => {
    render(
      <RoleIndicatorsTabPanel
        canReadOwn={true}
        canReadTeam={true}
        isPending={false}
        isError={false}
        data={mockData}
        roleFilter="OPERATIONAL"
        onRoleFilterChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Tiempo de cierre de observaciones')).toBeInTheDocument();
    expect(screen.getByText('12.0 h')).toBeInTheDocument();
    expect(screen.getByText(/Promedio Formato 05/i)).toBeInTheDocument();
  });
});
