import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// AppHeader monta GlobalSearch (react-query); estas pruebas no usan QueryClientProvider.
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AdminUsersScreen } from './AdminUsersScreen';
import { AdminCommandError } from './admin-users-client';
import { clearPermissions, roleRef, setPermissions } from '../../test/permissions';
import { useWorkSession } from '../shared/useWorkSession';

const listOrganizationUsersMock = vi.fn();
const assignUserToCompanyMock = vi.fn();
const deactivateAssignmentMock = vi.fn();
const changeUserRoleMock = vi.fn();
const resetUserMfaMock = vi.fn();
const getOrganizationCompaniesMock = vi.fn();
const listRolesMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { uid: 'uid-admin', email: 'admin@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('./admin-users-client', async () => {
  const actual = await vi.importActual<typeof import('./admin-users-client')>('./admin-users-client');
  return {
    ...actual,
    listOrganizationUsers: (...args: unknown[]) => listOrganizationUsersMock(...args),
    assignUserToCompany: (...args: unknown[]) => assignUserToCompanyMock(...args),
    deactivateAssignment: (...args: unknown[]) => deactivateAssignmentMock(...args),
    changeUserRole: (...args: unknown[]) => changeUserRoleMock(...args),
    resetUserMfa: (...args: unknown[]) => resetUserMfaMock(...args),
    getOrganizationCompanies: (...args: unknown[]) => getOrganizationCompaniesMock(...args),
  };
});

vi.mock('./roles-client', async () => {
  const actual = await vi.importActual<typeof import('./roles-client')>('./roles-client');
  return {
    ...actual,
    listRoles: (...args: unknown[]) => listRolesMock(...args),
  };
});

const ROLE_FRONT_OFFICE = { id: 'role-fo', name: 'Front Office', key: 'FRONT_OFFICE', isSystem: true, active: true, version: 1, assignmentCount: 3 };
const ROLE_CUSTOM = { id: 'role-custom', name: 'Supervisor de flota', key: null, isSystem: false, active: true, version: 1, assignmentCount: 0 };
const ROLE_INACTIVE = { id: 'role-old', name: 'Rol obsoleto', key: null, isSystem: false, active: false, version: 4, assignmentCount: 0 };

const GROUP_COMPANIES = [
  {
    companyId: 'c1',
    companyName: 'VeloxRent',
    branches: [{ branchId: 'b1', branchName: 'Sede Central' }],
  },
  {
    companyId: 'c2',
    companyName: 'VeloxRent Norte',
    branches: [{ branchId: 'b2', branchName: 'Sede Norte' }],
  },
];

async function chooseRole(name: string) {
  const select = (await screen.findByLabelText('Rol')) as HTMLSelectElement;
  const option = (await within(select).findByRole('option', { name })) as HTMLOptionElement;
  fireEvent.change(select, { target: { value: option.value } });
}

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

