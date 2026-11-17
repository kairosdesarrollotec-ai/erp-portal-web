import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { IncidentDetailScreen } from './IncidentDetailScreen';
import { IncidentCommandError } from './incidents-client';
import { baseContext, makeDetail, setupUser } from './test-utils';
import { setPermissions, INCIDENT_ALL, INCIDENT_FIELD, roleRef } from '../../test/permissions';
import { useWorkSession } from '../shared/useWorkSession';

const getIncidentMock = vi.fn();
const addActionMock = vi.fn();
const closeMock = vi.fn();
const referLegalMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));
vi.mock('../notifications/useNotifications', () => ({
  useNotifications: () => ({ unreadCount: 0, notifications: [], markRead: vi.fn(), reload: vi.fn() }),
}));
vi.mock('./incidents-client', async () => {
  const actual = await vi.importActual<typeof import('./incidents-client')>('./incidents-client');
  return {
    ...actual,
    getIncident: (...args: unknown[]) => getIncidentMock(...args),
    addIncidentAction: (...args: unknown[]) => addActionMock(...args),
    closeIncident: (...args: unknown[]) => closeMock(...args),
    referIncidentToLegal: (...args: unknown[]) => referLegalMock(...args),
  };
});

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderScreen() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <MemoryRouter initialEntries={[{ pathname: '/incidencias/inc-1', state: baseContext }]}>
        <Routes>
          <Route path="/incidencias" element={<div>bandeja de incidencias</div>} />
          <Route path="/incidencias/:id" element={<IncidentDetailScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function setMobile(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe('IncidentDetailScreen (INC-02)', () => {
  beforeEach(() => {
    getIncidentMock.mockReset();
    addActionMock.mockReset();
    closeMock.mockReset();
    referLegalMock.mockReset();
    setPermissions(INCIDENT_ALL);
    setMobile(false);
  });

  it('muestra los datos de la incidencia, enlaza la devolución vinculada a /devoluciones/:id/cierre y muestra el timeline cronológico', async () => {
    getIncidentMock.mockResolvedValue(makeDetail({ suggestion: 'Duplicar la llave', returnId: 'ret-87654321-dcba' }));
    renderScreen();

    expect(await screen.findByRole('heading', { level: 1, name: /Pérdida de llave/ })).toBeInTheDocument();
    expect(getIncidentMock).toHaveBeenCalledWith('fake-id-token', 'inc-1', 'c1', 'b1');
    expect(screen.getByText('Duplicar la llave')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Devolución ret-8765' })).toHaveAttribute(
      'href',
      '/devoluciones/ret-87654321-dcba/cierre',
    );
    const entries = within(screen.getByRole('list', { name: 'Historial de acciones' })).getAllByRole('listitem');
    expect(entries).toHaveLength(2);
    expect(entries[1]).toHaveTextContent('Se llamó al cliente para que busque la llave.');
  });

  it('O-66: "Incidencia reportada" del historial usa la misma hora que "Fecha de reporte"', async () => {
    getIncidentMock.mockResolvedValue(
      makeDetail({
        reportedAt: '2026-10-05T22:16:00Z',
        actions: [
          { id: 'act-1', kind: 'REPORTED', description: 'Reporte inicial', authorUserId: 'user-0001-bbbb', createdAt: '2026-10-05T22:18:00Z' },
          { id: 'act-2', kind: 'ACTION', description: 'Se llamó al cliente', authorUserId: 'user-0001-bbbb', createdAt: '2026-10-05T23:00:00Z' },
        ],
      }),
    );
    renderScreen();
    await screen.findByRole('heading', { level: 1, name: /Pérdida de llave/ });
    const entries = within(screen.getByRole('list', { name: 'Historial de acciones' })).getAllByRole('listitem');
    const reportedTime = entries[0].querySelector('time');
    expect(reportedTime).toHaveAttribute('datetime', '2026-10-05T22:16:00Z');
    const actionTime = entries[1].querySelector('time');
    expect(actionTime).toHaveAttribute('datetime', '2026-10-05T23:00:00Z');
    const reportDate = screen.getByText('Fecha de reporte').nextElementSibling;
    expect(reportedTime?.textContent).toBe(reportDate?.textContent);
  });

  it('el historial es solo lectura: ninguna entrada tiene botones de editar o eliminar', async () => {
    getIncidentMock.mockResolvedValue(makeDetail());
    renderScreen();
    const timeline = await screen.findByRole('list', { name: 'Historial de acciones' });

    expect(within(timeline).queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /editar|eliminar|borrar/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /editar|eliminar|borrar/i })).toBeNull();
  });

  it('el foco inicial queda en "Agregar nueva acción"', async () => {
    getIncidentMock.mockResolvedValue(makeDetail());
    renderScreen();
    const field = await screen.findByLabelText('Agregar nueva acción');
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('agrega una acción con If-Match (version) y actualiza el timeline', async () => {
    const user = setupUser();
    getIncidentMock.mockResolvedValue(makeDetail());
    const newEntry = {
      id: 'act-3',
      kind: 'ACTION' as const,
      description: 'Cliente devolvió la llave',
      authorUserId: 'user-0001-bbbb',
      createdAt: '2026-10-05T12:00:00Z',
    };
    addActionMock.mockResolvedValue(makeDetail({ version: 4, actions: [...makeDetail().actions, newEntry] }));
    renderScreen();

    const field = await screen.findByLabelText('Agregar nueva acción');
    const add = screen.getByRole('button', { name: 'Agregar' });
    expect(add).toBeDisabled();
    await user.type(field, '  Cliente devolvió la llave ');
    await user.click(add);

    await waitFor(() =>
      expect(addActionMock).toHaveBeenCalledWith('fake-id-token', 'inc-1', 3, 'c1', 'b1', 'Cliente devolvió la llave'),
    );
    expect(await screen.findByText('Cliente devolvió la llave')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Acción agregada al historial.');
    expect(screen.getByLabelText('Agregar nueva acción')).toHaveValue('');
  });

  it('"Cerrar incidencia" queda deshabilitado hasta tener resumen y cierra con If-Match', async () => {
    const user = setupUser();
    getIncidentMock.mockResolvedValue(makeDetail());
    closeMock.mockResolvedValue(makeDetail({ status: 'CERRADA', resolutionSummary: 'Llave recuperada', version: 4 }));
    renderScreen();

    const closeButton = await screen.findByRole('button', { name: 'Cerrar incidencia' });
    expect(closeButton).toBeDisabled();
    await user.type(screen.getByLabelText('Resumen de resolución'), '   ');
    expect(closeButton).toBeDisabled();
    await user.type(screen.getByLabelText('Resumen de resolución'), 'Llave recuperada');
    expect(closeButton).toBeEnabled();
    await user.click(closeButton);

    await waitFor(() =>
      expect(closeMock).toHaveBeenCalledWith('fake-id-token', 'inc-1', 3, 'c1', 'b1', 'Llave recuperada'),
    );
    expect(await screen.findByText(/el historial es de solo lectura/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cerrar incidencia' })).toBeNull();
    expect(screen.queryByLabelText('Agregar nueva acción')).toBeNull();
    expect(screen.getByText('Llave recuperada')).toBeInTheDocument();
  });

  it('deriva a vía legal pidiendo motivo', async () => {
    const user = setupUser();
    getIncidentMock.mockResolvedValue(makeDetail({ severity: 'GRAVE' }));
    referLegalMock.mockResolvedValue(makeDetail({ severity: 'GRAVE', status: 'VIA_LEGAL', version: 4 }));
    renderScreen();

    await user.click(await screen.findByRole('button', { name: 'Derivar a vía legal' }));
    const dialog = screen.getByRole('dialog', { name: 'Derivar a vía legal' });
    const confirm = within(dialog).getByRole('button', { name: 'Confirmar derivación' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Motivo de la derivación'), 'Vehículo no devuelto');
    await user.click(confirm);

    await waitFor(() =>
      expect(referLegalMock).toHaveBeenCalledWith('fake-id-token', 'inc-1', 3, 'c1', 'b1', 'Vehículo no devuelto'),
    );
    expect(await screen.findByText(/derivada a vía legal: el historial es de solo lectura/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('un 409 recarga la incidencia y avisa que la versión estaba desactualizada', async () => {
    const user = setupUser();
    getIncidentMock
      .mockResolvedValueOnce(makeDetail())
      .mockResolvedValueOnce(makeDetail({ version: 5, description: 'Descripción actualizada por otro usuario' }));
    addActionMock.mockRejectedValue(new IncidentCommandError(409, { code: 'VERSION_CONFLICT' }));
    renderScreen();

    await user.type(await screen.findByLabelText('Agregar nueva acción'), 'Nueva acción');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Otra persona modificó esta incidencia/);
    expect(await screen.findByText('Descripción actualizada por otro usuario')).toBeInTheDocument();
    expect(getIncidentMock).toHaveBeenCalledTimes(2);
    // El texto que el usuario estaba escribiendo se conserva.
    expect(screen.getByLabelText('Agregar nueva acción')).toHaveValue('Nueva acción');
  });

  it('un 422 muestra el mensaje de regla de negocio sin recargar', async () => {
    const user = setupUser();
    getIncidentMock.mockResolvedValue(makeDetail());
    closeMock.mockRejectedValue(new IncidentCommandError(422, { code: 'SOME_RULE', detail: 'x' }));
    renderScreen();

    await user.type(await screen.findByLabelText('Resumen de resolución'), 'Resumen');
    await user.click(screen.getByRole('button', { name: 'Cerrar incidencia' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('La operación no cumple las reglas de negocio vigentes.');
    expect(getIncidentMock).toHaveBeenCalledTimes(1);
  });

  it('estado NOT_FOUND y vuelta a la bandeja', async () => {
    getIncidentMock.mockRejectedValue(Object.assign(new Error('nf'), { status: 404 }));
    renderScreen();
    expect(await screen.findByText('No encontramos esta incidencia en tu empresa y sede.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Volver a la bandeja/ }));
    expect(await screen.findByText('bandeja de incidencias')).toBeInTheDocument();
  });

  it('quien no tiene ADD_ACTION ni CLOSE no ve el formulario de acciones ni "Cerrar incidencia" (rol con VIEW+CREATE)', async () => {
    setPermissions(INCIDENT_FIELD);
    getIncidentMock.mockResolvedValue(makeDetail());
    renderScreen();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByLabelText('Agregar nueva acción')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cerrar incidencia' })).toBeNull();
  });

  it('en móvil el timeline es colapsable (empieza colapsado y se expande con el botón)', async () => {
    setMobile(true);
    getIncidentMock.mockResolvedValue(makeDetail());
    renderScreen();

    const toggle = await screen.findByRole('button', { name: 'Ver historial (2)' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Historial de acciones' })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Ocultar historial' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('list', { name: 'Historial de acciones' })).toBeInTheDocument();
  });

  it('no tiene violaciones de accesibilidad (axe)', async () => {
    getIncidentMock.mockResolvedValue(makeDetail());
    const { container } = renderScreen();
    await screen.findByRole('heading', { level: 1 });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('UNAUTHORIZED_DRIVER: quien no es Gerencia ve el aviso y no ve cerrar ni derivar', async () => {
    useWorkSession.setState({ role: roleRef('ADMINISTRACION') });
    getIncidentMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE' }));
    renderScreen();
    expect(await screen.findByRole('heading', { level: 1, name: /Conductor no autorizado/ })).toBeInTheDocument();
    expect(screen.getByTestId('unauthorized-driver-notice')).toHaveTextContent(/la toma Gerencia caso por caso/);
    expect(screen.getByTestId('unauthorized-driver-notice')).toHaveTextContent(/Solo Gerencia puede resolver, cerrar o derivar/);
    expect(screen.queryByRole('button', { name: 'Cerrar incidencia' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Derivar a vía legal' })).toBeNull();
  });

  it('UNAUTHORIZED_DRIVER: Gerencia si puede cerrar y derivar', async () => {
    useWorkSession.setState({ role: roleRef('GERENCIA') });
    getIncidentMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE' }));
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Cerrar incidencia' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Derivar a vía legal' })).toBeInTheDocument();
  });

  it('otros tipos no dependen del rol Gerencia', async () => {
    useWorkSession.setState({ role: roleRef('ADMINISTRACION') });
    getIncidentMock.mockResolvedValue(makeDetail());
    renderScreen();
    expect(await screen.findByRole('button', { name: 'Cerrar incidencia' })).toBeInTheDocument();
  });

  it('traduce 403 MANAGEMENT_DECISION_REQUIRED al cerrar', async () => {
    useWorkSession.setState({ role: roleRef('GERENCIA') });
    getIncidentMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE' }));
    closeMock.mockRejectedValue(new IncidentCommandError(403, { code: 'MANAGEMENT_DECISION_REQUIRED' }));
    renderScreen();
    fireEvent.change(await screen.findByLabelText('Resumen de resolución'), { target: { value: 'Se retiene la garantía' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar incidencia' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/solo Gerencia/);
  });

  it('UNAUTHORIZED_DRIVER: cerrar envia el resultado estructurado de la decision (por defecto sin consecuencias)', async () => {
    useWorkSession.setState({ role: roleRef('GERENCIA') });
    getIncidentMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE' }));
    closeMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE', status: 'CERRADA', version: 4 }));
    renderScreen();

    expect(await screen.findByRole('group', { name: 'Decisión de Gerencia' })).toBeInTheDocument();
    expect(screen.getByTestId('decision-outcome-summary')).toHaveTextContent('no se retiene la garantía; se mantiene el contrato');
    fireEvent.change(screen.getByLabelText('Resumen de resolución'), { target: { value: 'Se mantiene el contrato' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar incidencia' }));

    await waitFor(() =>
      expect(closeMock).toHaveBeenCalledWith('fake-id-token', 'inc-1', 3, 'c1', 'b1', 'Se mantiene el contrato', {
        retainGuarantee: false,
        terminateContract: false,
      }),
    );
  });

  it('UNAUTHORIZED_DRIVER: derivar a vía legal envia garantia retenida y contrato resuelto', async () => {
    const user = setupUser();
    useWorkSession.setState({ role: roleRef('GERENCIA') });
    getIncidentMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE' }));
    referLegalMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE', status: 'VIA_LEGAL', version: 4 }));
    renderScreen();

    await user.click(await screen.findByLabelText('Retener la garantía del alquiler'));
    await user.click(screen.getByLabelText('Resolver el contrato'));
    expect(screen.getByTestId('decision-outcome-summary')).toHaveTextContent('se retiene la garantía; se resuelve el contrato');
    await user.click(screen.getByRole('button', { name: 'Derivar a vía legal' }));
    const dialog = screen.getByRole('dialog', { name: 'Derivar a vía legal' });
    await user.type(within(dialog).getByLabelText('Motivo de la derivación'), 'Conductor no firmante');
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar derivación' }));

    await waitFor(() =>
      expect(referLegalMock).toHaveBeenCalledWith('fake-id-token', 'inc-1', 3, 'c1', 'b1', 'Conductor no firmante', {
        retainGuarantee: true,
        terminateContract: true,
      }),
    );
  });

  it('otros tipos no muestran la decision estructurada', async () => {
    getIncidentMock.mockResolvedValue(makeDetail());
    renderScreen();
    await screen.findByRole('button', { name: 'Cerrar incidencia' });
    expect(screen.queryByRole('group', { name: 'Decisión de Gerencia' })).toBeNull();
  });

  it('traduce 422 MANAGEMENT_DECISION_OUTCOME_REQUIRED', async () => {
    useWorkSession.setState({ role: roleRef('GERENCIA') });
    getIncidentMock.mockResolvedValue(makeDetail({ type: 'UNAUTHORIZED_DRIVER', severity: 'GRAVE' }));
    closeMock.mockRejectedValue(new IncidentCommandError(422, { code: 'MANAGEMENT_DECISION_OUTCOME_REQUIRED' }));
    renderScreen();
    fireEvent.change(await screen.findByLabelText('Resumen de resolución'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar incidencia' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/resultado de la decisión de Gerencia/);
  });
});
