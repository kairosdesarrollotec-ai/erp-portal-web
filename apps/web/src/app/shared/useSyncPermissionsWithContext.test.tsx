import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useSyncPermissionsWithContext } from './useSyncPermissionsWithContext';
import { usePermissionsStore } from './usePermissions';

const getWorkContextAssignmentsMock = vi.fn();
const recallWorkContextMock = vi.fn();
const recallOfflineContextMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'admin@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') },
  }),
}));

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

vi.mock('../auth/work-context-memory', () => ({
  recallWorkContext: (...args: unknown[]) => recallWorkContextMock(...args),
}));

vi.mock('../../offline/session/offline-session', () => ({
  isNetworkFailure: (err: unknown) => err instanceof TypeError,
  recallContext: (...args: unknown[]) => recallOfflineContextMock(...args),
  recallPermissions: vi.fn().mockResolvedValue(null),
  rememberPermissions: vi.fn().mockResolvedValue(undefined),
}));

function Harness() {
  useSyncPermissionsWithContext();
  return null;
}

describe('useSyncPermissionsWithContext', () => {
  const loadSpy = vi.fn();

  beforeEach(() => {
    getWorkContextAssignmentsMock.mockReset();
    recallWorkContextMock.mockReset();
    recallOfflineContextMock.mockReset();
    loadSpy.mockReset().mockResolvedValue(undefined);
    usePermissionsStore.setState({
      status: 'idle',
      contextKey: null,
      granted: new Set(),
      matrixVersion: null,
      fromSnapshot: false,
      load: loadSpy,
    });
  });

  it('con contexto en location.state carga los permisos directo sin consultar asignaciones', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/reservas/r1', state: { companyId: 'c1', branchId: 'b1' } }]}>
        <Harness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(loadSpy).toHaveBeenCalledWith({ companyId: 'c1', branchId: 'b1' });
    });
    expect(getWorkContextAssignmentsMock).not.toHaveBeenCalled();
  });

  it('en recarga directa con >1 asignación usa recallWorkContext(assignments) como respaldo y carga permisos', async () => {
    const assignments = [
      { companyId: 'c1', companyName: 'Velox', branchId: 'b1', branchName: 'Ayacucho' },
      { companyId: 'c1', companyName: 'Velox', branchId: 'b2', branchName: 'Lima' },
    ];
    getWorkContextAssignmentsMock.mockResolvedValue(assignments);
    recallWorkContextMock.mockReturnValue(assignments[1]);

    render(
      <MemoryRouter initialEntries={['/reservas/r1']}>
        <Harness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(loadSpy).toHaveBeenCalledWith({ companyId: 'c1', branchId: 'b2' });
    });
    expect(recallWorkContextMock).toHaveBeenCalledWith(assignments);
  });

  it('en recarga directa con >1 asignación sin contexto recordado no carga permisos (queda idle)', async () => {
    const assignments = [
      { companyId: 'c1', companyName: 'Velox', branchId: 'b1', branchName: 'Ayacucho' },
      { companyId: 'c1', companyName: 'Velox', branchId: 'b2', branchName: 'Lima' },
    ];
    getWorkContextAssignmentsMock.mockResolvedValue(assignments);
    recallWorkContextMock.mockReturnValue(null);

    render(
      <MemoryRouter initialEntries={['/reservas/r1']}>
        <Harness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(recallWorkContextMock).toHaveBeenCalledWith(assignments);
    });
    expect(loadSpy).not.toHaveBeenCalled();
  });

  it('en recarga directa con exactamente 1 asignación la usa directo sin llamar recallWorkContext', async () => {
    const assignments = [{ companyId: 'c1', companyName: 'Velox', branchId: 'b1', branchName: 'Ayacucho' }];
    getWorkContextAssignmentsMock.mockResolvedValue(assignments);

    render(
      <MemoryRouter initialEntries={['/reservas/r1']}>
        <Harness />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(loadSpy).toHaveBeenCalledWith({ companyId: 'c1', branchId: 'b1' });
    });
    expect(recallWorkContextMock).not.toHaveBeenCalled();
  });
});
