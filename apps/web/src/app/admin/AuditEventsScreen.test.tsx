import { describe, it, expect, vi, beforeEach } from 'vitest';

// AppHeader monta GlobalSearch (react-query); estas pruebas no usan QueryClientProvider.
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuditEventsScreen, formatEventSummary } from './AuditEventsScreen';

const listAuditEventsMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'admin@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('./audit-events-client', async () => {
  const actual = await vi.importActual<typeof import('./audit-events-client')>('./audit-events-client');
  return {
    ...actual,
    listAuditEvents: (...args: unknown[]) => listAuditEventsMock(...args),
  };
});

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/admin/auditoria', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } },
      ]}
    >
      <Routes>
        <Route path="/admin/auditoria" element={<AuditEventsScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AuditEventsScreen (ADM-04)', () => {
  beforeEach(() => {
    listAuditEventsMock.mockReset();
  });

  it('muestra el historial de auditoria con actor, tipo y detalle', async () => {
    listAuditEventsMock.mockResolvedValue([
      {
        id: 'event-1',
        actorFirebaseUid: 'uid-1',
        actorEmail: 'admin@veloxrent.pe',
        entityType: 'admin_user_assignment',
        entityId: 'uid-target',
        action: 'USER_ASSIGNMENT_CREATED_OR_REACTIVATED',
        changes: { targetEmail: 'nuevo@veloxrent.pe' },
        createdAt: '2026-09-23T12:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByText('admin@veloxrent.pe')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Usuarios y asignaciones' })).toBeInTheDocument();
    // La etiqueta aparece en la columna Acción y como resumen del detalle (O-59: ya no cae al código en minúsculas).
    expect(screen.getAllByText('Asignación creada o reactivada').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Ver cambios/)).toBeInTheDocument();
    expect(screen.getByText('Correo del usuario:')).toBeInTheDocument();
    // 2026-09-23T12:00Z = 07:00 en Lima, sin depender de la zona del navegador.
    expect(screen.getByText('23/09/2026 07:00')).toBeInTheDocument();
  });

  it('muestra el actor con correo arriba y nombre abajo cuando actorName esta disponible', async () => {
    listAuditEventsMock.mockResolvedValue([
      {
        id: 'event-actor-name',
        actorFirebaseUid: 'uid-2',
        actorEmail: 'admin@veloxrent.pe',
        actorName: 'Administrador Velox',
        entityType: 'vehicle',
        entityId: 'veh-1',
        action: 'VEHICLE_UPDATED',
        changes: { fuelPenaltyPerLine: { from: 35, to: 45 } },
        createdAt: '2026-09-23T12:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByTestId('actor-label-primary')).toHaveTextContent('admin@veloxrent.pe');
    expect(screen.getByTestId('actor-label-secondary')).toHaveTextContent('Administrador Velox');
    expect(screen.getAllByText('Vehículo actualizado').length).toBeGreaterThan(0);
    expect(screen.getByText(/Multa de combustible por línea:/)).toBeInTheDocument();
    expect(screen.getByText(/de 35 a 45/)).toBeInTheDocument();
  });

  it('muestra el correo primero y el nombre del actor debajo cuando actorName está disponible', async () => {
    listAuditEventsMock.mockResolvedValue([
      {
        id: 'event-actor',
        actorFirebaseUid: 'uid-actor',
        actorName: 'Carlos Administrador',
        actorEmail: 'carlos@veloxrent.pe',
        entityType: 'rental',
        entityId: 'rent-1',
        action: 'RENTAL_CREATED',
        changes: null,
        createdAt: '2026-09-23T12:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByTestId('actor-label-primary')).toHaveTextContent('carlos@veloxrent.pe');
    expect(screen.getByTestId('actor-label-secondary')).toHaveTextContent('Carlos Administrador');
    expect(screen.getByRole('cell', { name: 'Alquileres y devoluciones' })).toBeInTheDocument();
    expect(screen.getByText('Alquiler registrado')).toBeInTheDocument();
  });

  it('O-34: muestra resúmenes en español por tipo de evento en vez de solo JSON crudo', async () => {
    listAuditEventsMock.mockResolvedValue([
      {
        id: 'event-close',
        actorFirebaseUid: 'uid-1',
        actorEmail: 'admin@veloxrent.pe',
        entityType: 'rental',
        entityId: 'ret-1',
        action: 'RETURN_CLOSED',
        changes: { returnId: 'ret-1', vehiclePlate: 'ABC-123' },
        createdAt: '2026-09-23T12:00:00.000Z',
      },
      {
        id: 'event-breach',
        actorFirebaseUid: 'uid-2',
        actorEmail: 'gerencia@veloxrent.pe',
        entityType: 'rental',
        entityId: 'rent-2',
        action: 'SERIOUS_BREACH_REGISTERED',
        changes: { penaltyAmount: 1000 },
        createdAt: '2026-09-23T13:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByText('Devolución cerrada · vehículo disponible')).toBeInTheDocument();
    expect(screen.getByText('Falta grave registrada · garantía retenida S/ 1000.00')).toBeInTheDocument();
    expect(screen.getAllByText('Ver detalle técnico')).toHaveLength(2);
  });

  it('muestra OPERATIONAL_OBSERVATION_SUBSANATED en español, con acción de subsanación y sin UID ni recordId', async () => {
    listAuditEventsMock.mockResolvedValue([
      {
        id: 'event-subsanated',
        actorFirebaseUid: 'uid-gerente',
        actorEmail: 'gerencia@veloxrent.pe',
        actorName: 'Carlos Gerente',
        entityType: 'vehicle',
        entityId: 'veh-1',
        action: 'OPERATIONAL_OBSERVATION_SUBSANATED',
        changes: {
          subsanacionAction: 'Se reparó la fisura en taller autorizado',
          subsanatedByName: 'Carlos Gerente',
          subsanatedAt: '2026-11-23T10:00:00.000Z',
          subsanatedBy: 'uid-gerente-interno',
          recordId: 'rec-rio-123',
        },
        createdAt: '2026-11-23T10:00:00.000Z',
      },
    ]);
    renderScreen();

    expect(await screen.findByText('Observación operativa subsanada')).toBeInTheDocument();
    expect(screen.getByText('Observación de Formato 05 (RIO) subsanada · Se reparó la fisura en taller autorizado')).toBeInTheDocument();
    expect(screen.getByText('Subsanado por:')).toBeInTheDocument();
    expect(screen.getByText('Acción de subsanación:')).toBeInTheDocument();
    expect(screen.getByText('Fecha de subsanación:')).toBeInTheDocument();
    expect(screen.queryByText('uid-gerente-interno')).not.toBeInTheDocument();
    expect(screen.queryByText('rec-rio-123')).not.toBeInTheDocument();
  });

  it('no tiene ninguna columna ni boton de accion de escritura', async () => {
    listAuditEventsMock.mockResolvedValue([
      {
        id: 'event-1',
        actorFirebaseUid: 'uid-1',
        actorEmail: 'admin@veloxrent.pe',
        entityType: 'reservation',
        entityId: 'res-1',
        action: 'RESERVATION_CONFIRMED',
        changes: null,
        createdAt: '2026-09-23T12:00:00.000Z',
      },
    ]);
    renderScreen();

    await screen.findByText('admin@veloxrent.pe');
    expect(screen.queryByText(/editar/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/eliminar/i)).not.toBeInTheDocument();
  });

  it('muestra el estado vacio cuando no hay eventos', async () => {
    listAuditEventsMock.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByText('No hay eventos que coincidan con este filtro.')).toBeInTheDocument();
  });

  it('muestra el error recuperable si la carga falla', async () => {
    listAuditEventsMock.mockRejectedValue(new Error('network'));
    renderScreen();

    expect(await screen.findByText(/No pudimos cargar el historial de auditoría/)).toBeInTheDocument();
  });

  it('aplica el filtro por tipo de cambio y rango de fechas', async () => {
    listAuditEventsMock.mockResolvedValue([]);
    renderScreen();

    await screen.findByText('No hay eventos que coincidan con este filtro.');

    fireEvent.change(screen.getByText('Todos').closest('select')!, { target: { value: 'reservation' } });
    fireEvent.click(screen.getByText('Filtrar'));

    await waitFor(() => {
      expect(listAuditEventsMock).toHaveBeenLastCalledWith('fake-id-token', 'c1', 'b1', {
        entityType: 'reservation',
        dateFrom: undefined,
        dateTo: undefined,
      });
    });
  });

  it('envia el rango de fechas como dias completos de Lima (00:00 a 23:59:59.999 hora de Lima)', async () => {
    listAuditEventsMock.mockResolvedValue([]);
    const { container } = renderScreen();

    await screen.findByText('No hay eventos que coincidan con este filtro.');

    const [from, to] = Array.from(container.querySelectorAll('input[type="date"]'));
    fireEvent.change(from, { target: { value: '2026-10-14' } });
    fireEvent.change(to, { target: { value: '2026-10-14' } });
    fireEvent.click(screen.getByText('Filtrar'));

    await waitFor(() => {
      expect(listAuditEventsMock).toHaveBeenLastCalledWith('fake-id-token', 'c1', 'b1', {
        entityType: undefined,
        dateFrom: '2026-10-14T05:00:00.000Z',
        dateTo: '2026-10-15T04:59:59.999Z',
      });
    });
  });
});

describe('formatEventSummary - acciones sin caso propio (O-59)', () => {
  it('usa la etiqueta en espanol del catalogo en vez del codigo en minusculas', () => {
    expect(formatEventSummary({ action: 'EXTENSION_REQUESTED' })).toBe('Ampliación solicitada');
  });

  it('con un codigo no catalogado muestra un texto neutro en espanol sin exponer el codigo', () => {
    expect(formatEventSummary({ action: 'SOMETHING_NEW' })).toBe('Evento registrado');
  });
});
