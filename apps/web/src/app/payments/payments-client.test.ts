import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { listPaymentMovements, PaymentApiError } from './payments-client';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('payments-client — listPaymentMovements', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('envía companyId, branchId, source, limit y offset y devuelve { data, meta }', async () => {
    const payload = {
      data: [
        {
          id: 'mov-1',
          source: 'RENT',
          amount: 600,
          currency: 'PEN',
          method: 'TRANSFERENCIA',
          operationNumber: 'OP-555',
          payerName: 'Carlos Vega',
          payerDocumentNumber: null,
          voucherUrl: 'https://storage.example.com/v1.png',
          registeredAt: '2026-12-07T19:00:00Z',
          registeredBy: 'user-1',
          reservationId: null,
          rentalId: 'rent-1',
          clientName: 'Carlos Vega',
          vehiclePlate: 'ABC-123',
        },
      ],
      meta: { total: 25, limit: 20, offset: 20 },
    };
    fetchMock.mockResolvedValue(jsonResponse(200, payload));

    const result = await listPaymentMovements('tok-1', 'comp-1', 'branch-1', {
      source: 'RENT',
      limit: 20,
      offset: 20,
    });

    const req = fetchMock.mock.calls[0][0] as Request;
    expect(req.method).toBe('GET');
    expect(req.url).toContain('/payments/movements');
    expect(req.url).toContain('companyId=comp-1');
    expect(req.url).toContain('branchId=branch-1');
    expect(req.url).toContain('source=RENT');
    expect(req.url).toContain('limit=20');
    expect(req.url).toContain('offset=20');
    expect(req.headers.get('Authorization')).toBe('Bearer tok-1');
    expect(result).toEqual(payload);
  });

  it('omite source cuando no se envía filtro', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: [], meta: { total: 0, limit: 20, offset: 0 } }));

    await listPaymentMovements('tok-1', 'comp-1', 'branch-1', { limit: 20, offset: 0 });

    const req = fetchMock.mock.calls[0][0] as Request;
    expect(req.url).not.toContain('source=');
  });

  it('lanza PaymentApiError con el status cuando el servidor responde error', async () => {
    fetchMock.mockImplementation(async () => jsonResponse(403, { code: 'FORBIDDEN' }));

    const err = await listPaymentMovements('tok-1', 'comp-1', 'branch-1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PaymentApiError);
    expect(err).toMatchObject({ name: 'PaymentApiError', status: 403 });
  });
});
