import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Expense, ExpenseCategory } from './expenses-client';

/** Fixtures y render compartidos por las pruebas de Gastos (no se importa desde código de producción). */
export const baseContext = { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' };

export const EXPENSE_ALL = ['EXPENSE.READ', 'EXPENSE.CREATE', 'EXPENSE.VOID', 'EXPENSE.MANAGE_CATEGORIES'] as const;

export function makeCategory(overrides: Partial<ExpenseCategory> = {}): ExpenseCategory {
  return {
    id: 'cat-luz',
    companyId: 'c1',
    code: 'LUZ',
    name: 'Luz',
    group: 'SERVICIOS_BASICOS',
    requiresVehicle: false,
    active: true,
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    ...overrides,
  };
}

export const CAT_LUZ = makeCategory();
export const CAT_REPUESTOS = makeCategory({ id: 'cat-rep', code: 'REPUESTOS', name: 'Repuestos', group: 'MANTENIMIENTO_VEHICULO', requiresVehicle: true });

export function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    companyId: 'c1',
    branchId: 'b1',
    categoryId: 'cat-luz',
    category: CAT_LUZ,
    amount: 180.5,
    currency: 'PEN',
    expenseDate: '2026-11-03',
    description: 'Pago recibo de luz de octubre',
    provider: 'Electrocentro S.A.',
    paymentMethod: 'TRANSFERENCIA',
    operationNumber: 'OP-998822',
    vehicleId: null,
    vehiclePlate: null,
    voucherDocumentId: 'doc-1',
    voucherUrl: 'https://storage.example.com/voucher.pdf',
    voucherFileType: 'application/pdf',
    status: 'ACTIVE',
    voidReason: null,
    voidedBy: null,
    voidedAt: null,
    version: 1,
    createdBy: 'user-0001-aaaa',
    createdAt: '2026-11-03T15:00:00Z',
    updatedBy: null,
    updatedAt: '2026-11-03T15:00:00Z',
    ...overrides,
  };
}

export function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
}

/** Monta una pantalla en su ruta con el contexto empresa/sede en `location.state` y react-query. */
export function renderAt(ui: ReactNode, path: string, routePath: string = path, extraRoutes: ReactNode = null) {
  return render(
    <QueryClientProvider client={makeQueryClient()}>
      <MemoryRouter initialEntries={[{ pathname: path, state: baseContext }]}>
        <Routes>
          <Route path={routePath} element={ui} />
          {extraRoutes}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export function pdfFile(name = 'recibo.pdf', size = 1024): File {
  const file = new File(['x'], name, { type: 'application/pdf' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}
