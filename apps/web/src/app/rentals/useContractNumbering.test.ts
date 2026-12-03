import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useContractNumbering } from './useContractNumbering';
import { RentalCommandError } from './rentals-client';

const listMock = vi.fn();
const printMock = vi.fn();
const voidMock = vi.fn();
const fetchDocMock = vi.fn();
const openPdfMock = vi.fn();
vi.mock('./rentals-contract-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./rentals-contract-client')>();
  return {
    ...actual,
    listBranchContractSequences: (...a: unknown[]) => listMock(...a),
    printRentalContract: (...a: unknown[]) => printMock(...a),
    voidContractNumber: (...a: unknown[]) => voidMock(...a),
    fetchRentalContractDocument: (...a: unknown[]) => fetchDocMock(...a),
    openPdfBlobInNewTab: (...a: unknown[]) => openPdfMock(...a),
  };
});

const context = { companyId: 'c1', branchId: 'b1' };
const getIdToken = vi.fn().mockResolvedValue('tk');
const entry = { rentalId: 'r1', correlativeNumber: 'LIM-000001', printCount: 1, isVoided: false };

function setup() {
  return renderHook(() => useContractNumbering({ rentalId: 'r1', context, getIdToken }));
}

beforeEach(() => {
  listMock.mockReset();
  printMock.mockReset();
  voidMock.mockReset();
  fetchDocMock.mockReset();
  openPdfMock.mockReset();
});

describe('useContractNumbering', () => {
  it('toma de la lista de la sede la fila del alquiler', async () => {
    listMock.mockResolvedValue({ issuedContracts: [{ rentalId: 'otro' }, entry] });
    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));
    expect(result.current.entry).toEqual(entry);
  });

  it('sin fila en la lista el alquiler aun no tiene numero', async () => {
    listMock.mockResolvedValue({ issuedContracts: [] });
    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));
    expect(result.current.entry).toBeNull();
  });

  it('la impresion definitiva recarga la lista; el borrador no', async () => {
    listMock.mockResolvedValue({ issuedContracts: [] });
    printMock.mockResolvedValue({ printType: 'PREVIEW' });
    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));
    await act(async () => {
      await result.current.print(true);
    });
    expect(printMock).toHaveBeenLastCalledWith('tk', 'r1', 'c1', 'b1', true);
    expect(listMock).toHaveBeenCalledTimes(1);
    printMock.mockResolvedValue({ printType: 'FIRST_PRINT', correlativeNumber: 'LIM-000001' });
    await act(async () => {
      await result.current.print(false);
    });
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
  });

  it('traduce el error de la impresion al español', async () => {
    listMock.mockResolvedValue({ issuedContracts: [] });
    printMock.mockRejectedValue(new RentalCommandError(409, { code: 'CONTRACT_NOT_FOUND', detail: 'x' }));
    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));
    await act(async () => {
      await result.current.print(false);
    });
    expect(result.current.error).toMatch(/aún no tiene un contrato formalizado/);
  });

  it('anular devuelve true y recarga; ante error devuelve false con mensaje en español', async () => {
    listMock.mockResolvedValue({ issuedContracts: [entry] });
    voidMock.mockResolvedValueOnce({ isVoided: true });
    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));
    let ok = false;
    await act(async () => {
      ok = await result.current.voidNumber('hoja dañada');
    });
    expect(ok).toBe(true);
    expect(voidMock).toHaveBeenCalledWith('tk', 'r1', 'c1', 'b1', 'hoja dañada');
    voidMock.mockRejectedValueOnce(new RentalCommandError(409, { code: 'CONTRACT_ALREADY_VOIDED', detail: 'x' }));
    await act(async () => {
      ok = await result.current.voidNumber('hoja dañada');
    });
    expect(ok).toBe(false);
    expect(result.current.error).toMatch(/ya fue anulado/);
  });

  it('WT1: viewDocument descarga el PDF, lo abre en pestaña nueva y NO llama a printRentalContract', async () => {
    listMock.mockResolvedValue({ issuedContracts: [entry] });
    const pdfBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    fetchDocMock.mockResolvedValue(pdfBlob);

    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));

    let ok = false;
    await act(async () => {
      ok = await result.current.viewDocument();
    });
    expect(ok).toBe(true);
    expect(fetchDocMock).toHaveBeenCalledWith('tk', 'r1', 'c1', 'b1');
    expect(openPdfMock).toHaveBeenCalledWith(pdfBlob, undefined);
    expect(printMock).not.toHaveBeenCalled();
  });

  it('WT1: mapea 404, 415, 409 y 502 en viewDocument con el mensaje y retryable correctos', async () => {
    listMock.mockResolvedValue({ issuedContracts: [] });
    const { result } = setup();
    await waitFor(() => expect(result.current.load).toBe('READY'));

    fetchDocMock.mockRejectedValueOnce(new RentalCommandError(404, { code: 'NO_ACTIVE_CONTRACT_TEMPLATE' }));
    await act(async () => { await result.current.viewDocument(); });
    expect(result.current.documentError).toBe('No hay plantilla de contrato activa para esta empresa.');
    expect(result.current.documentRetryable).toBe(false);

    fetchDocMock.mockRejectedValueOnce(new RentalCommandError(415, { code: 'CONTRACT_TEMPLATE_FORMAT_UNSUPPORTED' }));
    await act(async () => { await result.current.viewDocument(); });
    expect(result.current.documentError).toBe('La plantilla activa está en formato DOCX; por ahora solo se genera desde plantillas PDF.');
    expect(result.current.documentRetryable).toBe(false);

    fetchDocMock.mockRejectedValueOnce(new RentalCommandError(409, { code: 'CONTRACT_VOIDED', detail: 'El contrato está anulado.' }));
    await act(async () => { await result.current.viewDocument(); });
    expect(result.current.documentError).toBe('El contrato está anulado.');
    expect(result.current.documentRetryable).toBe(true);

    fetchDocMock.mockRejectedValueOnce(new RentalCommandError(502, { code: 'CONTRACT_TEMPLATE_STORAGE_ERROR' }));
    await act(async () => { await result.current.viewDocument(); });
    expect(result.current.documentError).toMatch(/almacenamiento/);
    expect(result.current.documentRetryable).toBe(true);
  });
});
