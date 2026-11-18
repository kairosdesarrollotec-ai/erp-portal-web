import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { FinancialExpensesBlock } from './FinancialExpensesBlock';
import { FinancialTabPanel } from './FinancialTabPanel';
import { MAX_RANGE_DAYS, validateReportRange } from './reporting-range';
import type { components } from '../../api/reporting.generated';

type Block = components['schemas']['FinancialExpensesBlock'];

const block: Block = {
  totalExpenses: 3450.5,
  byCategory: [
    { categoryId: 'cat-comb', categoryName: 'Combustible', group: 'MANTENIMIENTO_VEHICULO', amount: 1250, count: 5 },
    { categoryId: 'cat-luz', categoryName: 'Luz', group: 'SERVICIOS_BASICOS', amount: 180.5, count: 1 },
    { categoryId: 'virtual-notarial', categoryName: 'Trámite notarial', group: 'OTROS', amount: 300, count: 2 },
  ],
  byVehicle: [{ vehicleId: 'veh-1', vehiclePlate: 'Z7A-434', amount: 850, count: 3 }],
  netIncomeReferential: 15049.5,
};

const finKpis: components['schemas']['FinancialKpisResponse']['kpis'] = {
  rentalRevenue: 18500,
  revenueBreakdown: {
    planTariffAmount: 15000,
    lateFeeAmount: 800,
    fuelPenaltyAmount: 450,
    immobilizationAmount: 1500,
    airportServiceAmount: 750,
    totalBillableRevenue: 18500,
    closedRentalsWithoutCloseDateCount: 0,
  },
  depositsHeld: 7000,
  depositsReturned: 14000,
  depositsRetained: 1000,
  depositsPartiallyRetained: 450,
  netDepositsRetained: 1450,
};

