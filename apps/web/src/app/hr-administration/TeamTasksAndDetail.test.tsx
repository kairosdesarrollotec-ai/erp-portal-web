import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppSidebar } from '../shared/AppSidebar';
import { useWorkSession } from '../shared/useWorkSession';
import { MyTasksScreen } from './EmployeeTasksSection';
import { TeamTasksScreen } from './TeamTasksScreen';
import { TaskDetailScreen } from './TaskDetailScreen';
import { HrApiError, HrCommandError } from './hr-client';
import { baseContext, makeEmployee, makeTask, makeTaskStep } from './hr-test-utils';
import { setPermissions } from '../../test/permissions';

const listTeamTasksMock = vi.fn();
const listEmployeesMock = vi.fn();
const listEmployeeTasksMock = vi.fn();
const getMyEmployeeMock = vi.fn();
const getEmployeeTaskMock = vi.fn();
const createEmployeeTaskMock = vi.fn();
const completeTaskStepMock = vi.fn();
const updateEmployeeTaskMock = vi.fn();
const deleteEmployeeTaskMock = vi.fn();

vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'gerencia@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') },
  }),
}));
vi.mock('../notifications/useNotifications', () => ({
  useNotifications: () => ({ unreadCount: 0, notifications: [], markRead: vi.fn(), reload: vi.fn() }),
}));
vi.mock('./hr-client', async () => {
  const actual = await vi.importActual<typeof import('./hr-client')>('./hr-client');
  return {
    ...actual,
    listTeamTasks: (...a: unknown[]) => listTeamTasksMock(...a),
    listEmployees: (...a: unknown[]) => listEmployeesMock(...a),
    listEmployeeTasks: (...a: unknown[]) => listEmployeeTasksMock(...a),
    getMyEmployee: (...a: unknown[]) => getMyEmployeeMock(...a),
    getEmployeeTask: (...a: unknown[]) => getEmployeeTaskMock(...a),
    createEmployeeTask: (...a: unknown[]) => createEmployeeTaskMock(...a),
    completeTaskStep: (...a: unknown[]) => completeTaskStepMock(...a),
    updateEmployeeTask: (...a: unknown[]) => updateEmployeeTaskMock(...a),
    deleteEmployeeTask: (...a: unknown[]) => deleteEmployeeTaskMock(...a),
  };
});