describe('AdminUsersScreen (ADM-01)', () => {
  beforeEach(() => {
    listOrganizationUsersMock.mockReset();
    assignUserToCompanyMock.mockReset();
    deactivateAssignmentMock.mockReset();
    getOrganizationCompaniesMock.mockReset();
    getOrganizationCompaniesMock.mockResolvedValue(GROUP_COMPANIES);
    listRolesMock.mockReset();
    listRolesMock.mockResolvedValue([ROLE_FRONT_OFFICE, ROLE_CUSTOM, ROLE_INACTIVE]);
  });

  it('muestra la bandeja de usuarios con estado y MFA', async () => {
    listOrganizationUsersMock.mockResolvedValue([
      {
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
      },
    ]);
    renderScreen();

    expect(await screen.findByText('usuario@veloxrent.pe')).toBeInTheDocument();
    expect(screen.getByText('Activo')).toBeInTheDocument();
    expect(screen.getByText('Front Office')).toBeInTheDocument();
    expect(screen.getByText('✓')).toBeInTheDocument();
  });

  it('la tabla muestra el nombre del rol que viene de la API, también de un rol creado a mano', async () => {
    listOrganizationUsersMock.mockResolvedValue([
      {
        id: 'assign-9',
        firebaseUid: 'uid-9',
        email: 'flota@veloxrent.pe',
        companyId: 'c1',
        companyName: 'VeloxRent',
        branchId: 'b1',
        branchName: 'Sede Central',
        role: { id: 'role-custom', name: 'Supervisor de flota', key: null },
        active: true,
        mfaEnrolled: false,
      },
    ]);
    renderScreen();

    expect(await screen.findByText('Supervisor de flota')).toBeInTheDocument();
  });

  it('muestra el estado vacio cuando no hay usuarios', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    renderScreen();

    expect(await screen.findByText('Todavía no hay usuarios asignados a esta organización.')).toBeInTheDocument();
  });

  it('muestra el error recuperable si la carga falla', async () => {
    listOrganizationUsersMock.mockRejectedValue(new Error('network'));
    renderScreen();

    expect(await screen.findByText(/No pudimos cargar la bandeja de usuarios/)).toBeInTheDocument();
  });

  it('agrega un usuario mediante el formulario "Agregar usuario"', async () => {
    listOrganizationUsersMock.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: 'assign-2',
        firebaseUid: 'uid-2',
        email: 'nuevo@veloxrent.pe',
        companyId: 'c1',
        companyName: 'VeloxRent',
        branchId: 'b1',
        branchName: 'Sede Central',
        role: { id: 'role-fo', name: 'Front Office', key: 'FRONT_OFFICE' },
        active: true,
        mfaEnrolled: false,
      },
    ]);
    assignUserToCompanyMock.mockResolvedValue({ id: 'assign-2' });
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');

    fireEvent.click(screen.getByText('Agregar usuario'));
    fireEvent.change(screen.getByPlaceholderText('usuario@veloxrent.pe'), {
      target: { value: 'nuevo@veloxrent.pe' },
    });
    fireEvent.change(screen.getByPlaceholderText('Mínimo 8 caracteres'), {
      target: { value: 'Temporal@123' },
    });
    await chooseRole('Front Office');
    fireEvent.click(screen.getByText('Agregar usuario'));

    await waitFor(() => {
      expect(assignUserToCompanyMock).toHaveBeenCalledWith('fake-id-token', {
        companyId: 'c1',
        branchId: 'b1',
        targetEmail: 'nuevo@veloxrent.pe',
        targetCompanyId: 'c1',
        targetBranchId: 'b1',
        targetRoleId: 'role-fo',
        initialPassword: 'Temporal@123',
      });
    });
    expect(await screen.findByText('nuevo@veloxrent.pe')).toBeInTheDocument();
  });

  it('permite elegir empresa/sede del grupo (no solo el contexto actual del admin)', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    assignUserToCompanyMock.mockResolvedValue({ id: 'assign-3' });
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));

    await screen.findByText('VeloxRent Norte');
    fireEvent.change(screen.getByPlaceholderText('usuario@veloxrent.pe'), {
      target: { value: 'norte@veloxrent.pe' },
    });
    fireEvent.change(screen.getByPlaceholderText('Mínimo 8 caracteres'), {
      target: { value: 'Temporal@123' },
    });
    // Desmarcar VeloxRent Sede Central y marcar VeloxRent Norte Sede Norte
    fireEvent.click(screen.getByLabelText('VeloxRent - Sede Central'));
    fireEvent.click(screen.getByLabelText('VeloxRent Norte - Sede Norte'));

    await chooseRole('Front Office');
    fireEvent.click(screen.getAllByText('Agregar usuario').at(-1)!);

    await waitFor(() => {
      expect(assignUserToCompanyMock).toHaveBeenCalledWith('fake-id-token', {
        companyId: 'c1',
        branchId: 'b1',
        targetEmail: 'norte@veloxrent.pe',
        targetCompanyId: 'c2',
        targetBranchId: 'b2',
        targetRoleId: 'role-fo',
        initialPassword: 'Temporal@123',
      });
    });
  });

  it('permite asignar a múltiples empresas y sedes simultáneamente', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    assignUserToCompanyMock.mockResolvedValue({ id: 'assign-5' });
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));

    await screen.findByText('VeloxRent Norte');
    fireEvent.change(screen.getByPlaceholderText('usuario@veloxrent.pe'), {
      target: { value: 'multi@veloxrent.pe' },
    });
    fireEvent.change(screen.getByPlaceholderText('Mínimo 8 caracteres'), {
      target: { value: 'Temporal@123' },
    });

    // VeloxRent Sede Central ya viene seleccionada, además marcamos VeloxRent Norte
    fireEvent.click(screen.getByLabelText('VeloxRent Norte - Sede Norte'));

    await chooseRole('Front Office');
    fireEvent.click(screen.getAllByText('Agregar usuario').at(-1)!);

    await waitFor(() => {
      expect(assignUserToCompanyMock).toHaveBeenCalledTimes(2);
      expect(assignUserToCompanyMock).toHaveBeenNthCalledWith(1, 'fake-id-token', {
        companyId: 'c1',
        branchId: 'b1',
        targetEmail: 'multi@veloxrent.pe',
        targetCompanyId: 'c1',
        targetBranchId: 'b1',
        targetRoleId: 'role-fo',
        initialPassword: 'Temporal@123',
      });
      expect(assignUserToCompanyMock).toHaveBeenNthCalledWith(2, 'fake-id-token', {
        companyId: 'c1',
        branchId: 'b1',
        targetEmail: 'multi@veloxrent.pe',
        targetCompanyId: 'c2',
        targetBranchId: 'b2',
        targetRoleId: 'role-fo',
        initialPassword: undefined,
      });
    });
  });

  it('agrega un usuario con correo existente sin exigir contraseña inicial', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    assignUserToCompanyMock.mockResolvedValue({ id: 'assign-4' });
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));
    fireEvent.change(screen.getByPlaceholderText('usuario@veloxrent.pe'), {
      target: { value: 'existente@veloxrent.pe' },
    });
    // La contraseña se deja en blanco: el backend reutiliza el uid existente.
    await chooseRole('Front Office');
    fireEvent.click(screen.getAllByText('Agregar usuario').at(-1)!);

    await waitFor(() => {
      expect(assignUserToCompanyMock).toHaveBeenCalledWith('fake-id-token', {
        companyId: 'c1',
        branchId: 'b1',
        targetEmail: 'existente@veloxrent.pe',
        targetCompanyId: 'c1',
        targetBranchId: 'b1',
        targetRoleId: 'role-fo',
        initialPassword: undefined,
      });
    });
  });

  it('da de baja a un usuario tras confirmar', async () => {
    listOrganizationUsersMock
      .mockResolvedValueOnce([
        {
          id: 'assign-1',
          firebaseUid: 'uid-1',
          email: 'usuario@veloxrent.pe',
          companyId: 'c1',
          companyName: 'VeloxRent',
          branchId: 'b1',
          branchName: 'Sede Central',
          role: { id: 'role-fo', name: 'Front Office', key: 'FRONT_OFFICE' },
          active: true,
          mfaEnrolled: false,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'assign-1',
          firebaseUid: 'uid-1',
          email: 'usuario@veloxrent.pe',
          companyId: 'c1',
          companyName: 'VeloxRent',
          branchId: 'b1',
          branchName: 'Sede Central',
          role: { id: 'role-fo', name: 'Front Office', key: 'FRONT_OFFICE' },
          active: false,
          mfaEnrolled: false,
        },
      ]);
    deactivateAssignmentMock.mockResolvedValue(undefined);
    renderScreen();

    await screen.findByText('usuario@veloxrent.pe');
    fireEvent.click(screen.getByText('Dar de baja'));
    fireEvent.click(screen.getByText('Confirmar baja'));

    await waitFor(() => {
      expect(deactivateAssignmentMock).toHaveBeenCalledWith('fake-id-token', 'assign-1', 'c1', 'b1');
    });
    expect(await screen.findByText('Inactivo')).toBeInTheDocument();
  });

  it('el selector de rol se alimenta de GET /admin/roles y solo ofrece roles activos', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));

    const select = (await screen.findByLabelText('Rol')) as HTMLSelectElement;
    await within(select).findByRole('option', { name: 'Supervisor de flota' });
    const names = Array.from(select.options).map((o) => o.text);
    expect(names).toEqual(['Selecciona un rol', 'Front Office', 'Supervisor de flota']);
    expect(names).not.toContain('Rol obsoleto');
    expect(listRolesMock).toHaveBeenCalledWith('fake-id-token', 'c1', 'b1');
  });

  it('asigna un rol personalizado por targetRoleId y no deja agregar sin elegir rol', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    assignUserToCompanyMock.mockResolvedValue({ id: 'assign-7' });
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));
    fireEvent.change(screen.getByPlaceholderText('usuario@veloxrent.pe'), { target: { value: 'flota@veloxrent.pe' } });

    const submit = screen.getByRole('button', { name: 'Agregar usuario' });
    expect(submit).toBeDisabled();

    await chooseRole('Supervisor de flota');
    expect(submit).not.toBeDisabled();
    fireEvent.click(submit);

    await waitFor(() => {
      expect(assignUserToCompanyMock).toHaveBeenCalledWith('fake-id-token', {
        companyId: 'c1',
        branchId: 'b1',
        targetEmail: 'flota@veloxrent.pe',
        targetCompanyId: 'c1',
        targetBranchId: 'b1',
        targetRoleId: 'role-custom',
        initialPassword: undefined,
      });
    });
  });

  it('avisa si no se pudieron cargar los roles', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    listRolesMock.mockRejectedValue(new Error('network'));
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));

    expect(await screen.findByText(/No pudimos cargar los roles disponibles/)).toBeInTheDocument();
  });

  it('muestra en lenguaje claro el rechazo del back por rol no disponible', async () => {
    listOrganizationUsersMock.mockResolvedValue([]);
    assignUserToCompanyMock.mockRejectedValue(
      new AdminCommandError(400, { code: 'ROLE_INACTIVE' }),
    );
    renderScreen();

    await screen.findByText('Todavía no hay usuarios asignados a esta organización.');
    fireEvent.click(screen.getByText('Agregar usuario'));
    fireEvent.change(screen.getByPlaceholderText('usuario@veloxrent.pe'), { target: { value: 'x@veloxrent.pe' } });
    await chooseRole('Front Office');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar usuario' }));

    expect(await screen.findByText(/El rol elegido ya no está disponible/)).toBeInTheDocument();
  });
});

