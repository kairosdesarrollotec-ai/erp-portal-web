import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// AppHeader monta GlobalSearch (react-query); estas pruebas no usan QueryClientProvider.
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AdminUsersScreen } from './AdminUsersScreen';
import { AdminCommandError } from './admin-users-client';
import { clearPermissions, roleRef, setPermissions } from '../../test/permissions';
import { useWorkSession } from '../shared/useWorkSession';

/**
 * SEC-F4: cambiar el rol de un usuario exige MFA reciente (igual que guardar la matriz de permisos).
 * Integracion pantalla + useMfaStepUp con Firebase simulado.
 */
const listOrganizationUsersMock = vi.fn();
const changeUserRoleMock = vi.fn();
const resetUserMfaMock = vi.fn();
const listRolesMock = vi.fn();
const reauthMock = vi.fn();
const resolveSignInMock = vi.fn();
const getIdTokenMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { uid: 'uid-admin', email: 'admin@veloxrent.pe', getIdToken: (...args: unknown[]) => getIdTokenMock(...args) },
  }),
}));
vi.mock('firebase/auth', () => ({
  EmailAuthProvider: { credential: (email: string, password: string) => ({ email, password }) },
  reauthenticateWithCredential: (...args: unknown[]) => reauthMock(...args),
  getMultiFactorResolver: () => ({
    hints: [{ uid: 'totp-uid', factorId: 'totp' }],
    resolveSignIn: (...args: unknown[]) => resolveSignInMock(...args),
  }),
  TotpMultiFactorGenerator: { FACTOR_ID: 'totp', assertionForSignIn: () => 'assertion' },
}));
vi.mock('./admin-users-client', async () => {
  const actual = await vi.importActual<typeof import('./admin-users-client')>('./admin-users-client');
  return {
    ...actual,
    listOrganizationUsers: (...args: unknown[]) => listOrganizationUsersMock(...args),
    changeUserRole: (...args: unknown[]) => changeUserRoleMock(...args),
    resetUserMfa: (...args: unknown[]) => resetUserMfaMock(...args),
    getOrganizationCompanies: vi.fn().mockResolvedValue([]),
  };
});
vi.mock('./roles-client', async () => {
  const actual = await vi.importActual<typeof import('./roles-client')>('./roles-client');
  return { ...actual, listRoles: (...args: unknown[]) => listRolesMock(...args) };
});

