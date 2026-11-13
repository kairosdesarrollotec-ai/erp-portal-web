import { vi } from 'vitest';

/** Mocks de las llamadas al API usados por las pruebas de pantallas de Gastos (se enlazan con vi.mock en cada archivo). */
export const listExpensesMock = vi.fn();
export const getExpenseMock = vi.fn();
export const createExpenseMock = vi.fn();
export const updateExpenseMock = vi.fn();
export const voidExpenseMock = vi.fn();
export const listCategoriesMock = vi.fn();
export const createCategoryMock = vi.fn();
export const updateCategoryMock = vi.fn();
export const requestUrlMock = vi.fn();
export const putVoucherMock = vi.fn();
export const listVehiclesMock = vi.fn();

export function resetExpenseMocks() {
  [listExpensesMock, getExpenseMock, createExpenseMock, updateExpenseMock, voidExpenseMock, listCategoriesMock, createCategoryMock, updateCategoryMock, requestUrlMock, putVoucherMock, listVehiclesMock].forEach((m) => m.mockReset());
}

export const SAMPLE_VEHICLES = {
  items: [{ id: 'veh-1', plate: 'Z7A-434', brand: 'Chevrolet', model: 'Spin' }],
  total: 1,
};
