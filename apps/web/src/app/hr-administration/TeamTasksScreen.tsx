import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { AppHeader } from '../shared/AppHeader';
import { HrFrame } from './HrFrame';
import {
  completeTaskStep,
  listEmployees,
  listTeamTasks,
  type EmployeeResponse,
  type EmployeeTask,
  type EmployeeTaskStatus,
  type EmployeeTaskStep,
} from './hr-client';
import { describeHrError, isVersionConflict, TASK_STEP_CONFLICT_MESSAGE } from './hr-errors';
import { useHrPermissions } from './hr-permissions';
import { TaskCard } from './TaskCard';
import { TaskDeleteConfirmDialog } from './TaskDeleteConfirmDialog';
import { TaskFormDialog } from './TaskFormDialog';
import { useHrResource } from './useHrResource';
import styles from './HrFlow.module.css';
import taskStyles from './HrTasks.module.css';

interface TeamTasksLoaded {
  tasks: EmployeeTask[];
  employees: EmployeeResponse[];
}

function TeamTasksContent() {
  const { can } = useHrPermissions();
  const canManageTasks = can('MANAGE_TASKS');
  const canCompleteStep = can('COMPLETE_OWN_TASK_STEP') || canManageTasks;

  const [employeeFilter, setEmployeeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<EmployeeTaskStatus | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const resourceKey = `team-tasks:${employeeFilter}:${statusFilter}:${overdueOnly ? 'overdue' : 'all'}`;
  const { state, data, context, reload, setData } = useHrResource<TeamTasksLoaded>(async (token, scope) => {
    const [tasks, employeesRes] = await Promise.all([
      listTeamTasks(token, scope, {
        ...(employeeFilter ? { employeeId: employeeFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(overdueOnly ? { overdue: true } : {}),
      }),
      listEmployees(token, scope, { limit: 100 }).catch(() => ({ items: [], total: 0 })),
    ]);
    return { tasks: tasks ?? [], employees: employeesRes.items ?? [] };
  }, resourceKey);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingTask, setEditingTask] = useState<EmployeeTask | null>(null);
  const [deletingTask, setDeletingTask] = useState<EmployeeTask | null>(null);

  const employeeNameById = useMemo(
    () => new Map((data?.employees ?? []).map((emp) => [emp.id, emp.fullName])),
    [data?.employees],
  );
  const scope = context ? { companyId: context.companyId, branchId: context.branchId } : null;
  const tasks = data?.tasks ?? [];
  const activeEmployees = useMemo(
    () => (data?.employees ?? []).filter((e) => e.status !== 'TERMINADO'),
    [data?.employees],
  );

  async function handleToggleStep(task: EmployeeTask, step: EmployeeTaskStep, nextDone: boolean) {
    if (!scope) return;
    setBusyStepId(step.id);
    setActionError(null);
    setNotice(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible');
      const idToken = await user.getIdToken();
      const updated = await completeTaskStep(
        idToken,
        task.id,
        step.id,
        { ...scope, done: nextDone },
        { ifMatch: task.version },
      );
      setData((curr) =>
        curr ? { ...curr, tasks: curr.tasks.map((t) => (t.id === updated.id ? updated : t)) } : curr,
      );
    } catch (err) {
      if (isVersionConflict(err)) {
        setActionError(TASK_STEP_CONFLICT_MESSAGE);
        await reload();
      } else {
        setActionError(describeHrError(err, 'No pudimos actualizar el paso del pendiente. Intenta de nuevo.'));
      }
    } finally {
      setBusyStepId(null);
    }
  }

  return (
    <HrFrame
      pageTitle="Pendientes del equipo"
      back={{ label: 'Volver a Personal', to: '/personal' }}
      context={context}
      state={state}
      hasData={!!data}
      subject="los pendientes del equipo"
      wide
    >
      {data && (
        <>
          <div className={styles.toolbar}>
            <div className={styles.filters} aria-label="Filtros de pendientes del equipo">
              <label className={styles.filter}>
                Persona
                <select
                  className={styles.select}
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  aria-label="Filtrar por persona"
                >
                  <option value="">Todas las personas</option>
                  {(data.employees ?? []).map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </label>

              <label className={styles.filter}>
                Estado
                <select
                  className={styles.select}
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as EmployeeTaskStatus | '')}
                  aria-label="Filtrar por estado"
                >
                  <option value="">Todos</option>
                  <option value="PENDIENTE">Pendiente</option>
                  <option value="HECHO">Hecho</option>
                </select>
              </label>

              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => setOverdueOnly(e.target.checked)}
                />
                Solo vencidos
              </label>
            </div>

            {canManageTasks && scope && (
              <button
                type="button"
                className={styles.primaryButton}
                onClick={() => {
                  setNotice(null);
                  setActionError(null);
                  setCreating(true);
                }}
                data-testid="open-team-create-task-btn"
              >
                Nuevo pendiente
              </button>
            )}
          </div>

          {notice && (
            <div className={styles.notice} role="status" data-testid="team-tasks-notice">
              <p>{notice}</p>
            </div>
          )}
          {actionError && (
            <p className={styles.errorBanner} role="alert" data-testid="team-tasks-error">
              {actionError}
            </p>
          )}

          {tasks.length === 0 ? (
            <EmptyState
              title="Sin pendientes para mostrar"
              description={
                employeeFilter || statusFilter || overdueOnly
                  ? 'Ningún pendiente del equipo coincide con los filtros seleccionados.'
                  : 'Todavía no hay pendientes registrados para el equipo en esta sede.'
              }
            />
          ) : (
            <ul className={taskStyles.taskList} data-testid="team-tasks-list">
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskCard
                    task={task}
                    employeeName={employeeNameById.get(task.employeeId) ?? task.employeeId}
                    linkState={context ?? undefined}
                    canCompleteStep={canCompleteStep}
                    canManageTasks={canManageTasks}
                    busyStepId={busyStepId}
                    onToggleStep={(t, s, done) => void handleToggleStep(t, s, done)}
                    onEdit={(t) => {
                      setNotice(null);
                      setActionError(null);
                      setEditingTask(t);
                    }}
                    onDelete={(t) => {
                      setNotice(null);
                      setActionError(null);
                      setDeletingTask(t);
                    }}
                  />
                </li>
              ))}
            </ul>
          )}

          {creating && scope && (
            <TaskFormDialog
              mode="create"
              scope={scope}
              employeeId={employeeFilter || activeEmployees[0]?.id}
              employees={activeEmployees.length > 0 ? activeEmployees : data.employees}
              canManageTasks={canManageTasks}
              onReload={reload}
              onSaved={(created) => {
                setCreating(false);
                setNotice(`Pendiente «${created.title}» asignado.`);
                void reload();
              }}
              onCancel={() => setCreating(false)}
            />
          )}

          {editingTask && scope && (
            <TaskFormDialog
              mode="edit"
              scope={scope}
              task={editingTask}
              canManageTasks={canManageTasks}
              onReload={reload}
              onSaved={(updated) => {
                setEditingTask(null);
                setNotice(`Pendiente «${updated.title}» actualizado.`);
                void reload();
              }}
              onCancel={() => setEditingTask(null)}
            />
          )}

          {deletingTask && scope && (
            <TaskDeleteConfirmDialog
              task={deletingTask}
              scope={scope}
              onReload={reload}
              onDeleted={() => {
                setDeletingTask(null);
                setNotice('Pendiente eliminado.');
                void reload();
              }}
              onCancel={() => setDeletingTask(null)}
            />
          )}
        </>
      )}
    </HrFrame>
  );
}

/**
 * ADP-PROP-01 — «Pendientes del equipo» (requiere HR_ADMINISTRATION.VIEW_TEAM_TASKS).
 * Si alguien entra por URL sin permiso, muestra pantalla de acceso restringido sin botones de acción sueltos.
 */
export function TeamTasksScreen() {
  const { can, ready } = useHrPermissions();
  if (!ready) return null;
  if (!can('VIEW_TEAM_TASKS')) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Pendientes del equipo" />
        <div className={styles.content}>
          <Link className={styles.backLink} to="/personal">
            ← Volver a Personal
          </Link>
          <h1 className={styles.title}>Pendientes del equipo</h1>
          <p className={styles.statusText} role="alert" data-testid="team-tasks-access-denied">
            No tienes permiso para consultar los pendientes del equipo.
          </p>
        </div>
      </main>
    );
  }
  return <TeamTasksContent />;
}
