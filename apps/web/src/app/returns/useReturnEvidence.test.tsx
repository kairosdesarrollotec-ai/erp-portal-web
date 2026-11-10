import { renderHook, act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  list: vi.fn(),
  req: vi.fn(),
  put: vi.fn(),
  rec: vi.fn(),
  del: vi.fn(),
}));

vi.mock('./returns-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./returns-client')>()),
  listReturnEvidence: m.list,
  requestReturnEvidenceUploadSession: m.req,
  uploadReturnEvidenceToGcs: m.put,
  recordReturnEvidence: m.rec,
  deleteReturnEvidence: m.del,
}));

import { useReturnEvidence } from './useReturnEvidence';

const context = { companyId: 'c1', branchId: 'b1', companyName: 'Empresa', branchName: 'Sede' };
const getIdToken = async () => 'tok';
const photo = (name = 'foto.jpg') => new File(['x'], name, { type: 'image/jpeg', lastModified: 1000 });

describe('useReturnEvidence (O-67)', () => {
  beforeEach(() => {
    Object.values(m).forEach((fn) => fn.mockReset());
    m.list.mockResolvedValue([]);
    m.req.mockResolvedValue({ uploadUrl: 'https://gcs/put', objectUrl: 'https://gcs/obj-1' });
    m.put.mockResolvedValue(undefined);
  });

  it('agrega al contador lo que confirma el servidor al registrar, sin duplicar por id', async () => {
    m.rec.mockResolvedValue({ id: 'e1', type: 'PHOTO', zone: 'FRONTAL' });
    // El listado final del servidor ya incluye la misma evidencia: no debe contarse dos veces.
    m.list.mockResolvedValueOnce([]).mockResolvedValue([{ id: 'e1', type: 'PHOTO', zone: 'FRONTAL' }]);
    const { result } = renderHook(() => useReturnEvidence('ret-1', context as never, getIdToken));
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      await result.current.upload('PHOTO', 'FRONTAL', [photo()]);
    });
    expect(result.current.evidence).toHaveLength(1);
  });

  it('si el registro falla, el reintento con el mismo archivo no pide otra URL ni repite el PUT y usa la misma Idempotency-Key', async () => {
    m.rec.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ id: 'e1', type: 'PHOTO', zone: 'FRONTAL' });
    const { result } = renderHook(() => useReturnEvidence('ret-1', context as never, getIdToken));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const file = photo();

    await act(async () => {
      await result.current.upload('PHOTO', 'FRONTAL', [file]);
    });
    expect(result.current.error).toBeTruthy();
    await act(async () => {
      await result.current.upload('PHOTO', 'FRONTAL', [file]);
    });

    expect(m.req).toHaveBeenCalledTimes(1);
    expect(m.put).toHaveBeenCalledTimes(1);
    expect(m.rec).toHaveBeenCalledTimes(2);
    const [first, second] = m.rec.mock.calls;
    expect(second[6]).toBe('https://gcs/obj-1');
    expect(second[7]).toBe(first[7]);
    expect(typeof first[7]).toBe('string');
  });

  it('archivos distintos usan claves distintas', async () => {
    m.rec.mockResolvedValue({ id: 'x', type: 'PHOTO', zone: 'FRONTAL' });
    const { result } = renderHook(() => useReturnEvidence('ret-1', context as never, getIdToken));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      await result.current.upload('PHOTO', 'FRONTAL', [photo('a.jpg'), photo('b.jpg')]);
    });
    expect(m.rec.mock.calls[0][7]).not.toBe(m.rec.mock.calls[1][7]);
  });
});
