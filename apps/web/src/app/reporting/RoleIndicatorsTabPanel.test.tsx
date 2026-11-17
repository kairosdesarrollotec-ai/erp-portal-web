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
      reservationsCreated: 15,
      totalInquiries: 25,
      convertedInquiries: 10,
      conversionRate: 0.4,
      averageResponseTimeMinutes: 18.5,
    },
    administrative: {
      contractsFormalized: 12,
      refundsApprovedOnTime: 5,
      totalRefundsProcessed: 6,
      onTimeRefundRate: 0.8333,
      incidentsProcessed: 4,
    },
    operational: {
      onTimeDeliveries: 9,
      totalDeliveries: 10,
      onTimeDeliveryRate: 0.9,
      returnsWithCompleteChecklist: 8,
      totalReturns: 9,
      completeChecklistRate: 0.8889,
      incidentsReported: 3,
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

  it('SC-ROL-WEB-04: muestra todas las secciones de rol con métricas y badge de ámbito TEAM', () => {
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

    // Atención al cliente
    expect(screen.getByText('Reservas creadas')).toBeInTheDocument();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('40.0%')).toBeInTheDocument();
    expect(screen.getByText('18.5 min')).toBeInTheDocument();

    // Administrativo
    expect(screen.getByText('Contratos formalizados')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('83.3%')).toBeInTheDocument();

    // Operativo
    expect(screen.getByText('% Entregas a tiempo')).toBeInTheDocument();
    expect(screen.getByText('90.0%')).toBeInTheDocument();
    expect(screen.getByText('% Checklist completo')).toBeInTheDocument();
    expect(screen.getByText('88.9%')).toBeInTheDocument();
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
});
