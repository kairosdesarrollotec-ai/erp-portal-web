import { describe, it, expect, vi, afterEach } from 'vitest';
import { updateInquiry, describeInquiryEditError, isInquiryEditable } from './inquiries-edit-client';
import { InquiryCommandError } from './inquiries-client';

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

describe('inquiries-edit-client (T11)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('updateInquiry hace PATCH /inquiries/:id con If-Match, Idempotency-Key y solo los campos enviados', async () => {
    const fetchMock = mockFetchOnce(200, { id: 'con-1', version: 4 });
    vi.stubGlobal('fetch', fetchMock);

    const result = await updateInquiry('token', 'con-1', 3, 'c1', 'b1', { destination: 'Cusco', estimatedDays: 5 });

    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.method).toBe('PATCH');
    expect(request.url).toContain('/inquiries/con-1');
    expect(request.headers.get('If-Match')).toBe('"3"');
    expect(request.headers.get('Idempotency-Key')).toBeTruthy();
    expect(request.headers.get('Authorization')).toBe('Bearer token');
    expect(await request.json()).toEqual({ companyId: 'c1', branchId: 'b1', destination: 'Cusco', estimatedDays: 5 });
    expect(result.version).toBe(4);
  });

  it('lanza InquiryCommandError con el código del API (422 INQUIRY_NOT_TRANSITIONABLE)', async () => {
    vi.stubGlobal('fetch', mockFetchOnce(422, { code: 'INQUIRY_NOT_TRANSITIONABLE', detail: 'x' }));
    await expect(updateInquiry('token', 'con-1', 3, 'c1', 'b1', { touristUse: true })).rejects.toMatchObject({
      status: 422,
      problem: { code: 'INQUIRY_NOT_TRANSITIONABLE' },
    });
  });

  it('traduce los códigos del contrato a español', () => {
    const cases: Array<[number, string, RegExp]> = [
      [400, 'DESTINATION_REQUIRED', /destino no puede quedar vacío/],
      [400, 'INVALID_ESTIMATED_DAYS', /entero mayor que cero/],
      [404, 'INQUIRY_NOT_FOUND', /ya no existe/],
      [404, 'CUSTOMER_NOT_FOUND', /cliente indicado no existe/],
      [422, 'INQUIRY_NOT_TRANSITIONABLE', /ya no se puede editar/],
      [422, 'CUSTOMER_BLOCKED', /estado ROJO/],
    ];
    for (const [status, code, pattern] of cases) {
      expect(describeInquiryEditError(new InquiryCommandError(status, { code, detail: 'detalle técnico' }), 'x')).toMatch(pattern);
    }
  });

  it('412 se explica como conflicto de versión aunque no traiga código', () => {
    expect(describeInquiryEditError(new InquiryCommandError(412, null), 'x')).toMatch(/cambió mientras la editabas/);
  });

  it('solo SOLO_PRECIO, REGISTRADA y COTIZADA son editables', () => {
    expect(['SOLO_PRECIO', 'REGISTRADA', 'COTIZADA'].every(isInquiryEditable)).toBe(true);
    expect(['CONVERTIDA', 'CERRADA_SIN_CONVERSION', 'CANCELADA'].some(isInquiryEditable)).toBe(false);
  });
});