describe('AdminUsersScreen - cambiar rol de usuario', () => {
  const ROLE_PLATFORM = { id: 'role-pa', name: 'Administrador de Plataforma', key: 'PLATFORM_ADMIN', isSystem: true, active: true, version: 1, assignmentCount: 1 };
  const ROLE_ADMINISTRACION = { id: 'role-adm', name: 'Administración', key: 'ADMINISTRACION', isSystem: true, active: true, version: 1, assignmentCount: 1 };

  const row = (over: Record<string, unknown> = {}) => ({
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
    ...over,
  });

  beforeEach(() => {
    listOrganizationUsersMock.mockReset();
    changeUserRoleMock.mockReset();
    getOrganizationCompaniesMock.mockReset();
    getOrganizationCompaniesMock.mockResolvedValue(GROUP_COMPANIES);
    listRolesMock.mockReset();
    listRolesMock.mockResolvedValue([ROLE_FRONT_OFFICE, ROLE_CUSTOM, ROLE_ADMINISTRACION, ROLE_PLATFORM]);
    setPermissions(['ADMIN.MANAGE_USERS', 'ADMIN.CHANGE_USER_ROLE']);
    useWorkSession.setState({ role: roleRef('GERENCIA', 'Gerencia') });
  });

  afterEach(() => {
    clearPermissions();
  });

  it('sin el permiso ADMIN.CHANGE_USER_ROLE no aparece el boton "Cambiar rol"', async () => {
    setPermissions(['ADMIN.MANAGE_USERS']);
    listOrganizationUsersMock.mockResolvedValue([row()]);
    renderScreen();

    expect(await screen.findByText('usuario@veloxrent.pe')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cambiar rol' })).not.toBeInTheDocument();
  });

  it('Gerencia ve el boton solo en usuarios de su sede, y no en su propia fila ni en Administradores de Plataforma', async () => {
    listOrganizationUsersMock.mockResolvedValue([
      row({ id: 'a-propia', firebaseUid: 'uid-admin', email: 'yo@veloxrent.pe' }),
      row({ id: 'a-otra-sede', firebaseUid: 'uid-2', email: 'norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte' }),
      row({ id: 'a-pa', firebaseUid: 'uid-3', email: 'pa@veloxrent.pe', role: { id: 'role-pa', name: 'Administrador de Plataforma', key: 'PLATFORM_ADMIN' } }),
      row({ id: 'a-ok', firebaseUid: 'uid-4', email: 'ok@veloxrent.pe' }),
    ]);
    renderScreen();

    await screen.findByText('ok@veloxrent.pe');
    expect(screen.getAllByRole('button', { name: 'Cambiar rol' })).toHaveLength(1);
    const okRow = screen.getByText('ok@veloxrent.pe').closest('tr') as HTMLElement;
    expect(within(okRow).getByRole('button', { name: 'Cambiar rol' })).toBeInTheDocument();
  });

  it('Gerencia con varias sedes activas ve el boton en usuarios de CUALQUIERA de sus sedes, y no en sedes donde no tiene asignacion', async () => {
    listOrganizationUsersMock.mockResolvedValue([
      row({ id: 'a-propia-1', firebaseUid: 'uid-admin', email: 'yo-central@veloxrent.pe' }),
      row({ id: 'a-propia-2', firebaseUid: 'uid-admin', email: 'yo-norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte' }),
      row({ id: 'a-norte', firebaseUid: 'uid-2', email: 'norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte' }),
      row({ id: 'a-sur', firebaseUid: 'uid-3', email: 'sur@veloxrent.pe', companyId: 'c3', companyName: 'VeloxRent Sur', branchId: 'b3', branchName: 'Sede Sur' }),
      row({ id: 'a-central', firebaseUid: 'uid-4', email: 'central@veloxrent.pe' }),
    ]);
    renderScreen();

    await screen.findByText('central@veloxrent.pe');
    const norte = screen.getByText('norte@veloxrent.pe').closest('tr') as HTMLElement;
    const central = screen.getByText('central@veloxrent.pe').closest('tr') as HTMLElement;
    const sur = screen.getByText('sur@veloxrent.pe').closest('tr') as HTMLElement;
    expect(within(norte).getByRole('button', { name: 'Cambiar rol' })).toBeInTheDocument();
    expect(within(central).getByRole('button', { name: 'Cambiar rol' })).toBeInTheDocument();
    expect(within(sur).queryByRole('button', { name: 'Cambiar rol' })).not.toBeInTheDocument();
  });

  it('una asignacion propia dada de baja NO amplia el alcance de Gerencia', async () => {
    listOrganizationUsersMock.mockResolvedValue([
      row({ id: 'a-propia-baja', firebaseUid: 'uid-admin', email: 'yo-norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte', active: false }),
      row({ id: 'a-norte', firebaseUid: 'uid-2', email: 'norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte' }),
      row({ id: 'a-central', firebaseUid: 'uid-4', email: 'central@veloxrent.pe' }),
    ]);
    renderScreen();

    await screen.findByText('central@veloxrent.pe');
    const norte = screen.getByText('norte@veloxrent.pe').closest('tr') as HTMLElement;
    expect(within(norte).queryByRole('button', { name: 'Cambiar rol' })).not.toBeInTheDocument();
  });

  it('el Administrador de Plataforma ve el boton tambien en otras sedes', async () => {
    useWorkSession.setState({ role: roleRef('PLATFORM_ADMIN', 'Administrador de Plataforma') });
    listOrganizationUsersMock.mockResolvedValue([
      row({ id: 'a-otra-sede', firebaseUid: 'uid-2', email: 'norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte' }),
    ]);
    renderScreen();

    await screen.findByText('norte@veloxrent.pe');
    expect(screen.getByRole('button', { name: 'Cambiar rol' })).toBeInTheDocument();
  });

  it('cambia el rol: muestra el aviso de cierre de sesion, llama al servidor y recarga la lista', async () => {
    listOrganizationUsersMock.mockResolvedValue([row()]);
    changeUserRoleMock.mockResolvedValue(undefined);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/se cerrará la sesión de este usuario/i)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Confirmar cambio de rol' })).toBeDisabled();

    const select = within(dialog).getByLabelText('Nuevo rol') as HTMLSelectElement;
    const option = (await within(select).findByRole('option', { name: 'Administración' })) as HTMLOptionElement;
    fireEvent.change(select, { target: { value: option.value } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar cambio de rol' }));

    await waitFor(() =>
      expect(changeUserRoleMock).toHaveBeenCalledWith('fake-id-token', 'assign-1', 'c1', 'b1', 'role-adm'),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(listOrganizationUsersMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('el selector no ofrece el rol actual y Gerencia no ve el rol de Administrador de Plataforma', async () => {
    listOrganizationUsersMock.mockResolvedValue([row()]);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    const select = (await screen.findByLabelText('Nuevo rol')) as HTMLSelectElement;
    await within(select).findByRole('option', { name: 'Administración' });
    const names = within(select).getAllByRole('option').map((o) => o.textContent);
    expect(names).not.toContain('Front Office');
    expect(names).not.toContain('Administrador de Plataforma');
  });

  it('el Administrador de Plataforma si puede elegir el rol de Administrador de Plataforma', async () => {
    useWorkSession.setState({ role: roleRef('PLATFORM_ADMIN', 'Administrador de Plataforma') });
    listOrganizationUsersMock.mockResolvedValue([row()]);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    const select = (await screen.findByLabelText('Nuevo rol')) as HTMLSelectElement;
    expect(await within(select).findByRole('option', { name: 'Administrador de Plataforma' })).toBeInTheDocument();
  });

  it('si el servidor rechaza el cambio muestra el motivo en lenguaje de negocio y mantiene el modal abierto', async () => {
    listOrganizationUsersMock.mockResolvedValue([row()]);
    changeUserRoleMock.mockRejectedValue(new AdminCommandError(409, { code: 'LAST_ADMINISTRATOR_ROLE' }));
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    const dialog = await screen.findByRole('dialog');
    const select = within(dialog).getByLabelText('Nuevo rol') as HTMLSelectElement;
    const option = (await within(select).findByRole('option', { name: 'Administración' })) as HTMLOptionElement;
    fireEvent.change(select, { target: { value: option.value } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar cambio de rol' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'la organización se quedaría sin nadie que pueda gestionar usuarios y permisos',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Cancelar cierra el modal sin llamar al servidor', async () => {
    listOrganizationUsersMock.mockResolvedValue([row()]);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar rol' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(changeUserRoleMock).not.toHaveBeenCalled();
  });
});

describe('AdminUsersScreen - reiniciar autenticador (REQ-VR-03)', () => {
  const row = (over: Record<string, unknown> = {}) => ({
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
    ...over,
  });

  beforeEach(() => {
    listOrganizationUsersMock.mockReset();
    resetUserMfaMock.mockReset();
    getOrganizationCompaniesMock.mockReset().mockResolvedValue(GROUP_COMPANIES);
    listRolesMock.mockReset().mockResolvedValue([ROLE_FRONT_OFFICE]);
    setPermissions(['ADMIN.MANAGE_USERS', 'ADMIN.RESET_USER_MFA']);
    useWorkSession.setState({ role: roleRef('ADMINISTRACION', 'Administración') });
  });

  afterEach(() => {
    clearPermissions();
  });

  it('SC-ADM-PROP-03: sin el permiso ADMIN.RESET_USER_MFA no aparece el botón "Reiniciar autenticador"', async () => {
    setPermissions(['ADMIN.MANAGE_USERS']);
    listOrganizationUsersMock.mockResolvedValue([row()]);
    renderScreen();

    expect(await screen.findByText('usuario@veloxrent.pe')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reiniciar autenticador' })).not.toBeInTheDocument();
  });

  it('SC-ADM-PROP-04 / BR-ADM-PROP-05: Administración y Gerencia ven el botón en usuarios de sus sedes activas, pero nunca en su propia fila ni fuera de alcance', async () => {
    listOrganizationUsersMock.mockResolvedValue([
      row({ id: 'a-propia', firebaseUid: 'uid-admin', email: 'yo@veloxrent.pe' }),
      row({ id: 'a-otra-sede', firebaseUid: 'uid-2', email: 'norte@veloxrent.pe', companyId: 'c2', companyName: 'VeloxRent Norte', branchId: 'b2', branchName: 'Sede Norte' }),
      row({ id: 'a-inactiva', firebaseUid: 'uid-3', email: 'baja@veloxrent.pe', active: false }),
      row({ id: 'a-ok', firebaseUid: 'uid-4', email: 'ok@veloxrent.pe' }),
    ]);
    renderScreen();

    await screen.findByText('ok@veloxrent.pe');
    expect(screen.getAllByRole('button', { name: 'Reiniciar autenticador' })).toHaveLength(1);
    const okRow = screen.getByText('ok@veloxrent.pe').closest('tr') as HTMLElement;
    expect(within(okRow).getByRole('button', { name: 'Reiniciar autenticador' })).toBeInTheDocument();
  });

  it('SC-ADM-PROP-01: abre el diálogo de confirmación que explica el efecto, llama a resetUserMfa y recarga la bandeja', async () => {
    listOrganizationUsersMock
      .mockResolvedValueOnce([row({ mfaEnrolled: true })])
      .mockResolvedValueOnce([row({ mfaEnrolled: false })]);
    resetUserMfaMock.mockResolvedValue(undefined);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Reiniciar autenticador' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Reiniciar autenticador de usuario@veloxrent\.pe/i)).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /se eliminará el segundo factor actual, se cerrará la sesión abierta de este usuario y en su próximo ingreso con contraseña deberá configurar un nuevo autenticador/i,
      ),
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar reinicio' }));

    await waitFor(() =>
      expect(resetUserMfaMock).toHaveBeenCalledWith('fake-id-token', 'assign-1', 'c1', 'b1'),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(listOrganizationUsersMock).toHaveBeenCalledTimes(2);
  });

  it('si falla el registro tras limpiar Firebase (MFA_RESET_PERSISTENCE_FAILED), muestra el mensaje en español indicando reintentar y permite completar el reinicio al reintentar', async () => {
    listOrganizationUsersMock.mockResolvedValue([row()]);
    resetUserMfaMock
      .mockRejectedValueOnce(new AdminCommandError(503, { code: 'MFA_RESET_PERSISTENCE_FAILED' }))
      .mockResolvedValueOnce(undefined);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Reiniciar autenticador' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar reinicio' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /Vuelve a intentarlo para finalizar el reinicio/i,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Reintento idempotente
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar reinicio' }));
    await waitFor(() => expect(resetUserMfaMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('Cancelar cierra el diálogo de reinicio sin llamar al servidor', async () => {
    listOrganizationUsersMock.mockResolvedValue([row()]);
    renderScreen();

    fireEvent.click(await screen.findByRole('button', { name: 'Reiniciar autenticador' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(resetUserMfaMock).not.toHaveBeenCalled();
  });
});