describe('FinancialExpensesBlock (REP-01 financiero, BR-GAS-009/010)', () => {
  it('SC-GAS-003.01: muestra total, desglose por categoría y por vehículo, e «Ingresos menos gastos» como referencial', () => {
    render(<FinancialExpensesBlock expenses={block} />);

    expect(screen.getByRole('heading', { name: 'Gastos del periodo' })).toBeInTheDocument();
    expect(screen.getByTestId('fin-total-expenses')).toHaveTextContent(/3,?450\.50/);
    expect(screen.getByTestId('fin-net-income')).toHaveTextContent(/15,?049\.50/);
    expect(screen.getByText('Ingresos menos gastos', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Referencial')).toBeInTheDocument();
    expect(screen.getByText(/garantías en custodia no se cuentan como ingreso/i)).toBeInTheDocument();

    const byCategory = screen.getByRole('table', { name: 'Gastos por categoría' });
    expect(within(byCategory).getByText('Combustible')).toBeInTheDocument();
    // «Trámite notarial» viene como categoría virtual del backend, sin duplicarse (BR-GAS-010).
    expect(within(byCategory).getAllByText(/Trámite notarial/)).toHaveLength(1);
    const byVehicle = screen.getByRole('table', { name: 'Gastos por vehículo' });
    expect(within(byVehicle).getByText('Z7A-434')).toBeInTheDocument();
  });

  it('sin gastos en el periodo muestra el EmptyState canónico y conserva el balance', () => {
    render(<FinancialExpensesBlock expenses={{ totalExpenses: 0, byCategory: [], byVehicle: [], netIncomeReferential: 18500 }} />);
    expect(screen.getByRole('region', { name: 'Sin gastos en el periodo' })).toBeInTheDocument();
    expect(screen.getByTestId('fin-net-income')).toHaveTextContent(/18,?500\.00/);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('si ningún gasto tiene vehículo, lo dice en vez de mostrar una tabla vacía', () => {
    render(<FinancialExpensesBlock expenses={{ ...block, byVehicle: [] }} />);
    expect(screen.getByText('Ningún gasto del periodo está asociado a un vehículo.')).toBeInTheDocument();
  });

  it('FinancialTabPanel incorpora el bloque junto a ingresos y garantías', () => {
    render(<FinancialTabPanel canFinancial isPending={false} isError={false} finKpis={finKpis} expenses={block} />);
    expect(screen.getByLabelText('KPIs financieros')).toBeInTheDocument();
    expect(screen.getByText('Garantías en custodia')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gastos del periodo' })).toBeInTheDocument();
  });

  it('FinancialTabPanel sin el bloque (respuesta antigua) sigue mostrando los KPIs', () => {
    render(<FinancialTabPanel canFinancial isPending={false} isError={false} finKpis={finKpis} />);
    expect(screen.getByLabelText('KPIs financieros')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gastos del periodo' })).toBeNull();
  });

  it('sin REPORT.READ_FINANCIAL no se muestran gastos', () => {
    render(<FinancialTabPanel canFinancial={false} isPending={false} isError={false} finKpis={finKpis} expenses={block} />);
    expect(screen.getByText('Sin acceso al reporte financiero')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gastos del periodo' })).toBeNull();
  });

  it('SC-REP-GAS-PERM-02 (Fase 2 Ítem A): con REPORT.READ_FINANCIAL pero sin EXPENSE.READ muestra los KPIs financieros sin el bloque de gastos', () => {
    render(
      <FinancialTabPanel
        canFinancial
        canReadExpenses={false}
        isPending={false}
        isError={false}
        finKpis={finKpis}
        expenses={block}
      />,
    );
    expect(screen.getByLabelText('KPIs financieros')).toBeInTheDocument();
    expect(screen.getByText('Garantías en custodia')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gastos del periodo' })).toBeNull();
  });

  it('SC-GAS-003.02: un rango de 91 días se rechaza igual que el resto de Reportes (máximo 90)', () => {
    expect(MAX_RANGE_DAYS).toBe(90);
    expect(validateReportRange('2026-08-01', '2026-10-30')).toMatch(/90 días/); // 91 días inclusivos
    expect(validateReportRange('2026-08-01', '2026-10-29')).toBeNull(); // 90 días inclusivos
  });

  it('SC-REP-REV-01 (Fase 2 Ítem B): FinancialTabPanel muestra desglose de 5 líneas en la tarjeta de ingreso del alquiler', () => {
    const kpisWithBreakdown = {
      ...finKpis,
      revenueBreakdown: {
        planTariffAmount: 15000,
        lateFeeAmount: 800,
        fuelPenaltyAmount: 450,
        immobilizationAmount: 1500,
        airportServiceAmount: 750,
        totalBillableRevenue: 18500,
        closedRentalsWithoutCloseDateCount: 1,
      },
    };

    render(
      <FinancialTabPanel
        canFinancial
        isPending={false}
        isError={false}
        finKpis={kpisWithBreakdown}
      />,
    );

    expect(screen.getByText('Total facturable/devengado')).toBeInTheDocument();
    expect(screen.getByLabelText('Desglose de ingresos del alquiler')).toBeInTheDocument();
    expect(screen.getByText('Tarifa de plan:')).toBeInTheDocument();
    expect(screen.getByText('Cargo por mora:')).toBeInTheDocument();
    expect(screen.getByText('Combustible:')).toBeInTheDocument();
    expect(screen.getByText('Paralización:')).toBeInTheDocument();
    expect(screen.getByText('Aeropuertos:')).toBeInTheDocument();
    expect(screen.getByText(/1 alquileres cerrados sin fecha de cierre real no incluidos/i)).toBeInTheDocument();
  });

  it('SC-REP-VEH-01 / 02 / 03 (Fase 2 Ítem C): tabla de ingresos y gastos por vehículo respeta permiso EXPENSE.READ', () => {
    const byVehicle: components['schemas']['FinancialVehicleBreakdownItem'][] = [
      {
        vehicleId: 'veh-01',
        vehiclePlate: 'Z7A-434',
        vehicleModel: 'Toyota Hilux',
        planTariffAmount: 1500,
        lateFeeAmount: 100,
        fuelPenaltyAmount: 50,
        immobilizationAmount: 0,
        airportServiceAmount: 80,
        rentalRevenue: 1730,
        retainedDeposits: 200,
        expensesAmount: 430,
        netResultReferential: 1300,
      },
    ];

    // Con canReadExpenses = true
    const { unmount } = render(
      <FinancialTabPanel
        canFinancial
        canReadExpenses={true}
        isPending={false}
        isError={false}
        finKpis={finKpis}
        byVehicle={byVehicle}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Ingresos y gastos por vehículo' })).toBeInTheDocument();
    expect(screen.getByText('Z7A-434')).toBeInTheDocument();
    expect(screen.getByText('(Toyota Hilux)')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Subtotal alquiler' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Gastos' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Resultado neto' })).toBeInTheDocument();
    unmount();

    // Con canReadExpenses = false: oculta columnas Gastos y Resultado neto
    render(
      <FinancialTabPanel
        canFinancial
        canReadExpenses={false}
        isPending={false}
        isError={false}
        finKpis={finKpis}
        byVehicle={byVehicle}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Ingresos y gastos por vehículo' })).toBeInTheDocument();
    expect(screen.getByText('Z7A-434')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Subtotal alquiler' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Gastos' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Resultado neto' })).toBeNull();
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = render(<FinancialExpensesBlock expenses={block} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