function renderTeamScreen() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/personal/pendientes', state: baseContext }]}>
      <Routes>
        <Route path="/personal/pendientes" element={<TeamTasksScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderDetailScreen(taskId = 'task-1') {
  return render(
    <MemoryRouter initialEntries={[{ pathname: `/personal/pendientes/${taskId}`, state: baseContext }]}>
      <Routes>
        <Route path="/personal/pendientes/:id" element={<TaskDetailScreen />} />
        <Route path="/personal/pendientes" element={<div>Lista equipo</div>} />
        <Route path="/personal/mis-pendientes" element={<MyTasksScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('TeamTasksScreen, TaskDetailScreen y MyTasksScreen (H-1)', () => {
  beforeEach(() => {
    listTeamTasksMock.mockReset();
    listEmployeesMock.mockReset();
    listEmployeeTasksMock.mockReset();
    getMyEmployeeMock.mockReset();
    getEmployeeTaskMock.mockReset();
    createEmployeeTaskMock.mockReset();
    completeTaskStepMock.mockReset();
    updateEmployeeTaskMock.mockReset();
    deleteEmployeeTaskMock.mockReset();
    useWorkSession.setState({ sidebarOpen: true });
    listEmployeesMock.mockResolvedValue({
      items: [
        makeEmployee({ id: 'emp-1', fullName: 'Carlos Pérez' }),
        makeEmployee({ id: 'emp-2', fullName: 'Rosa Díaz' }),
      ],
      total: 2,
    });
  });

  it('SC-ADP-PROP-08: sin VIEW_TEAM_TASKS muestra pantalla de acceso restringido sin botones sueltos', async () => {
    setPermissions(['HR_ADMINISTRATION.VIEW_OWN_TASKS']);
    renderTeamScreen();
    expect(await screen.findByTestId('team-tasks-access-denied')).toHaveTextContent(
      'No tienes permiso para consultar los pendientes del equipo.',
    );
    expect(screen.queryByTestId('open-team-create-task-btn')).not.toBeInTheDocument();
    expect(listTeamTasksMock).not.toHaveBeenCalled();
  });

  it('SC-ADP-PROP-09: Gerencia ve pendientes del equipo, resalta vencidos, filtra por persona/estado/vencidos y borra con confirmación', async () => {
    setPermissions(['HR_ADMINISTRATION.VIEW_TEAM_TASKS', 'HR_ADMINISTRATION.MANAGE_TASKS']);
    const overdueTask = makeTask({
      id: 'task-overdue-1',
      employeeId: 'emp-1',
      title: 'Regularizar llaves de unidad',
      dueDateLima: '2026-11-01',
      isOverdue: true,
    });
    listTeamTasksMock.mockResolvedValue([overdueTask]);
    deleteEmployeeTaskMock.mockResolvedValue(undefined);

    renderTeamScreen();
    expect(await screen.findByText('Regularizar llaves de unidad')).toBeInTheDocument();
    expect(screen.getByTestId('task-overdue-badge-task-overdue-1')).toHaveTextContent('Vencido');
    expect(screen.getAllByText('Carlos Pérez').length).toBeGreaterThanOrEqual(2);

    fireEvent.change(screen.getByLabelText('Filtrar por persona'), { target: { value: 'emp-2' } });
    await waitFor(() =>
      expect(listTeamTasksMock).toHaveBeenCalledWith('tok', { companyId: 'c1', branchId: 'b1' }, { employeeId: 'emp-2' }),
    );

    fireEvent.change(screen.getByLabelText('Filtrar por estado'), { target: { value: 'PENDIENTE' } });
    await waitFor(() =>
      expect(listTeamTasksMock).toHaveBeenCalledWith(
        'tok',
        { companyId: 'c1', branchId: 'b1' },
        { employeeId: 'emp-2', status: 'PENDIENTE' },
      ),
    );

    fireEvent.click(screen.getByLabelText('Solo vencidos'));
    await waitFor(() =>
      expect(listTeamTasksMock).toHaveBeenCalledWith(
        'tok',
        { companyId: 'c1', branchId: 'b1' },
        { employeeId: 'emp-2', status: 'PENDIENTE', overdue: true },
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Borrar pendiente Regularizar llaves de unidad' }));
    expect(screen.getByRole('dialog', { name: 'Eliminar pendiente' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('confirm-delete-task-btn'));

    await waitFor(() =>
      expect(deleteEmployeeTaskMock).toHaveBeenCalledWith('tok', 'task-overdue-1', { companyId: 'c1', branchId: 'b1' }, 1),
    );
  });

  it('H-1: colaborador sin VIEW_EMPLOYEES ve «Mis pendientes» en el menú, abre /personal/mis-pendientes, crea pendiente sin fecha y marca pasos', async () => {
    setPermissions([
      'HR_ADMINISTRATION.VIEW_OWN_TASKS',
      'HR_ADMINISTRATION.CREATE_OWN_TASK',
      'HR_ADMINISTRATION.COMPLETE_OWN_TASK_STEP',
    ]);
    getMyEmployeeMock.mockResolvedValue({ id: 'emp-1', fullName: 'Carlos Pérez', areaId: 'OPS', areaName: 'Operaciones' });
    listEmployeeTasksMock.mockResolvedValue([]);
    const created = makeTask({
      id: 'task-own-1',
      employeeId: 'emp-1',
      title: 'Revisar presión de llantas',
      steps: [makeTaskStep({ id: 's-own-1', position: 1, text: 'Medir las 4 llantas', isDone: false })],
    });
    const completed = makeTask({
      ...created,
      status: 'HECHO',
      version: 2,
      steps: [makeTaskStep({ id: 's-own-1', position: 1, text: 'Medir las 4 llantas', isDone: true, doneBy: 'carlos@veloxrent.pe' })],
    });
    createEmployeeTaskMock.mockResolvedValue(created);
    completeTaskStepMock.mockResolvedValue(completed);

    render(
      <MemoryRouter initialEntries={[{ pathname: '/tablero', state: baseContext }]}>
        <AppSidebar />
        <Routes>
          <Route path="/tablero" element={<div>Tablero</div>} />
          <Route path="/personal/mis-pendientes" element={<MyTasksScreen />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: /Mis pendientes/i }));
    expect(await screen.findByRole('heading', { name: 'Mis pendientes', level: 1 })).toBeInTheDocument();
    expect(getMyEmployeeMock).toHaveBeenCalledWith('tok', { companyId: 'c1', branchId: 'b1' });

    fireEvent.click(await screen.findByTestId('open-create-task-btn'));
    expect(screen.queryByLabelText(/Fecha límite/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Título del pendiente'), { target: { value: 'Revisar presión de llantas' } });
    fireEvent.change(screen.getByLabelText('Paso 1'), { target: { value: 'Medir las 4 llantas' } });
    fireEvent.click(screen.getByTestId('save-task-btn'));

    expect(await screen.findByText('Revisar presión de llantas')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Medir las 4 llantas'));
    expect(await screen.findByTestId('task-status-badge-task-own-1')).toHaveTextContent('Hecho');
  });

  it('H-1: usuario no vinculado en /personal/mis-pendientes ve el mensaje EMPLOYEE_NOT_LINKED', async () => {
    setPermissions(['HR_ADMINISTRATION.VIEW_OWN_TASKS']);
    getMyEmployeeMock.mockRejectedValueOnce(new HrCommandError(404, { code: 'EMPLOYEE_NOT_LINKED' }));

    render(
      <MemoryRouter initialEntries={[{ pathname: '/personal/mis-pendientes', state: baseContext }]}>
        <Routes>
          <Route path="/personal/mis-pendientes" element={<MyTasksScreen />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('my-tasks-link-error')).toHaveTextContent(
      'Tu usuario todavía no está vinculado a una ficha de colaborador. Pide a Personal que registre tu correo de acceso en tu ficha.',
    );
  });

  it('SC-ADP-PROP-06 / 07 + H-1: desde el aviso (/personal/pendientes/:id), el colaborador sin VIEW_EMPLOYEES abre el detalle, no ve «Volver a la ficha» y vuelve a Mis pendientes', async () => {
    setPermissions(['HR_ADMINISTRATION.VIEW_OWN_TASKS', 'HR_ADMINISTRATION.COMPLETE_OWN_TASK_STEP']);
    const task = makeTask({
      id: 'task-det-1',
      title: 'Entregar informe de ruta',
      dueDateLima: '2026-11-05',
      isOverdue: true,
      steps: [makeTaskStep({ id: 's-det-1', position: 1, text: 'Subir fotos', isDone: false })],
    });
    getEmployeeTaskMock.mockResolvedValue(task);
    getMyEmployeeMock.mockResolvedValue({ id: 'emp-1', fullName: 'Carlos Pérez', areaId: 'OPS', areaName: 'Operaciones' });
    listEmployeeTasksMock.mockResolvedValue([task]);

    renderDetailScreen('task-det-1');
    expect(await screen.findByRole('heading', { name: 'Entregar informe de ruta', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Volver a la ficha/i })).not.toBeInTheDocument();

    const backBtn = screen.getByRole('button', { name: /Volver a Mis pendientes/i });
    fireEvent.click(backBtn);
    expect(await screen.findByRole('heading', { name: 'Mis pendientes', level: 1 })).toBeInTheDocument();
  });

  it('SC-ADP-PROP-08: /personal/pendientes/:id muestra acceso restringido si no tiene permiso o si el servidor responde 403', async () => {
    setPermissions([]);
    const { unmount } = renderDetailScreen('task-x');
    expect(await screen.findByTestId('task-detail-access-denied')).toHaveTextContent(
      'No tienes permiso para ver este pendiente.',
    );
    expect(getEmployeeTaskMock).not.toHaveBeenCalled();

    unmount();
    setPermissions(['HR_ADMINISTRATION.VIEW_OWN_TASKS']);
    getEmployeeTaskMock.mockRejectedValueOnce(new HrApiError(403));
    renderDetailScreen('task-other');
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso para ver el pendiente.');
  });
});
