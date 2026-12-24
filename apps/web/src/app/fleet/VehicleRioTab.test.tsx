import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VehicleRioTab } from './VehicleRioTab';
import { buildRioSearch, describeClassifyError, describeRioError, rioBlocksVehicle, severityLabel, severityTone } from './fleet-rio-client';

const listMock = vi.fn();
const fetchMock = vi.fn();

vi.mock('../../api/auth-fetch', () => ({ authenticatedFetch: (...args: unknown[]) => fetchMock(...args) }));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { email: 'ops@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('./fleet-rio-client', async () => {
  const actual = await vi.importActual<typeof import('./fleet-rio-client')>('./fleet-rio-client');
  return { ...actual, listVehicleRio: (...args: unknown[]) => listMock(...args) };
});

const item = (id: string, over: Record<string, unknown> = {}) => ({
  id, observations: `Obs ${id}`, detail: null, observationStatus: 'PENDIENTE', severityGrade: 'PENDIENTE_CLASIFICAR',
  sourceFormatType: 'FORMATO_01_FIVI', sourceZone: 'Frontal', sourceItem: null, processType: 'RETURN', processId: 'p1',
  subsanacionAction: null, subsanatedByName: null, subsanatedAt: null, performedBy: 'u1',
  performedAt: '2026-12-01T15:00:00Z', documentUrl: null, ...over,
});

function renderTab(canSubsanate = true) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
      <VehicleRioTab vehicleId="veh-1" vehiclePlate="QAR-201" companyId="c1" branchId="b1" canSubsanate={canSubsanate} />
    </QueryClientProvider>,
  );
}

describe('VehicleRioTab', () => {
  beforeEach(() => {
    listMock.mockReset();
    fetchMock.mockReset();
  });

  it('lista pendientes y subsanadas y pagina por cursor con «Cargar más»', async () => {
    listMock
      .mockResolvedValueOnce({ items: [item('a'), item('b', { observationStatus: 'SUBSANADA', subsanacionAction: 'Se reparó', subsanatedByName: 'Ana' })], hasMore: true, nextCursorPerformedAt: '2026-12-01T14:00:00Z', nextCursorId: 'b' })
      .mockResolvedValueOnce({ items: [item('c')], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    renderTab();
    expect(await screen.findByTestId('rio-row-a')).toBeInTheDocument();
    expect(screen.getByTestId('rio-status-a')).toHaveTextContent('PENDIENTE');
    expect(screen.getByTestId('rio-status-b')).toHaveTextContent('SUBSANADA');
    expect(screen.getByText('Se reparó')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cargar más' }));
    expect(await screen.findByTestId('rio-row-c')).toBeInTheDocument();
    expect(listMock.mock.calls[1][2]).toMatchObject({ cursorPerformedAt: '2026-12-01T14:00:00Z', cursorId: 'b' });
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument();
  });

  it('envía los filtros elegidos y reinicia la lista', async () => {
    listMock.mockResolvedValue({ items: [item('a')], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    renderTab();
    await screen.findByTestId('rio-row-a');
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'PENDIENTE' } });
    fireEvent.change(screen.getByLabelText('Proceso'), { target: { value: 'RETURN' } });
    await waitFor(() => expect(listMock.mock.calls.at(-1)?.[2]).toMatchObject({ observationStatus: 'PENDIENTE', processType: 'RETURN' }));
    expect(listMock.mock.calls[0][2]).not.toHaveProperty('observationStatus');
  });

  it('muestra «Subsanar» solo con permiso y solo en pendientes', async () => {
    listMock.mockResolvedValue({ items: [item('a'), item('b', { observationStatus: 'SUBSANADA' })], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    const { unmount } = renderTab(true);
    await screen.findByTestId('rio-row-a');
    expect(screen.getByTestId('rio-subsanate-a')).toBeInTheDocument();
    expect(screen.queryByTestId('rio-subsanate-b')).not.toBeInTheDocument();
    unmount();
    renderTab(false);
    await screen.findByTestId('rio-row-a');
    expect(screen.queryByTestId('rio-subsanate-a')).not.toBeInTheDocument();
  });

  it('clasifica la gravedad con el selector y recarga la lista', async () => {
    listMock.mockResolvedValue({ items: [item('a')], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'a', vehicleId: 'veh-1', severityGrade: 'LEVE' }), { status: 200 }));
    renderTab(true);
    await screen.findByTestId('rio-row-a');
    expect(screen.getByTestId('rio-severity-badge-a')).toHaveTextContent('Sin clasificar');
    expect(screen.getByText('Bloquea el alquiler y la reserva')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('rio-severity-a'), { target: { value: 'LEVE' } });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/fleet\/operational-records\/a\/commands\/classify$/);
    expect(JSON.parse(init.body as string)).toEqual({ companyId: 'c1', branchId: 'b1', severityGrade: 'LEVE' });
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBeTruthy();
    await waitFor(() => expect(listMock.mock.calls.length).toBeGreaterThan(1));
  });

  it('refleja la gravedad nueva en la fila aunque la recarga de la lista tarde', async () => {
    listMock
      .mockResolvedValueOnce({ items: [item('a')], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null })
      .mockReturnValue(new Promise(() => { /* la recarga no termina */ }));
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: 'a', vehicleId: 'veh-1', severityGrade: 'GRAVE' }), { status: 200 }));
    renderTab(true);
    await screen.findByTestId('rio-row-a');
    fireEvent.change(screen.getByTestId('rio-severity-a'), { target: { value: 'GRAVE' } });
    await waitFor(() => expect(screen.getByTestId('rio-severity-badge-a')).toHaveTextContent('Grave'));
    expect(screen.getByTestId('rio-severity-a')).toHaveValue('GRAVE');
  });

  it('muestra «Solo advertencia» en una observación leve', async () => {
    listMock.mockResolvedValue({ items: [item('a', { severityGrade: 'LEVE' })], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    renderTab(true);
    await screen.findByTestId('rio-row-a');
    expect(screen.getByTestId('rio-severity-badge-a')).toHaveTextContent('Leve');
    expect(screen.getByText('Solo advertencia')).toBeInTheDocument();
    expect(screen.getByTestId('rio-severity-a')).toHaveValue('LEVE');
  });

  it('sin permiso no muestra el selector de gravedad, ni en subsanadas', async () => {
    listMock.mockResolvedValue({ items: [item('a'), item('b', { observationStatus: 'SUBSANADA', severityGrade: 'GRAVE' })], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    const { unmount } = renderTab(false);
    await screen.findByTestId('rio-row-a');
    expect(screen.queryByTestId('rio-severity-a')).not.toBeInTheDocument();
    unmount();
    renderTab(true);
    await screen.findByTestId('rio-row-b');
    expect(screen.queryByTestId('rio-severity-b')).not.toBeInTheDocument();
    expect(screen.getByTestId('rio-severity-badge-b')).toHaveTextContent('Grave');
  });

  it('muestra el error si no se puede clasificar', async () => {
    listMock.mockResolvedValue({ items: [item('a')], hasMore: false, nextCursorPerformedAt: null, nextCursorId: null });
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: 'NO_PENDING_OBSERVATION' }), { status: 400 }));
    renderTab(true);
    await screen.findByTestId('rio-row-a');
    fireEvent.change(screen.getByTestId('rio-severity-a'), { target: { value: 'GRAVE' } });
    expect(await screen.findByRole('alert')).toHaveTextContent(/ya fue subsanada/);
  });

  it('muestra el error del API dentro de la pestaña', async () => {
    const actual = await vi.importActual<typeof import('./fleet-rio-client')>('./fleet-rio-client');
    listMock.mockImplementation(actual.listVehicleRio);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ code: 'INVALID_DATE_RANGE' }), { status: 400 }));
    renderTab();
    expect(await screen.findByRole('alert')).toHaveTextContent(/rango de fechas/);
  });
});

