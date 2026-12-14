import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EntityTimeline } from './EntityTimeline';
import { TimelineApiError } from './audit-timeline-client';

const canViewMock = vi.fn(() => true);
const getTimelineMock = vi.fn();

vi.mock('./useCanViewActors', () => ({ useCanViewActors: () => canViewMock() }));
vi.mock('../../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('./audit-timeline-client', async () => {
  const actual = await vi.importActual<typeof import('./audit-timeline-client')>('./audit-timeline-client');
  return { ...actual, getEntityTimeline: (...a: unknown[]) => getTimelineMock(...a) };
});

const timeline = {
  entityType: 'rental',
  entityId: 'r1',
  total: 2,
  startedAt: '2026-11-30T19:00:00Z',
  completedAt: '2026-11-30T20:15:00Z',
  durationMinutes: 75,
  items: [
    { id: 'a1', action: 'Alquiler creado', rawAction: 'RENTAL_CREATED', actorUserId: 'u1', actorName: 'Ana Pérez', occurredAt: '2026-11-30T19:00:00Z' },
    { id: 'a2', action: 'Contrato formalizado', rawAction: 'CONTRACT_FORMALIZED', actorUserId: null, actorName: null, occurredAt: '2026-11-30T20:15:00Z' },
  ],
};

function renderTimeline() {
  return render(<EntityTimeline entityType="rental" entityId="r1" companyId="c1" branchId="b1" />);
}

describe('EntityTimeline', () => {
  beforeEach(() => {
    canViewMock.mockReturnValue(true);
    getTimelineMock.mockReset();
  });

  it('sin AUDIT.VIEW_ACTORS no se ofrece', () => {
    canViewMock.mockReturnValue(false);
    renderTimeline();
    expect(screen.queryByTestId('entity-timeline')).not.toBeInTheDocument();
  });

  it('al abrirla carga quién hizo cada acción, la hora de Lima y la duración total', async () => {
    getTimelineMock.mockResolvedValue(timeline);
    renderTimeline();
    expect(getTimelineMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ver línea de tiempo' }));
    expect(await screen.findByText('Alquiler creado')).toBeInTheDocument();
    expect(getTimelineMock).toHaveBeenCalledWith('tok', 'rental', 'r1', 'c1', 'b1');
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('30/11/2026 14:00')).toBeInTheDocument();
    expect(screen.getByText('Sin registro')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-duration')).toHaveTextContent('1 h 15 min');
  });

  it('un 403 explica la falta de permiso', async () => {
    getTimelineMock.mockRejectedValue(new TimelineApiError(403));
    renderTimeline();
    fireEvent.click(screen.getByRole('button', { name: 'Ver línea de tiempo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso');
  });

  it('un fallo de red permite reintentar', async () => {
    getTimelineMock.mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(timeline);
    renderTimeline();
    fireEvent.click(screen.getByRole('button', { name: 'Ver línea de tiempo' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Alquiler creado')).toBeInTheDocument();
  });

  it('muestra correo arriba y nombre abajo cuando actorEmail está presente', async () => {
    getTimelineMock.mockResolvedValue({
      ...timeline,
      items: [
        {
          id: 'a-email',
          action: 'Alquiler creado',
          rawAction: 'RENTAL_CREATED',
          actorUserId: 'u1',
          actorEmail: 'ana@veloxrent.pe',
          actorName: 'Ana Pérez',
          occurredAt: '2026-11-30T19:00:00Z',
        },
      ],
    });
    renderTimeline();
    fireEvent.click(screen.getByRole('button', { name: 'Ver línea de tiempo' }));
    expect(await screen.findByTestId('actor-label-primary')).toHaveTextContent('ana@veloxrent.pe');
    expect(screen.getByTestId('actor-label-secondary')).toHaveTextContent('Ana Pérez');
  });
});
