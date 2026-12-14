import { expensesApiClient } from '../../api/expenses-api-client';
import type { components } from '../../api/expenses.generated';
import type { ExpensePaymentMethod, ExpenseStatus, ExpenseCategoryGroup, VoucherContentType } from './expense-domain';

export type Expense = components['schemas']['ExpenseResponse'] & {
  createdByEmail?: string | null;
  updatedByEmail?: string | null;
  voidedByEmail?: string | null;
  registradoPor?: { id: string; correo?: string | null; nombre: string } | null;
  registradoEn?: string | null;
};
export type ExpenseList = Omit<components['schemas']['ExpenseListResponse'], 'items'> & {
  items: Expense[];
};
export type ExpenseCategory = components['schemas']['ExpenseCategoryResponse'];
export type VoucherUploadSession = components['schemas']['ExpenseVoucherUploadUrlResponse'];

/** Error HTTP de lectura (GET). */
export class ExpenseApiError extends Error {
  readonly name = 'ExpenseApiError';
  constructor(public readonly status: number) {
    super(`Error HTTP ${status} al consultar gastos`);
  }
}

/** Cuerpo `{ statusCode, code, detail }` que el backend devuelve en 4xx de comandos. */
export class ExpenseCommandError extends Error {
  readonly name = 'ExpenseCommandError';
  constructor(
    public readonly status: number,
    public readonly problem: { code?: string; detail?: string } | null,
  ) {
    super(problem?.detail ?? `La operación no se pudo completar (${status})`);
  }
}

/** El PUT al almacenamiento firmado falló (el API no interviene). */
export class VoucherStorageError extends Error {
  readonly name = 'VoucherStorageError';
  constructor(public readonly status: number) {
    super(`No se pudo subir el comprobante al almacenamiento (${status})`);
  }
}

const authHeaders = (idToken: string) => ({ Authorization: `Bearer ${idToken}` });
const ifMatch = (version: number) => `"${version}"`;

function toCommandError(error: unknown, status: number): ExpenseCommandError {
  const problem = error && typeof error === 'object' ? (error as { code?: string; detail?: string }) : null;
  return new ExpenseCommandError(status, problem);
}

export interface ListExpensesOptions {
  branchId?: string;
  dateFrom?: string;
  dateTo?: string;
  categoryId?: string;
  vehicleId?: string;
  status?: ExpenseStatus;
  limit?: number;
  offset?: number;
}

/** GAS-01 / pestaña Gastos del vehículo - GET /expenses (EXPENSE.READ). */
export async function listExpenses(
  idToken: string,
  companyId: string,
  options: ListExpensesOptions = {},
  signal?: AbortSignal,
): Promise<ExpenseList> {
  const { data, error, response } = await expensesApiClient.GET('/expenses', {
    params: {
      query: {
        companyId,
        ...(options.branchId ? { branchId: options.branchId } : {}),
        ...(options.dateFrom ? { dateFrom: options.dateFrom } : {}),
        ...(options.dateTo ? { dateTo: options.dateTo } : {}),
        ...(options.categoryId ? { categoryId: options.categoryId } : {}),
        ...(options.vehicleId ? { vehicleId: options.vehicleId } : {}),
        ...(options.status ? { status: options.status } : {}),
        ...(options.limit !== undefined ? { limit: options.limit } : {}),
        ...(options.offset !== undefined ? { offset: options.offset } : {}),
      },
    },
    headers: authHeaders(idToken),
    signal,
  });
  if (error || !data) throw new ExpenseApiError(response.status);
  return data;
}