const ROLE_FRONT_OFFICE = { id: 'role-fo', name: 'Front Office', key: 'FRONT_OFFICE', isSystem: true, active: true, version: 1, assignmentCount: 3 };
const ROLE_ADMINISTRACION = { id: 'role-adm', name: 'Administración', key: 'ADMINISTRACION', isSystem: true, active: true, version: 1, assignmentCount: 1 };
const userRow = {
  id: 'assign-1',
  firebaseUid: 'uid-1',
  email: 'usuario@veloxrent.pe',
  companyId: 'c1',
  companyName: 'VeloxRent',
  branchId: 'b1',
  branchName: 'Sede Central',
  role: { id: 'role-fo', name: 'Front Office', key: 'FRONT_OFFICE' },
  active: true,
  mfaEnrolled: true,
};
const mfaRequired = () => new AdminCommandError(403, { code: 'MFA_RECENT_REQUIRED', detail: 'x' });

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/admin/usuarios', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } },
      ]}
    >
      <Routes>
        <Route path="/admin/usuarios" element={<AdminUsersScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function pickRoleAndConfirm() {
  fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
  const dialog = await screen.findByRole('dialog');
  const select = within(dialog).getByLabelText('Nuevo rol') as HTMLSelectElement;
  const option = (await within(select).findByRole('option', { name: 'Administración' })) as HTMLOptionElement;
  fireEvent.change(select, { target: { value: option.value } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar cambio de rol' }));
}

function fillChallenge(code: string, password: string) {
  fireEvent.change(screen.getByTestId('mfa-password'), { target: { value: password } });
  [...code].forEach((digit, i) => fireEvent.change(screen.getByTestId(`mfa-digit-${i}`), { target: { value: digit } }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
}

describe('ADM-01 - MFA reciente al cambiar el rol de un usuario (SEC-F4)', () => {
  beforeEach(() => {
    listOrganizationUsersMock.mockReset().mockResolvedValue([userRow]);
    changeUserRoleMock.mockReset();
    listRolesMock.mockReset().mockResolvedValue([ROLE_FRONT_OFFICE, ROLE_ADMINISTRACION]);
    reauthMock.mockReset().mockRejectedValue({ code: 'auth/multi-factor-auth-required' });
    resolveSignInMock.mockReset().mockResolvedValue({});
    getIdTokenMock.mockReset().mockImplementation(async (force?: boolean) => (force ? 'fresh-token' : 'old-token'));
    setPermissions(['ADMIN.MANAGE_USERS', 'ADMIN.CHANGE_USER_ROLE']);
    useWorkSession.setState({ role: roleRef('GERENCIA', 'Gerencia') });
  });

  afterEach(() => {
    clearPermissions();
  });

  it('si el servidor pide MFA reciente abre el reto, reautentica y reintenta con el token nuevo', async () => {
    changeUserRoleMock.mockRejectedValueOnce(mfaRequired()).mockResolvedValueOnce(undefined);
    renderScreen();
    await pickRoleAndConfirm();

    expect(await screen.findByRole('heading', { name: 'Confirma tu identidad' })).toBeInTheDocument();
    fillChallenge('123456', 'secreto');

    await waitFor(() => expect(changeUserRoleMock).toHaveBeenCalledTimes(2));
    expect(changeUserRoleMock.mock.calls[0][0]).toBe('old-token');
    expect(changeUserRoleMock.mock.calls[1][0]).toBe('fresh-token');
    expect(changeUserRoleMock.mock.calls[1].slice(1)).toEqual(['assign-1', 'c1', 'b1', 'role-adm']);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Confirma tu identidad' })).toBeNull());
  });

  it('si se cancela el reto NO se cambia el rol y se explica', async () => {
    changeUserRoleMock.mockRejectedValueOnce(mfaRequired());
    renderScreen();
    await pickRoleAndConfirm();

    await screen.findByRole('heading', { name: 'Confirma tu identidad' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' })[0]);

    expect(await screen.findByText(/Verificación cancelada/)).toBeInTheDocument();
    expect(changeUserRoleMock).toHaveBeenCalledTimes(1);
  });

  it('con contrasena incorrecta el reto sigue abierto y no se reintenta el cambio', async () => {
    changeUserRoleMock.mockRejectedValueOnce(mfaRequired());
    reauthMock.mockRejectedValue({ code: 'auth/invalid-credential' });
    renderScreen();
    await pickRoleAndConfirm();
    await screen.findByRole('heading', { name: 'Confirma tu identidad' });
    fillChallenge('123456', 'mala');

    expect(await screen.findByText('Contraseña incorrecta. Verifica e intenta de nuevo.')).toBeInTheDocument();
    expect(changeUserRoleMock).toHaveBeenCalledTimes(1);
  });

  it('un cambio que ya cumple MFA reciente no abre ningun reto', async () => {
    changeUserRoleMock.mockResolvedValueOnce(undefined);
    renderScreen();
    await pickRoleAndConfirm();

    await waitFor(() => expect(changeUserRoleMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('heading', { name: 'Confirma tu identidad' })).toBeNull();
  });
});

describe('ADM-01 - MFA reciente al reiniciar autenticador (REQ-VR-03, SC-ADM-PROP-02)', () => {
  beforeEach(() => {
    listOrganizationUsersMock.mockReset().mockResolvedValue([userRow]);
    resetUserMfaMock.mockReset();
    listRolesMock.mockReset().mockResolvedValue([ROLE_FRONT_OFFICE, ROLE_ADMINISTRACION]);
    reauthMock.mockReset().mockRejectedValue({ code: 'auth/multi-factor-auth-required' });
    resolveSignInMock.mockReset().mockResolvedValue({});
    getIdTokenMock.mockReset().mockImplementation(async (force?: boolean) => (force ? 'fresh-token' : 'old-token'));
    setPermissions(['ADMIN.MANAGE_USERS', 'ADMIN.RESET_USER_MFA']);
    useWorkSession.setState({ role: roleRef('ADMINISTRACION', 'Administración') });
  });

  afterEach(() => {
    clearPermissions();
  });

  it('SC-ADM-PROP-02: si el MFA tiene más de 5 minutos abre el reto, reautentica y reintenta resetUserMfa con el token nuevo', async () => {
    resetUserMfaMock.mockRejectedValueOnce(mfaRequired()).mockResolvedValueOnce(undefined);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Reiniciar autenticador' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar reinicio' }));

    expect(await screen.findByRole('heading', { name: 'Confirma tu identidad' })).toBeInTheDocument();
    fillChallenge('123456', 'secreto');

    await waitFor(() => expect(resetUserMfaMock).toHaveBeenCalledTimes(2));
    expect(resetUserMfaMock.mock.calls[0]).toEqual(['old-token', 'assign-1', 'c1', 'b1']);
    expect(resetUserMfaMock.mock.calls[1]).toEqual(['fresh-token', 'assign-1', 'c1', 'b1']);
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Confirma tu identidad' })).toBeNull());
  });

  it('SC-ADM-PROP-02: si se cancela el reto de MFA reciente NO se ejecuta el reinicio', async () => {
    resetUserMfaMock.mockRejectedValueOnce(mfaRequired());
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Reiniciar autenticador' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar reinicio' }));

    await screen.findByRole('heading', { name: 'Confirma tu identidad' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Cerrar' })[0]);

    expect(await screen.findByText(/Verificación cancelada/)).toBeInTheDocument();
    expect(resetUserMfaMock).toHaveBeenCalledTimes(1);
  });
});
