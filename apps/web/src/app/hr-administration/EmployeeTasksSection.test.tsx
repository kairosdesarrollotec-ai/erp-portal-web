import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EmployeeTasksSection } from './EmployeeTasksSection';
import { HrApiError, HrCommandError } from './hr-client';
import { baseContext, makeTask, makeTaskStep } from './hr-test-utils';
import { setPermissions } from '../../test/permissions';

const listEmployeeTasksMock = vi.fn();
const createEmployeeTaskMock = vi.fn();
const completeTaskStepMock = vi.fn();
const updateEmployeeTaskMock = vi.fn();
const deleteEmployeeTaskMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'carlos@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok') },
  }),
}));

vi.mock('./hr-client', async () => {
  const actual = await vi.importActual<typeof import('./hr-client')>('./hr-client');
  return {
    ...actual,
    listEmployeeTasks: (...a: unknown[]) => listEmployeeTasksMock(...a),
    createEmployeeTask: (...a: unknown[]) => createEmployeeTaskMock(...a),
    completeTaskStep: (...a: unknown[]) => completeTaskStepMock(...a),
    updateEmployeeTask: (...a: unknown[]) => updateEmployeeTaskMock(...a),
    deleteEmployeeTask: (...a: unknown[]) => deleteEmployeeTaskMock(...a),
  };
});

function renderSection(terminated = false) {
  return render(
    <MemoryRouter>
      <EmployeeTasksSection
        employeeId="emp-1"
        terminated={terminated}
        scope={{ companyId: baseContext.companyId, branchId: baseContext.branchId }}
        linkState={baseContext}
      />
    </MemoryRouter>,
  );
}

const OWN_PERMISSIONS = [
  'HR_ADMINISTRATION.VIEW_OWN_TASKS',
  'HR_ADMINISTRATION.CREATE_OWN_TASK',
  'HR_ADMINISTRATION.COMPLETE_OWN_TASK_STEP',
];

const GERENCIA_PERMISSIONS = [
  ...OWN_PERMISSIONS,
  'HR_ADMINISTRATION.VIEW_TEAM_TASKS',
  'HR_ADMINISTRATION.MANAGE_TASKS',
];

