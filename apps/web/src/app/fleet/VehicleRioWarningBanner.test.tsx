import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehicleRioWarningBanner } from './VehicleRioWarningBanner';

const listMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { email: 'ops@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('./fleet-rio-client', async () => {
  const actual = await vi.importActual<typeof import('./fleet-rio-client')>('./fleet-rio-client');
  return { ...actual, listVehicleRio: (...args: unknown[]) => listMock(...args) };
});

const item = (id: string, severityGrade: string) => ({
  id, observations: `Obs ${id}`, detail: null, observationStatus: 'PENDIENTE', severityGrade,
  sourceFormatType: 'FORMATO_01_FIVI', sourceZone: null, sourceItem: null, processType: 'RETURN', processId: 'p1',
  subsanacionAction: null, subsanatedByName: null, subsanatedAt: null, performedBy: 'u1',
  performedAt: '2026-12-01T15:00:00Z', documentUrl: null,
});
const page = (items: unknown[], hasMore = false) => ({ items, hasMore, nextCursorPerformedAt: null, nextCursorId: null });

function renderBanner(onViewRio = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <VehicleRioWarningBanner vehicleId="veh-1" companyId="c1" branchId="b1" onViewRio={onViewRio} />
    </QueryClientProvider>,
  );
  return onViewRio;
}

describe('VehicleRioWarningBanner', () => {
  beforeEach(() => listMock.mockReset());

  it('cuenta solo las pendientes leves y moderadas y avisa que no bloquean', async () => {
    listMock.mockResolvedValue(page([item('a', 'LEVE'), item('b', 'MODERADA'), item('c', 'GRAVE'), item('d', 'PENDIENTE_CLASIFICAR')]));
    renderBanner();
    expect(await screen.findByTestId('rio-warning-banner')).toHaveTextContent('2 observaciones leves o moderadas pendientes');
    expect(screen.getByTestId('rio-warning-banner')).toHaveTextContent('no impiden alquilar ni reservar');
    expect(listMock.mock.calls[0][2]).toMatchObject({ observationStatus: 'PENDIENTE' });
  });

  it('no se muestra si solo hay graves o sin clasificar', async () => {
    listMock.mockResolvedValue(page([item('c', 'GRAVE')]));
    renderBanner();
    await vi.waitFor(() => expect(listMock).toHaveBeenCalled());
    expect(screen.queryByTestId('rio-warning-banner')).not.toBeInTheDocument();
  });

  it('«Ver observaciones» abre la pestaña RIO', async () => {
    listMock.mockResolvedValue(page([item('a', 'LEVE')]));
    const onViewRio = renderBanner();
    expect(await screen.findByTestId('rio-warning-banner')).toHaveTextContent('1 observación leve o moderada pendiente');
    fireEvent.click(screen.getByRole('button', { name: 'Ver observaciones' }));
    expect(onViewRio).toHaveBeenCalledTimes(1);
  });
});
