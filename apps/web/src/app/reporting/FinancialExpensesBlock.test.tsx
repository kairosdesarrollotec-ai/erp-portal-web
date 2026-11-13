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

const finKpis = { rentalRevenue: 18500, depositsHeld: 7000, depositsReturned: 14000, depositsRetained: 1000, depositsPartiallyRetained: 450, netDepositsRetained: 1450 };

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

  it('SC-GAS-003.02: un rango de 91 días se rechaza igual que el resto de Reportes (máximo 90)', () => {
    expect(MAX_RANGE_DAYS).toBe(90);
    expect(validateReportRange('2026-08-01', '2026-10-30')).toMatch(/90 días/); // 91 días inclusivos
    expect(validateReportRange('2026-08-01', '2026-10-29')).toBeNull(); // 90 días inclusivos
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = render(<FinancialExpensesBlock expenses={block} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
