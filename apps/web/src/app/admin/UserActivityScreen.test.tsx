import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { UserActivityScreen } from './UserActivityScreen';

const listMock = vi.fn();

vi.mock('./user-activity-client', async () => {
  const actual = await vi.importActual<typeof import('./user-activity-client')>('./user-activity-client');
  return { ...actual, listUserActivity: (...a: unknown[]) => listMock(...a) };
});
const stableResult = { context: { companyId: 'c1', branchId: 'b1' }, loading: false };
vi.mock('./useWorkContextForAdmin', () => ({
  useWorkContextForAdmin: () => stableResult,
}));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('../shared/AppHeader', () => ({ AppHeader: ({ pageTitle }: { pageTitle: string }) => <h1>{pageTitle}</h1> }));

const item = {
  userId: 'u1',
  userName: 'Ana Pérez',
  lastLoginAt: '2026-11-30T19:00:00Z',
  lastActivityAt: null,
  sessionsCount: 3,
  sessions: [],
  lastRecords: { inquiry: { id: 'i1', occurredAt: '2026-11-30T20:00:00Z' }, reservation: null, rental: null, return: null },
  processAverages: { inquiryDurationMinutes: 12.4, rentalDurationMinutes: null, returnDurationMinutes: 40 },
};

const renderScreen = () =>
  render(
    <MemoryRouter>
      <UserActivityScreen />
    </MemoryRouter>,
  );

describe('UserActivityScreen', () => {
  beforeEach(() => listMock.mockReset());
  afterEach(() => cleanup());

  it('muestra último ingreso, sesiones y promedios por usuario', async () => {
    listMock.mockResolvedValue([item]);
    renderScreen();
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument();
    expect(screen.getByText('30/11/2026 14:00')).toBeInTheDocument();
    expect(screen.getByText('Sin registro')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText(/12 min \/ — \/ 40 min/)).toBeInTheDocument();
  });

  it('sin datos indica que no hay actividad', async () => {
    listMock.mockResolvedValue([]);
    renderScreen();
    expect(await screen.findByText(/No hay actividad de personal/)).toBeInTheDocument();
  });
});