/** GAS-03 - GET /expenses/{id} (EXPENSE.READ). */
export async function getExpense(idToken: string, id: string): Promise<Expense> {
  const { data, error, response } = await expensesApiClient.GET('/expenses/{id}', {
    params: { path: { id } },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ExpenseApiError(response.status);
  return data;
}

export interface CreateExpenseInput {
  companyId: string;
  branchId: string;
  categoryId: string;
  amount: number;
  expenseDate: string;
  description: string;
  provider?: string;
  paymentMethod?: ExpensePaymentMethod;
  operationNumber?: string;
  vehicleId?: string;
  voucherDocumentId: string;
  voucherFileType: VoucherContentType;
}

/** GAS-02 - POST /expenses (EXPENSE.CREATE, Idempotency-Key). La moneda es siempre PEN (BR-GAS-002). */
export async function createExpense(idToken: string, input: CreateExpenseInput, idempotencyKey: string = crypto.randomUUID()): Promise<Expense> {
  const { data, error, response } = await expensesApiClient.POST('/expenses', {
    params: { header: { 'Idempotency-Key': idempotencyKey } },
    headers: authHeaders(idToken),
    body: {
      companyId: input.companyId,
      branchId: input.branchId,
      categoryId: input.categoryId,
      amount: input.amount,
      currency: 'PEN',
      expenseDate: input.expenseDate,
      description: input.description,
      voucherDocumentId: input.voucherDocumentId,
      voucherFileType: input.voucherFileType,
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.paymentMethod ? { paymentMethod: input.paymentMethod } : {}),
      ...(input.operationNumber ? { operationNumber: input.operationNumber } : {}),
      ...(input.vehicleId ? { vehicleId: input.vehicleId } : {}),
    },
  });
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

export interface UpdateExpenseInput {
  description?: string;
  provider?: string | null;
  paymentMethod?: ExpensePaymentMethod | null;
  operationNumber?: string | null;
}

/** GAS-03 - PATCH /expenses/{id}: solo datos menores (BR-GAS-007), con If-Match (EXPENSE.CREATE). */
export async function updateExpense(idToken: string, id: string, version: number, input: UpdateExpenseInput): Promise<Expense> {
  const { data, error, response } = await expensesApiClient.PATCH('/expenses/{id}', {
    params: { path: { id }, header: { 'If-Match': ifMatch(version) } },
    headers: authHeaders(idToken),
    body: input,
  });
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

/** GAS-03 - POST /expenses/{id}/commands/void (EXPENSE.VOID, If-Match + Idempotency-Key). */
export async function voidExpense(idToken: string, id: string, version: number, reason: string): Promise<Expense> {
  const { data, error, response } = await expensesApiClient.POST('/expenses/{id}/commands/void', {
    params: { path: { id }, header: { 'If-Match': ifMatch(version), 'Idempotency-Key': crypto.randomUUID() } },
    headers: authHeaders(idToken),
    body: { reason },
  });
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

export interface ListCategoriesOptions {
  active?: boolean;
  group?: ExpenseCategoryGroup;
}

/** GAS-02 / GAS-04 - GET /expense-categories (EXPENSE.READ o EXPENSE.MANAGE_CATEGORIES). */
export async function listExpenseCategories(idToken: string, companyId: string, options: ListCategoriesOptions = {}): Promise<ExpenseCategory[]> {
  const { data, error, response } = await expensesApiClient.GET('/expense-categories', {
    params: {
      query: {
        companyId,
        ...(options.active !== undefined ? { active: options.active } : {}),
        ...(options.group ? { group: options.group } : {}),
      },
    },
    headers: authHeaders(idToken),
  });
  if (error || !data) throw new ExpenseApiError(response.status);
  return data;
}

export interface CreateCategoryInput {
  companyId: string;
  code: string;
  name: string;
  group: ExpenseCategoryGroup;
  requiresVehicle: boolean;
}

/** GAS-04 - POST /expense-categories (EXPENSE.MANAGE_CATEGORIES, Idempotency-Key). */
export async function createExpenseCategory(idToken: string, input: CreateCategoryInput): Promise<ExpenseCategory> {
  const { data, error, response } = await expensesApiClient.POST('/expense-categories', {
    params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
    headers: authHeaders(idToken),
    body: input,
  });
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

/** GAS-04 - PATCH /expense-categories/{id}: renombrar, exige vehículo, activar/desactivar (EXPENSE.MANAGE_CATEGORIES). */
export async function updateExpenseCategory(
  idToken: string,
  id: string,
  patch: components['schemas']['UpdateExpenseCategoryRequest'],
): Promise<ExpenseCategory> {
  const { data, error, response } = await expensesApiClient.PATCH('/expense-categories/{id}', {
    params: { path: { id } },
    headers: authHeaders(idToken),
    body: patch,
  });
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

/** Paso 1 del comprobante - POST /expenses/vouchers/upload-url (EXPENSE.CREATE, Idempotency-Key). */
export async function requestVoucherUploadUrl(
  idToken: string,
  input: { companyId: string; branchId: string; contentType: VoucherContentType; fileName: string; sizeBytes: number },
  idempotencyKey: string = crypto.randomUUID(),
): Promise<VoucherUploadSession> {
  const { data, error, response } = await expensesApiClient.POST('/expenses/vouchers/upload-url', {
    params: { header: { 'Idempotency-Key': idempotencyKey } },
    headers: authHeaders(idToken),
    body: input,
  });
  if (error || !data) throw toCommandError(error, response.status);
  return data;
}

/**
 * Paso 2 del comprobante: PUT directo a la URL firmada (no pasa por el API KAIROS, por eso es fetch manual).
 * Reenvía los `headers` de la respuesta del paso 1 (p. ej. `x-goog-content-length-range`) junto con el Content-Type.
 */
export async function putVoucherToStorage(session: VoucherUploadSession, file: Blob, contentType: VoucherContentType): Promise<void> {
  const response = await fetch(session.uploadUrl, {
    method: 'PUT',
    headers: { ...(session.headers ?? {}), 'Content-Type': contentType },
    body: file,
  });
  if (!response.ok) throw new VoucherStorageError(response.status);
}
