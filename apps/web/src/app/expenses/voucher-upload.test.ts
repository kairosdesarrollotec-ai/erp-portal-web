import { describe, it, expect, vi, beforeEach } from 'vitest';
import { uploadVoucher } from './voucher-upload';
import { ExpenseCommandError, VoucherStorageError } from './expenses-client';
import { describeVoucherError, isRetryableVoucherError } from './expense-errors';
import { pdfFile } from './test-utils';

const requestUrlMock = vi.fn();
const putMock = vi.fn();
vi.mock('./expenses-client', async () => {
  const actual = await vi.importActual<typeof import('./expenses-client')>('./expenses-client');
  return {
    ...actual,
    requestVoucherUploadUrl: (...args: unknown[]) => requestUrlMock(...args),
    putVoucherToStorage: (...args: unknown[]) => putMock(...args),
  };
});

const ctx = { companyId: 'c1', branchId: 'b1' };
const session = { documentId: 'doc-1', uploadUrl: 'https://storage.example.com/u', expiresAt: '2026-11-04T12:00:00Z', headers: { 'x-goog-content-length-range': '1,12582912' } };

describe('uploadVoucher (pasos 1 y 2 del comprobante)', () => {
  beforeEach(() => {
    requestUrlMock.mockReset();
    putMock.mockReset();
  });

  it('pide la URL firmada y hace el PUT con la sesión completa (headers incluidos)', async () => {
    requestUrlMock.mockResolvedValue(session);
    putMock.mockResolvedValue(undefined);
    const file = pdfFile('recibo.pdf', 2048);

    const result = await uploadVoucher('tok', ctx, file);

    expect(requestUrlMock).toHaveBeenCalledWith('tok', { companyId: 'c1', branchId: 'b1', contentType: 'application/pdf', fileName: 'recibo.pdf', sizeBytes: 2048 });
    expect(putMock).toHaveBeenCalledWith(session, file, 'application/pdf');
    expect(result).toEqual({ documentId: 'doc-1', contentType: 'application/pdf' });
  });

  it('no llama al API si el archivo no es JPEG/PNG/PDF o supera 12 MB', async () => {
    const gif = new File(['x'], 'a.gif', { type: 'image/gif' });
    await expect(uploadVoucher('tok', ctx, gif)).rejects.toThrow(/JPEG, PNG o un PDF/);
    await expect(uploadVoucher('tok', ctx, pdfFile('grande.pdf', 13 * 1024 * 1024))).rejects.toThrow(/12 MB/);
    expect(requestUrlMock).not.toHaveBeenCalled();
    expect(putMock).not.toHaveBeenCalled();
  });

  it('si el PUT falla propaga el error y no devuelve documentId', async () => {
    requestUrlMock.mockResolvedValue(session);
    putMock.mockRejectedValue(new VoucherStorageError(503));
    await expect(uploadVoucher('tok', ctx, pdfFile())).rejects.toBeInstanceOf(VoucherStorageError);
  });
});

describe('errores del comprobante', () => {
  it('422 y 503 tienen mensaje claro y admiten reintento', () => {
    const e422 = new ExpenseCommandError(422, { code: 'X' });
    const e503 = new VoucherStorageError(503);
    expect(describeVoucherError(e422)).toMatch(/JPEG, PNG o un PDF de hasta 12 MB/);
    expect(describeVoucherError(e503)).toMatch(/almacenamiento de comprobantes no está disponible/);
    expect(isRetryableVoucherError(e422)).toBe(true);
    expect(isRetryableVoucherError(e503)).toBe(true);
    expect(describeVoucherError(new Error('red'))).toMatch(/Revisa tu conexión/);
  });
});
