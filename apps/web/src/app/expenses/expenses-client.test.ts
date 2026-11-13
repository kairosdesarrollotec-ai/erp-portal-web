import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ExpenseApiError,
  ExpenseCommandError,
  VoucherStorageError,
  createExpense,
  createExpenseCategory,
  getExpense,
  listExpenseCategories,
  listExpenses,
  putVoucherToStorage,
  requestVoucherUploadUrl,
  updateExpense,
  updateExpenseCategory,
  voidExpense,
} from './expenses-client';
import { CAT_LUZ, makeExpense } from './test-utils';

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
}
const requestOf = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls[0][0] as Request;

describe('expenses-client (expenses.yaml 0.2.1)', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('listExpenses manda empresa/sede y todos los filtros en la querystring', async () => {
    const fetchMock = mockFetchOnce(200, { items: [makeExpense()], total: 1, totalActiveAmount: 180.5, limit: 20, offset: 0 });
    vi.stubGlobal('fetch', fetchMock);

    const result = await listExpenses('tok', 'c1', { branchId: 'b1', dateFrom: '2026-10-01', dateTo: '2026-11-03', categoryId: 'cat-1', vehicleId: 'veh-1', status: 'ACTIVE', limit: 20, offset: 40 });

    const url = new URL(requestOf(fetchMock).url);
    expect(url.pathname).toBe('/expenses');
    expect(Object.fromEntries(url.searchParams)).toEqual({ companyId: 'c1', branchId: 'b1', dateFrom: '2026-10-01', dateTo: '2026-11-03', categoryId: 'cat-1', vehicleId: 'veh-1', status: 'ACTIVE', limit: '20', offset: '40' });
    expect(requestOf(fetchMock).headers.get('Authorization')).toBe('Bearer tok');
    expect(result.totalActiveAmount).toBe(180.5);
  });

  it('las lecturas lanzan ExpenseApiError con el status real', async () => {
    vi.stubGlobal('fetch', mockFetchOnce(403, {}));
    await expect(listExpenses('tok', 'c1')).rejects.toMatchObject({ name: 'ExpenseApiError', status: 403 });
    vi.stubGlobal('fetch', mockFetchOnce(404, {}));
    const error = await getExpense('tok', 'x').catch((e) => e);
    expect(error).toBeInstanceOf(ExpenseApiError);
    expect(error.status).toBe(404);
    vi.stubGlobal('fetch', mockFetchOnce(500, {}));
    await expect(listExpenseCategories('tok', 'c1')).rejects.toMatchObject({ status: 500 });
  });

  it('createExpense manda Idempotency-Key, moneda PEN y omite los opcionales vacíos', async () => {
    const fetchMock = mockFetchOnce(201, makeExpense());
    vi.stubGlobal('fetch', fetchMock);

    await createExpense('tok', { companyId: 'c1', branchId: 'b1', categoryId: 'cat-luz', amount: 180.5, expenseDate: '2026-11-03', description: 'Pago recibo de luz', voucherDocumentId: 'doc-1', voucherFileType: 'application/pdf' }, 'idem-1');

    const req = requestOf(fetchMock);
    expect(req.method).toBe('POST');
    expect(req.headers.get('Idempotency-Key')).toBe('idem-1');
    expect(await req.clone().json()).toEqual({ companyId: 'c1', branchId: 'b1', categoryId: 'cat-luz', amount: 180.5, currency: 'PEN', expenseDate: '2026-11-03', description: 'Pago recibo de luz', voucherDocumentId: 'doc-1', voucherFileType: 'application/pdf' });
  });

  it('createExpense traduce el 400 EXPENSE_REQUIRED_VEHICLE_MISSING a ExpenseCommandError con su código', async () => {
    vi.stubGlobal('fetch', mockFetchOnce(400, { statusCode: 400, code: 'EXPENSE_REQUIRED_VEHICLE_MISSING', detail: 'falta vehículo' }));
    const error = await createExpense('tok', { companyId: 'c1', branchId: 'b1', categoryId: 'cat-rep', amount: 10, expenseDate: '2026-11-03', description: 'Repuestos', voucherDocumentId: 'doc-1', voucherFileType: 'image/png' }).catch((e) => e);
    expect(error).toBeInstanceOf(ExpenseCommandError);
    expect(error.status).toBe(400);
    expect(error.problem?.code).toBe('EXPENSE_REQUIRED_VEHICLE_MISSING');
  });

  it('updateExpense (PATCH) manda If-Match entrecomillado y solo datos menores', async () => {
    const fetchMock = mockFetchOnce(200, makeExpense({ version: 4 }));
    vi.stubGlobal('fetch', fetchMock);
    await updateExpense('tok', 'exp-1', 3, { description: 'Descripción corregida', provider: null });
    const req = requestOf(fetchMock);
    expect(req.method).toBe('PATCH');
    expect(new URL(req.url).pathname).toBe('/expenses/exp-1');
    expect(req.headers.get('If-Match')).toBe('"3"');
    expect(await req.clone().json()).toEqual({ description: 'Descripción corregida', provider: null });
  });

  it('voidExpense manda If-Match, Idempotency-Key y el motivo', async () => {
    const fetchMock = mockFetchOnce(200, makeExpense({ status: 'VOIDED' }));
    vi.stubGlobal('fetch', fetchMock);
    await voidExpense('tok', 'exp-1', 2, 'Monto digitado por error');
    const req = requestOf(fetchMock);
    expect(new URL(req.url).pathname).toBe('/expenses/exp-1/commands/void');
    expect(req.headers.get('If-Match')).toBe('"2"');
    expect(req.headers.get('Idempotency-Key')).toBeTruthy();
    expect(await req.clone().json()).toEqual({ reason: 'Monto digitado por error' });
  });

  it('categorías: listar con active, crear con Idempotency-Key y actualizar con PATCH', async () => {
    let fetchMock = mockFetchOnce(200, [CAT_LUZ]);
    vi.stubGlobal('fetch', fetchMock);
    await listExpenseCategories('tok', 'c1', { active: true });
    expect(Object.fromEntries(new URL(requestOf(fetchMock).url).searchParams)).toEqual({ companyId: 'c1', active: 'true' });

    fetchMock = mockFetchOnce(201, CAT_LUZ);
    vi.stubGlobal('fetch', fetchMock);
    await createExpenseCategory('tok', { companyId: 'c1', code: 'AGUA', name: 'Agua', group: 'SERVICIOS_BASICOS', requiresVehicle: false });
    expect(requestOf(fetchMock).headers.get('Idempotency-Key')).toBeTruthy();

    fetchMock = mockFetchOnce(200, { ...CAT_LUZ, active: false });
    vi.stubGlobal('fetch', fetchMock);
    await updateExpenseCategory('tok', 'cat-luz', { active: false });
    const req = requestOf(fetchMock);
    expect(req.method).toBe('PATCH');
    expect(await req.clone().json()).toEqual({ active: false });
  });

  it('requestVoucherUploadUrl manda tipo, nombre y tamaño con Idempotency-Key', async () => {
    const fetchMock = mockFetchOnce(201, { documentId: 'doc-1', uploadUrl: 'https://storage.example.com/u', expiresAt: '2026-11-04T12:00:00Z' });
    vi.stubGlobal('fetch', fetchMock);
    const session = await requestVoucherUploadUrl('tok', { companyId: 'c1', branchId: 'b1', contentType: 'application/pdf', fileName: 'recibo.pdf', sizeBytes: 1024 }, 'idem-9');
    const req = requestOf(fetchMock);
    expect(new URL(req.url).pathname).toBe('/expenses/vouchers/upload-url');
    expect(req.headers.get('Idempotency-Key')).toBe('idem-9');
    expect(await req.clone().json()).toEqual({ companyId: 'c1', branchId: 'b1', contentType: 'application/pdf', fileName: 'recibo.pdf', sizeBytes: 1024 });
    expect(session.documentId).toBe('doc-1');
  });

  it('putVoucherToStorage reenvía los headers de la URL firmada (x-goog-content-length-range) y el Content-Type', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const blob = new Blob(['x'], { type: 'application/pdf' });
    await putVoucherToStorage({ documentId: 'doc-1', uploadUrl: 'https://storage.example.com/u?sig=1', expiresAt: '2026-11-04T12:00:00Z', headers: { 'x-goog-content-length-range': '1,12582912' } }, blob, 'application/pdf');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://storage.example.com/u?sig=1');
    expect(init.method).toBe('PUT');
    expect(init.headers).toEqual({ 'x-goog-content-length-range': '1,12582912', 'Content-Type': 'application/pdf' });
    expect(init.body).toBe(blob);
  });

  it('putVoucherToStorage lanza VoucherStorageError si el almacenamiento rechaza', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    const error = await putVoucherToStorage({ documentId: 'd', uploadUrl: 'https://s.example.com/u', expiresAt: 'x' }, new Blob(['x']), 'image/png').catch((e) => e);
    expect(error).toBeInstanceOf(VoucherStorageError);
    expect(error.status).toBe(503);
  });
});
