import { renderHook, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const q = vi.hoisted(() => ({ items: [] as unknown[] }));
vi.mock('../queue/evidence-upload-queue', () => ({
  getPendingEvidence: vi.fn(async () => q.items),
  getPendingEvidenceForReturn: vi.fn(async () => q.items),
  markEvidenceSynced: vi.fn(async () => undefined),
  markEvidenceFailed: vi.fn(async () => undefined),
  getUnreportedEvidence: vi.fn(async () => []),
  markEvidenceReported: vi.fn(async () => undefined),
  ensureEvidenceHash: vi.fn(async () => 'a'.repeat(64)),
  markEvidenceSlots: vi.fn(async () => undefined),
  markEvidenceUploaded: vi.fn(async () => undefined),
}));
vi.mock('../queue/sync-draft-store', () => ({
  clearSyncedDraft: vi.fn(async () => undefined),
  getSyncDraft: vi.fn(async () => undefined),
  getUnsentFieldEdits: vi.fn(async () => []),
  markFieldEditsSent: vi.fn(async () => undefined),
  applyServerFieldRevisions: vi.fn(async () => undefined),
}));
vi.mock('../../app/sync/sync-client', () => ({ syncChecklist: vi.fn() }));
const rental = vi.hoisted(() => ({
  req: vi.fn(async () => ({ uploadUrl: 'u', objectUrl: 'o' })),
  put: vi.fn(async () => undefined),
  rec: vi.fn(async () => ({})),
}));
vi.mock('../../app/rentals/rentals-documents-client', () => ({
  requestEvidenceUploadSession: rental.req,
  uploadEvidenceToGcs: rental.put,
  recordEvidence: rental.rec,
}));
const ret = vi.hoisted(() => ({
  req: vi.fn(async () => ({ uploadUrl: 'u', objectUrl: 'o' })),
  put: vi.fn(async () => undefined),
  rec: vi.fn(async () => ({})),
}));
vi.mock('../../app/returns/returns-evidence-client', () => ({
  requestReturnEvidenceUploadSession: ret.req,
  uploadReturnEvidenceToGcs: ret.put,
  recordReturnEvidence: ret.rec,
}));

import { useSyncManager } from './use-sync-manager';
import { markEvidenceSynced, markEvidenceUploaded, markEvidenceFailed } from '../queue/evidence-upload-queue';

const blob = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
const getIdToken = async () => 't';

describe('useSyncManager', () => {
  beforeEach(() => vi.clearAllMocks());

  it('DEV-04: sube items de devolucion a los endpoints de returns', async () => {
    q.items = [{ id: 1, returnId: 'ret-1', rentalId: null, type: 'PHOTO', zone: 'FRONTAL', mimeType: 'image/jpeg', blob, status: 'pending' }];
    const { result } = renderHook(() => useSyncManager({ returnId: 'ret-1', companyId: 'c', branchId: 'b', getIdToken }));
    act(() => result.current.triggerSync());
    await waitFor(() => expect(markEvidenceSynced).toHaveBeenCalledWith(1));
    expect(ret.req).toHaveBeenCalledWith('t', 'ret-1', 'c', 'b', 'PHOTO', 'FRONTAL', 'image/jpeg', 1);
    expect(ret.rec.mock.calls[0].slice(0, 7)).toEqual(['t', 'ret-1', 'c', 'b', 'PHOTO', 'FRONTAL', 'o']);
    expect(rental.req).not.toHaveBeenCalled();
  });

  it('ENTREGA-04: sube items de alquiler a los endpoints de rentals', async () => {
    q.items = [{ id: 2, rentalId: 'r-1', returnId: null, type: 'VIDEO', zone: 'INTERIOR', mimeType: 'video/mp4', blob, status: 'pending' }];
    const { result } = renderHook(() => useSyncManager({ rentalId: 'r-1', companyId: 'c', branchId: 'b', getIdToken }));
    act(() => result.current.triggerSync());
    await waitFor(() => expect(markEvidenceSynced).toHaveBeenCalledWith(2));
    expect(rental.rec).toHaveBeenCalled();
    expect(ret.req).not.toHaveBeenCalled();
  });

  it('O-67: guarda el objectUrl tras el PUT y registra con una Idempotency-Key estable por captura', async () => {
    q.items = [{ id: 5, returnId: 'ret-1', rentalId: null, type: 'PHOTO', zone: 'FRONTAL', mimeType: 'image/jpeg', blob, status: 'pending', clientCaptureId: 'cap-1' }];
    const { result } = renderHook(() => useSyncManager({ returnId: 'ret-1', companyId: 'c', branchId: 'b', getIdToken }));
    act(() => result.current.triggerSync());
    await waitFor(() => expect(markEvidenceSynced).toHaveBeenCalledWith(5));
    expect(markEvidenceUploaded).toHaveBeenCalledWith(5, 'o');
    expect(ret.rec).toHaveBeenCalledWith('t', 'ret-1', 'c', 'b', 'PHOTO', 'FRONTAL', 'o', 'evidence-cap-1');
  });

  it('O-67: si el archivo ya se subio (objectUrl guardado) el reintento no pide otra sesion ni repite el PUT, solo el registro', async () => {
    q.items = [
      { id: 6, returnId: 'ret-1', rentalId: null, type: 'PHOTO', zone: 'FRONTAL', mimeType: 'image/jpeg', blob, status: 'error', clientCaptureId: 'cap-2', objectUrl: 'ya-subido' },
    ];
    const { result } = renderHook(() => useSyncManager({ returnId: 'ret-1', companyId: 'c', branchId: 'b', getIdToken }));
    act(() => result.current.triggerSync());
    await waitFor(() => expect(markEvidenceSynced).toHaveBeenCalledWith(6));
    expect(ret.req).not.toHaveBeenCalled();
    expect(ret.put).not.toHaveBeenCalled();
    expect(ret.rec).toHaveBeenCalledWith('t', 'ret-1', 'c', 'b', 'PHOTO', 'FRONTAL', 'ya-subido', 'evidence-cap-2');
  });

  it('O-67: un fallo del registro conserva el objectUrl y refresca al terminar (onSyncComplete)', async () => {
    q.items = [{ id: 7, returnId: 'ret-1', rentalId: null, type: 'PHOTO', zone: 'FRONTAL', mimeType: 'image/jpeg', blob, status: 'pending', clientCaptureId: 'cap-3' }];
    ret.rec.mockRejectedValueOnce(new Error('timeout'));
    const onSyncComplete = vi.fn();
    const { result } = renderHook(() => useSyncManager({ returnId: 'ret-1', companyId: 'c', branchId: 'b', getIdToken, onSyncComplete }));
    act(() => result.current.triggerSync());
    await waitFor(() => expect(markEvidenceFailed).toHaveBeenCalledWith(7, 'timeout'));
    expect(markEvidenceUploaded).toHaveBeenCalledWith(7, 'o');
    await waitFor(() => expect(onSyncComplete).toHaveBeenCalled());
  });
});