describe('helpers RIO', () => {
  it('buildRioSearch omite vacíos y describeRioError traduce códigos', () => {
    expect(buildRioSearch({ companyId: 'c', branchId: 'b', processType: '', limit: 20, cursorId: 'x' })).toBe('companyId=c&branchId=b&limit=20&cursorId=x');
    expect(describeRioError(404, 'VEHICLE_NOT_FOUND')).toMatch(/ya no existe/);
    expect(describeRioError(403, undefined)).toMatch(/permiso/);
    expect(describeRioError(500, undefined)).toMatch(/\(500\)/);
  });
  it('severityLabel y rioBlocksVehicle siguen la regla del API', () => {
    expect(severityLabel('MODERADA')).toBe('Moderada');
    expect(severityLabel('PENDIENTE_CLASIFICAR')).toBe('Sin clasificar');
    expect(severityLabel(null)).toBe('Sin clasificar');
    expect(rioBlocksVehicle('LEVE')).toBe(false);
    expect(rioBlocksVehicle('MODERADA')).toBe(false);
    expect(rioBlocksVehicle('GRAVE')).toBe(true);
    expect(rioBlocksVehicle('PENDIENTE_CLASIFICAR')).toBe(true);
    expect(rioBlocksVehicle(null)).toBe(true);
    expect(describeClassifyError(403, undefined)).toMatch(/permiso/);
    expect(describeClassifyError(500, undefined)).toMatch(/\(500\)/);
  });
  it('severityTone distingue sin clasificar de grave', () => {
    expect(severityTone('PENDIENTE_CLASIFICAR')).toBe('none');
    expect(severityTone('GRAVE')).toBe('high');
    expect(severityTone('MODERADA')).toBe('mid');
    expect(severityTone(null)).toBe('none');
  });
});
