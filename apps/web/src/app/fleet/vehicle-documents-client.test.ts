import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import {
  describeVehicleDocumentError,
  documentRequiresExpiry,
  listVehicleDocuments,
  readDocumentsStatus,
  requestVehicleDocumentUploadSession,
  saveVehicleDocument,
  validateVehicleDocumentFile,
} from './vehicle-documents-client';
import { FleetApiError } from './fleet-client';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

const SCOPE = { companyId: 'co-1', branchId: 'br-1' };

describe('vehicle-documents-client', () => {
  it('GET /documents con Bearer y devuelve los ítems', async () => {
    let captured: Request | undefined;
    server.use(
      http.get(`${BASE_URL}/fleet/vehicles/veh-1/documents`, ({ request }) => {
        captured = request;
        return HttpResponse.json({ items: [{ type: 'SOAT', status: 'VIGENTE' }] });
      }),
    );
    const result = await listVehicleDocuments('tok', 'veh-1', SCOPE);
    expect(captured?.headers.get('Authorization')).toBe('Bearer tok');
    expect(new URL(captured!.url).searchParams.get('companyId')).toBe('co-1');
    expect(new URL(captured!.url).searchParams.get('branchId')).toBe('br-1');
    expect(result.items[0].type).toBe('SOAT');
  });

  it('POST /documents/upload-session envía type, contentType y sizeBytes', async () => {
    let body: unknown;
    server.use(
      http.post(`${BASE_URL}/fleet/vehicles/veh-1/documents/upload-session`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
      }),
    );
    const session = await requestVehicleDocumentUploadSession('tok', 'veh-1', { ...SCOPE, type: 'SOAT', contentType: 'application/pdf', sizeBytes: 1234 });
    expect(body).toEqual({ ...SCOPE, type: 'SOAT', contentType: 'application/pdf', sizeBytes: 1234 });
    expect(session).toEqual({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
  });

  it('PUT /documents/:type envía objectUrl, contentType, fileName y expiresAt', async () => {
    let body: unknown;
    let idem: string | null = null;
    server.use(
      http.put(`${BASE_URL}/fleet/vehicles/veh-1/documents/TECHNICAL_REVIEW`, async ({ request }) => {
        idem = request.headers.get('Idempotency-Key');
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await saveVehicleDocument('tok', 'veh-1', 'TECHNICAL_REVIEW', {
      ...SCOPE,
      objectUrl: 'https://gcs/obj',
      contentType: 'image/png',
      fileName: 'rev.png',
      expiresAt: '2027-03-01',
    });
    expect(body).toEqual({ ...SCOPE, objectUrl: 'https://gcs/obj', contentType: 'image/png', fileName: 'rev.png', expiresAt: '2027-03-01' });
    expect(idem).toBeTruthy();
  });

  it('traduce los errores del API a mensajes en español', async () => {
    server.use(
      http.put(`${BASE_URL}/fleet/vehicles/veh-1/documents/SOAT`, () => HttpResponse.json({ code: 'VEHICLE_DOCUMENT_EXPIRY_REQUIRED' }, { status: 422 })),
      http.get(`${BASE_URL}/fleet/vehicles/veh-1/documents`, () => new HttpResponse(null, { status: 403 })),
    );
    await expect(saveVehicleDocument('tok', 'veh-1', 'SOAT', { ...SCOPE, objectUrl: 'x', contentType: 'application/pdf' })).rejects.toMatchObject({
      message: 'Indica la fecha de vencimiento del documento.',
      status: 422,
    });
    const err = await listVehicleDocuments('tok', 'veh-1', SCOPE).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FleetApiError);
    expect((err as FleetApiError).message).toContain('permiso');
    expect(describeVehicleDocumentError(500, undefined)).toContain('500');
  });

  it('valida tipo y tamaño del archivo', () => {
    expect(validateVehicleDocumentFile({ type: 'application/pdf', size: 1000 })).toBeNull();
    expect(validateVehicleDocumentFile({ type: 'image/gif', size: 1000 })).toContain('PDF, JPG, PNG o WEBP');
    expect(validateVehicleDocumentFile({ type: 'image/png', size: 10 * 1024 * 1024 + 1 })).toContain('10 MB');
  });

  it('SOAT y revisión técnica exigen vencimiento; la tarjeta no', () => {
    expect(documentRequiresExpiry('SOAT')).toBe(true);
    expect(documentRequiresExpiry('TECHNICAL_REVIEW')).toBe(true);
    expect(documentRequiresExpiry('PROPERTY_CARD')).toBe(false);
  });

  it('readDocumentsStatus ignora valores ausentes o desconocidos', () => {
    expect(readDocumentsStatus({ documentsStatus: 'VENCIDO' })).toBe('VENCIDO');
    expect(readDocumentsStatus({})).toBeNull();
    expect(readDocumentsStatus({ documentsStatus: 'OTRO' })).toBeNull();
  });
});