describe('EmployeeTasksSection (ADP-01 sección Pendientes)', () => {
  beforeEach(() => {
    listEmployeeTasksMock.mockReset();
    createEmployeeTaskMock.mockReset();
    completeTaskStepMock.mockReset();
    updateEmployeeTaskMock.mockReset();
    deleteEmployeeTaskMock.mockReset();
    setPermissions(OWN_PERMISSIONS);
  });

  it('SC-ADP-PROP-01 / 05: colaborador crea pendiente propio sin fecha límite y ve avance 0 de N; no ve editar ni borrar', async () => {
    listEmployeeTasksMock.mockResolvedValue([]);
    const createdTask = makeTask({
      id: 'task-new',
      title: 'Revisar extintores',
      steps: [
        makeTaskStep({ id: 's1', position: 1, text: 'Verificar fecha de recarga' }),
        makeTaskStep({ id: 's2', position: 2, text: 'Firmar tarjeta' }),
      ],
    });
    createEmployeeTaskMock.mockResolvedValue(createdTask);

    renderSection();
    expect(await screen.findByText('Sin pendientes registrados')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('open-create-task-btn'));
    expect(screen.getByRole('dialog', { name: 'Nuevo pendiente' })).toBeInTheDocument();
    // El colaborador NO ve el campo Fecha límite
    expect(screen.queryByLabelText(/Fecha límite/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Título del pendiente'), {
      target: { value: 'Revisar extintores' },
    });
    fireEvent.change(screen.getByLabelText('Paso 1'), {
      target: { value: 'Verificar fecha de recarga' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar paso' }));
    fireEvent.change(screen.getByLabelText('Paso 2'), {
      target: { value: 'Firmar tarjeta' },
    });
    fireEvent.click(screen.getByTestId('save-task-btn'));

    await waitFor(() =>
      expect(createEmployeeTaskMock).toHaveBeenCalledWith('tok', 'emp-1', {
        companyId: 'c1',
        branchId: 'b1',
        title: 'Revisar extintores',
        steps: ['Verificar fecha de recarga', 'Firmar tarjeta'],
      }),
    );

    expect(await screen.findByTestId('task-progress-task-new')).toHaveTextContent('0 de 2');
    expect(screen.queryByRole('button', { name: /Editar pendiente/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Borrar pendiente/i })).not.toBeInTheDocument();
  });

  it('SC-ADP-PROP-02 / 03 / 05: colaborador marca pasos (3 de 4 -> 4 de 4 pasa a Hecho) y no puede desmarcar un paso ya hecho', async () => {
    const initialTask = makeTask({
      id: 't4',
      steps: [
        makeTaskStep({ id: 's1', position: 1, text: 'Paso A', isDone: true, doneBy: 'carlos@veloxrent.pe', doneAt: '2026-11-11T10:00:00Z' }),
        makeTaskStep({ id: 's2', position: 2, text: 'Paso B', isDone: true, doneBy: 'carlos@veloxrent.pe', doneAt: '2026-11-11T10:05:00Z' }),
        makeTaskStep({ id: 's3', position: 3, text: 'Paso C', isDone: false }),
        makeTaskStep({ id: 's4', position: 4, text: 'Paso D', isDone: false }),
      ],
    });
    listEmployeeTasksMock.mockResolvedValue([initialTask]);

    const afterStep3 = makeTask({
      id: 't4',
      version: 2,
      steps: [
        ...initialTask.steps.slice(0, 2),
        makeTaskStep({ id: 's3', position: 3, text: 'Paso C', isDone: true, doneBy: 'carlos@veloxrent.pe', doneAt: '2026-11-11T11:00:00Z' }),
        initialTask.steps[3],
      ],
    });
    const afterStep4 = makeTask({
      id: 't4',
      version: 3,
      status: 'HECHO',
      closedAt: '2026-11-11T11:05:00Z',
      steps: [
        ...afterStep3.steps.slice(0, 3),
        makeTaskStep({ id: 's4', position: 4, text: 'Paso D', isDone: true, doneBy: 'carlos@veloxrent.pe', doneAt: '2026-11-11T11:05:00Z' }),
      ],
    });
    completeTaskStepMock.mockResolvedValueOnce(afterStep3).mockResolvedValueOnce(afterStep4);

    renderSection();
    expect(await screen.findByTestId('task-progress-t4')).toHaveTextContent('2 de 4');
    // Un paso ya hecho está deshabilitado para el colaborador (no puede desmarcar)
    expect(screen.getByLabelText('Paso A')).toBeDisabled();
    expect(screen.getByTestId('task-step-audit-s1')).toHaveTextContent(/Marcado por carlos@veloxrent\.pe/);

    fireEvent.click(screen.getByLabelText('Paso C'));
    await waitFor(() =>
      expect(completeTaskStepMock).toHaveBeenCalledWith(
        'tok',
        't4',
        's3',
        { companyId: 'c1', branchId: 'b1', done: true },
        { ifMatch: 1 },
      ),
    );
    expect(await screen.findByTestId('task-progress-t4')).toHaveTextContent('3 de 4');

    fireEvent.click(screen.getByLabelText('Paso D'));
    expect(await screen.findByTestId('task-progress-t4')).toHaveTextContent('4 de 4');
    expect(screen.getByTestId('task-status-badge-t4')).toHaveTextContent('Hecho');
    expect(screen.getByTestId('tasks-notice')).toHaveTextContent(/Pasó a estado Hecho automáticamente/);
  });

  it('muestra mensaje específico de conflicto al marcar un paso (409 TASK_VERSION_CONFLICT) y recarga', async () => {
    const initialTask = makeTask({
      id: 't-conf',
      steps: [makeTaskStep({ id: 's1', position: 1, text: 'Paso único', isDone: false })],
    });
    listEmployeeTasksMock.mockResolvedValue([initialTask]);
    completeTaskStepMock.mockRejectedValueOnce(new HrCommandError(409, { code: 'TASK_VERSION_CONFLICT' }));

    renderSection();
    expect(await screen.findByLabelText('Paso único')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Paso único'));

    expect(await screen.findByTestId('tasks-error')).toHaveTextContent(
      'Este pendiente cambió mientras lo marcabas. Recargamos los datos actuales.',
    );
    expect(listEmployeeTasksMock).toHaveBeenCalledTimes(2);
  });

  it('SC-ADP-PROP-04: Gerencia fija fecha límite, edita con If-Match (recarga en conflicto 409) y muestra errores claros en español', async () => {
    setPermissions(GERENCIA_PERMISSIONS);
    const taskV1 = makeTask({
      id: 't-mgr',
      title: 'Cerrar arqueo',
      dueDateLima: '2026-11-20',
      version: 1,
      steps: [makeTaskStep({ id: 's1', position: 1, text: 'Contar efectivo' })],
    });
    const taskV2 = makeTask({
      ...taskV1,
      title: 'Cerrar arqueo actualizado',
      version: 2,
    });
    listEmployeeTasksMock.mockResolvedValueOnce([taskV1]).mockResolvedValue([taskV2]);

    renderSection();
    expect(await screen.findByText('Cerrar arqueo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Editar pendiente Cerrar arqueo' }));
    expect(screen.getByLabelText(/Fecha límite/i)).toHaveValue('2026-11-20');

    // Intenta quitar el único paso -> error TASK_STEPS_REQUIRED en español sin guardar
    fireEvent.click(screen.getByRole('button', { name: 'Quitar paso 1' }));
    fireEvent.click(screen.getByTestId('save-task-btn'));
    expect(await screen.findByTestId('task-form-error')).toHaveTextContent(
      'Todo pendiente debe tener al menos un paso en su checklist.',
    );
    expect(updateEmployeeTaskMock).not.toHaveBeenCalled();

    // Agrega un paso y simula conflicto de versión 409 TASK_VERSION_CONFLICT
    fireEvent.click(screen.getByRole('button', { name: '+ Agregar paso' }));
    fireEvent.change(screen.getByLabelText('Paso 1'), { target: { value: 'Firmar acta' } });
    updateEmployeeTaskMock.mockRejectedValueOnce(
      new HrCommandError(409, { code: 'TASK_VERSION_CONFLICT' }),
    );
    fireEvent.click(screen.getByTestId('save-task-btn'));

    expect(await screen.findByTestId('task-reloaded-notice')).toHaveTextContent(
      /Cargamos la versión actual del pendiente/,
    );
    expect(listEmployeeTasksMock).toHaveBeenCalledTimes(2);
  });

  it('muestra mensajes claros en español para TASK_DUE_DATE_INVALID y TASK_DUE_DATE_GERENCIA_ONLY, y bloquea acceso ajeno (403)', async () => {
    setPermissions(GERENCIA_PERMISSIONS);
    listEmployeeTasksMock.mockResolvedValue([]);
    createEmployeeTaskMock
      .mockRejectedValueOnce(new HrCommandError(400, { code: 'TASK_DUE_DATE_INVALID' }))
      .mockRejectedValueOnce(new HrCommandError(403, { code: 'TASK_DUE_DATE_GERENCIA_ONLY' }));

    const { unmount } = renderSection();
    await screen.findByText('Sin pendientes registrados');

    fireEvent.click(screen.getByTestId('open-create-task-btn'));
    fireEvent.change(screen.getByLabelText('Título del pendiente'), { target: { value: 'Tarea X' } });
    fireEvent.change(screen.getByLabelText('Paso 1'), { target: { value: 'Paso X' } });
    fireEvent.click(screen.getByTestId('save-task-btn'));

    expect(await screen.findByTestId('task-form-error')).toHaveTextContent(
      'La fecha límite no es válida: usa el formato AAAA-MM-DD.',
    );

    fireEvent.click(screen.getByTestId('save-task-btn'));
    expect(await screen.findByTestId('task-form-error')).toHaveTextContent(
      'Solo Gerencia puede fijar o cambiar la fecha límite de un pendiente.',
    );

    unmount();
    // SC-ADP-PROP-08: 403 al consultar pendientes de otra persona
    setPermissions(OWN_PERMISSIONS);
    listEmployeeTasksMock.mockRejectedValueOnce(new HrApiError(403));
    renderSection();
    expect(await screen.findByTestId('tasks-forbidden-notice')).toHaveTextContent(
      'No tienes permiso para ver los pendientes de esta persona.',
    );
    expect(screen.queryByTestId('open-create-task-btn')).not.toBeInTheDocument();
  });
});
