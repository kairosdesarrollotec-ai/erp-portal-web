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

// Decisión 1-dic: videos >= 5 min; jsdom no carga metadatos de video, se inyecta el lector de duración.
const durationMock = vi.hoisted(() => vi.fn());
vi.mock('../shared/video-duration', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../shared/video-duration')>();
  return {
    ...actual,
    validateChecklistVideoDuration: (file: File) => actual.validateChecklistVideoDuration(file, durationMock),
    measureChecklistVideoDuration: (file: File) => actual.measureChecklistVideoDuration(file, durationMock),
  };
});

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
    durationMock.mockReset();
    durationMock.mockResolvedValue(360);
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

  it('velocidad: las fotos piden URL y hacen el PUT en paralelo y el registro sigue en orden', async () => {
    let enCurso = 0;
    let maxEnCurso = 0;
    m.put.mockImplementation(async () => {
      enCurso += 1;
      maxEnCurso = Math.max(maxEnCurso, enCurso);
      await new Promise((r) => setTimeout(r, 20));
      enCurso -= 1;
    });
    m.rec.mockResolvedValue({ id: 'x', type: 'PHOTO', zone: 'FRONTAL' });
    const { result } = renderHook(() => useReturnEvidence('ret-1', context as never, getIdToken));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      await result.current.upload('PHOTO', 'FRONTAL', [photo('a.jpg'), photo('b.jpg'), photo('c.jpg'), photo('d.jpg')]);
    });
    expect(maxEnCurso).toBeGreaterThan(1);
    expect(maxEnCurso).toBeLessThanOrEqual(3);
    expect(m.req).toHaveBeenCalledTimes(4);
    expect(m.put).toHaveBeenCalledTimes(4);
    expect(m.rec).toHaveBeenCalledTimes(4);
  });

  it('un video de menos de 5:00 no se sube y deja el mensaje; no pide URL firmada', async () => {
    durationMock.mockResolvedValue(130);
    const { result } = renderHook(() => useReturnEvidence('ret-1', context as never, getIdToken));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      await result.current.upload('VIDEO', 'FRONTAL', [new File(['x'], 'v.mp4', { type: 'video/mp4' })]);
    });
    expect(result.current.error).toBe('El video duró 2:10; el mínimo es 5:00.');
    expect(m.req).not.toHaveBeenCalled();
  });

  it('un video de 5:00 o más se sube; las fotos no consultan la duración', async () => {
    m.rec.mockResolvedValue({ id: 'v1', type: 'VIDEO', zone: 'FRONTAL' });
    const { result } = renderHook(() => useReturnEvidence('ret-1', context as never, getIdToken));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await act(async () => {
      await result.current.upload('VIDEO', 'FRONTAL', [new File(['x'], 'v.mp4', { type: 'video/mp4' })]);
    });
    expect(m.rec).toHaveBeenCalledTimes(1);
    durationMock.mockClear();
    m.rec.mockResolvedValue({ id: 'p1', type: 'PHOTO', zone: 'FRONTAL' });
    await act(async () => {
      await result.current.upload('PHOTO', 'FRONTAL', [photo()]);
    });
    expect(durationMock).not.toHaveBeenCalled();
  });
});
