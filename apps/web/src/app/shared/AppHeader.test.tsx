import { describe, it, expect, vi, beforeEach } from 'vitest';

// AppHeader monta GlobalSearch (react-query); estas pruebas no usan QueryClientProvider.
vi.mock('./GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppHeader } from './AppHeader';
import { useWorkSession } from './useWorkSession';
import { roleRef } from '../../test/permissions';

vi.mock('firebase/auth', () => ({
  signOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: {
      email: 'operador@veloxrent.pe',
      displayName: 'Carlos Operador',
      metadata: { lastSignInTime: new Date(Date.now() - 3600_000).toUTCString() },
      getIdToken: vi.fn().mockResolvedValue('fake-id-token'),
    },
  }),
}));

vi.mock('../notifications/useNotifications', () => ({
  useNotifications: () => ({ unreadCount: 2, state: 'EMPTY', notifications: [], markAllRead: vi.fn() }),
}));

const assignmentsMock = vi.hoisted(() => vi.fn());
vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: assignmentsMock,
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => vi.fn(),
  };
});

describe('AppHeader', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assignmentsMock.mockResolvedValue([]);
    localStorage.clear();
    sessionStorage.clear();
    useWorkSession.setState({ role: roleRef('FRONT_OFFICE', 'Front Office'), sidebarOpen: false });
  });

  it('muestra la marca y el título de página', () => {
    render(
      <MemoryRouter>
        <AppHeader pageTitle="Tablero de Operaciones" role={roleRef('FRONT_OFFICE', 'Front Office')} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Tablero de Operaciones')).toBeInTheDocument();
    expect(screen.getByLabelText(/ir al inicio/i)).toBeInTheDocument();
  });

  it('renderiza el botón del menú de perfil (avatar)', () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Menú de perfil y sesión/i })).toBeInTheDocument();
  });

  it('renderiza el botón de notificaciones', () => {
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /Notificaciones/i })).toBeInTheDocument();
  });

  it('muestra el badge de empresa/sede cuando viene en location.state', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/dashboard', state: { companyName: 'VeloxRent', branchName: 'Lima Norte' } }]}>
        <AppHeader />
      </MemoryRouter>,
    );
    expect(screen.getByText(/VeloxRent — Lima Norte/)).toBeInTheDocument();
  });
});

describe('AppHeader - V-21 campana sin empresa y sede', () => {
  beforeEach(() => {
    assignmentsMock.mockResolvedValue([]);
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sin empresa/sede en el contexto la campana avisa que hay que elegir sede (en vez de no hacer nada)', async () => {
    const { fireEvent } = await import('@testing-library/react');
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Elige una empresa y sede/);
    expect(screen.getByRole('button', { name: 'Elegir sede' })).toBeInTheDocument();
  });
});

const assignment = (companyId: string, branchId: string) => ({
  companyId,
  companyName: `Empresa ${companyId}`,
  branchId,
  branchName: `Sede ${branchId}`,
  role: { key: 'GERENCIA', name: 'Gerencia' },
});

describe('AppHeader - O-64 contexto tras recargar', () => {
  beforeEach(() => {
    assignmentsMock.mockReset();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sin location.state resuelve la sede recordada y la campana abre el panel en vez de pedir sede', async () => {
    assignmentsMock.mockResolvedValue([assignment('c1', 'b1'), assignment('c2', 'b2')]);
    localStorage.setItem('kairos-erp:work-context', JSON.stringify({ companyId: 'c2', branchId: 'b2' }));
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText(/Empresa c2 — Sede b2/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(screen.queryByText(/Elige una empresa y sede/)).not.toBeInTheDocument();
  });

  it('sin location.state y con una sola asignación usa esa sede', async () => {
    assignmentsMock.mockResolvedValue([assignment('c1', 'b1')]);
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText(/Empresa c1 — Sede b1/)).toBeInTheDocument());
  });

  it('con varias asignaciones y ninguna recordada sigue pidiendo elegir sede', async () => {
    assignmentsMock.mockResolvedValue([assignment('c1', 'b1'), assignment('c2', 'b2')]);
    render(
      <MemoryRouter>
        <AppHeader />
      </MemoryRouter>,
    );
    await waitFor(() => expect(assignmentsMock).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Notificaciones' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Elige una empresa y sede/);
  });

  it('con location.state no consulta asignaciones', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/x', state: { companyId: 'c1', branchId: 'b1', companyName: 'A', branchName: 'B' } }]}>
        <AppHeader />
      </MemoryRouter>,
    );
    expect(assignmentsMock).not.toHaveBeenCalled();
  });
});
