import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RentalApiError, RentalCommandError } from './rentals-client';
import {
  describeContractDocumentError,
  fetchRentalContractDocument,
  listBranchContractSequences,
  printRentalContract,
  voidContractNumber,
} from './rentals-contract-client';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('crypto', { randomUUID: () => 'fixed-uuid' });
});

async function bodyOf(call: number) {
  return (await (fetchMock.mock.calls[call][0] as Request).clone().json()) as Record<string, unknown>;
}

describe('rentals-contract-client', () => {
  it('printRentalContract envia preview:true para el borrador', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { printType: 'PREVIEW', correlativeNumber: null }));
    const res = await printRentalContract('tk', 'r1', 'c1', 'b1', true);
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.method).toBe('POST');
    expect(request.url).toContain('/rentals/r1/contract/print');
    expect(request.headers.get('Authorization')).toBe('Bearer tk');
    expect(request.headers.get('Idempotency-Key')).toBe('fixed-uuid');
    expect(await bodyOf(0)).toEqual({ companyId: 'c1', branchId: 'b1', preview: true });
    expect(res.printType).toBe('PREVIEW');
  });

  it('printRentalContract envia preview:false en la impresion definitiva', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { printType: 'FIRST_PRINT', correlativeNumber: 'LIM-000001' }));
    await printRentalContract('tk', 'r1', 'c1', 'b1', false);
    expect((await bodyOf(0)).preview).toBe(false);
  });

  it('printRentalContract propaga CONTRACT_NOT_FOUND como RentalCommandError', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { code: 'CONTRACT_NOT_FOUND', detail: 'x' }));
    await expect(printRentalContract('tk', 'r1', 'c1', 'b1', false)).rejects.toMatchObject({
      status: 409,
      problem: { code: 'CONTRACT_NOT_FOUND' },
    });
  });

  it('voidContractNumber envia el motivo recortado y authorizedBy solo si existe', async () => {
    // Respuesta nueva por llamada: un mismo Response no puede leerse dos veces.
    fetchMock.mockImplementation(async () => jsonResponse(200, { isVoided: true }));
    await voidContractNumber('tk', 'r1', 'c1', 'b1', '  error de impresión  ');
    expect(((fetchMock.mock.calls[0][0]) as Request).url).toContain('/rentals/r1/contract/void');
    expect(await bodyOf(0)).toEqual({ companyId: 'c1', branchId: 'b1', reason: 'error de impresión' });
    await voidContractNumber('tk', 'r1', 'c1', 'b1', 'motivo válido', 'gerente');
    expect((await bodyOf(1)).authorizedBy).toBe('gerente');
  });

  it('voidContractNumber lanza RentalCommandError con el codigo del API', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { code: 'CONTRACT_ALREADY_VOIDED', detail: 'x' }));
    await expect(voidContractNumber('tk', 'r1', 'c1', 'b1', 'motivo válido')).rejects.toBeInstanceOf(RentalCommandError);
  });

  it('listBranchContractSequences hace GET con companyId en query', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { branchName: 'Lima', issuedContracts: [], detectedGaps: [] }));
    const res = await listBranchContractSequences('tk', 'c1', 'b1');
    const request = fetchMock.mock.calls[0][0] as Request;
    expect(request.url).toContain('/rentals/branches/b1/contract-sequences?companyId=c1');
    expect(res.branchName).toBe('Lima');
  });

  it('listBranchContractSequences lanza RentalApiError si falla', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, {}));
    await expect(listBranchContractSequences('tk', 'c1', 'b1')).rejects.toBeInstanceOf(RentalApiError);
  });

  it('WT1: fetchRentalContractDocument solicita GET /rentals/{id}/contract/document autenticado y devuelve Blob PDF', async () => {
    fetchMock.mockResolvedValue(
      new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      }),
    );
    const blob = await fetchRentalContractDocument('tk', 'r1', 'c1', 'b1');
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBe(4);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/rentals/r1/contract/document?companyId=c1&branchId=b1');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tk');
    expect((init.headers as Record<string, string>).Accept).toBe('application/pdf');
  });

  it('WT1: describeContractDocumentError mapea 404, 415, 409 y 502 en español', () => {
    expect(describeContractDocumentError(new RentalCommandError(404, { code: 'NO_ACTIVE_CONTRACT_TEMPLATE' }))).toEqual({
      message: 'No hay plantilla de contrato activa para esta empresa.',
      retryable: false,
    });
    expect(
      describeContractDocumentError(new RentalCommandError(415, { code: 'CONTRACT_TEMPLATE_FORMAT_UNSUPPORTED' })),
    ).toEqual({
      message: 'La plantilla activa está en formato DOCX; por ahora solo se genera desde plantillas PDF.',
      retryable: false,
    });
    expect(describeContractDocumentError(new RentalCommandError(409, { code: 'CONTRACT_VOIDED' })).retryable).toBe(true);
    expect(
      describeContractDocumentError(new RentalCommandError(502, { code: 'CONTRACT_TEMPLATE_STORAGE_ERROR' })).retryable,
    ).toBe(true);
  });
});
