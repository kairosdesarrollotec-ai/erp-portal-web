import { useCallback, useEffect, useState } from 'react';
import { EmptyState } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { AppHeader } from '../shared/AppHeader';
import { HrFrame } from './HrFrame';
import {
  completeTaskStep,
  getMyEmployee,
  HrApiError,
  listEmployeeTasks,
  type EmployeeTask,
  type EmployeeTaskStep,
  type HrScope,
} from './hr-client';
import { describeHrError, isVersionConflict, TASK_STEP_CONFLICT_MESSAGE } from './hr-errors';
import { useHrPermissions } from './hr-permissions';
import { TaskCard } from './TaskCard';
import { TaskDeleteConfirmDialog } from './TaskDeleteConfirmDialog';
import { TaskFormDialog } from './TaskFormDialog';
import { useHrResource } from './useHrResource';
import styles from './HrFlow.module.css';
import taskStyles from './HrTasks.module.css';

interface EmployeeTasksSectionProps {
  employeeId: string;
  terminated: boolean;
  scope: HrScope | null;
  linkState?: unknown;
}

export function EmployeeTasksSection({ employeeId, terminated, scope, linkState }: EmployeeTasksSectionProps) {
  const { can } = useHrPermissions();
  const canView = can('VIEW_OWN_TASKS') || can('VIEW_TEAM_TASKS') || can('MANAGE_TASKS');
  const canCreate = can('CREATE_OWN_TASK') || can('MANAGE_TASKS');
  const canCompleteStep = can('COMPLETE_OWN_TASK_STEP') || can('MANAGE_TASKS');
  const canManageTasks = can('MANAGE_TASKS');

  const [tasks, setTasks] = useState<EmployeeTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingTask, setEditingTask] = useState<EmployeeTask | null>(null);
  const [deletingTask, setDeletingTask] = useState<EmployeeTask | null>(null);

  const loadTasks = useCallback(async () => {
    if (!scope || !canView) return;
    setLoading(true);
    setLoadError(null);
    setForbidden(false);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) return;
      const idToken = await user.getIdToken();
      const items = await listEmployeeTasks(idToken, employeeId, scope);
      setTasks(items ?? []);
      setEditingTask((curr) => (curr ? (items ?? []).find((t) => t.id === curr.id) ?? curr : null));
    } catch (err) {
      if (err instanceof HrApiError && err.status === 403) {
        setForbidden(true);
      } else {
        setLoadError('No pudimos cargar los pendientes de esta persona.');
      }
    } finally {
      setLoading(false);
    }
  }, [employeeId, scope, canView]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadTasks();
  }, [loadTasks]);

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
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (updated.status === 'HECHO' && task.status !== 'HECHO') {
        setNotice(`¡Pendiente «${updated.title}» completado! Pasó a estado Hecho automáticamente.`);
      }
    } catch (err) {
      if (isVersionConflict(err)) {
        setActionError(TASK_STEP_CONFLICT_MESSAGE);
        await loadTasks();
      } else {
        setActionError(describeHrError(err, 'No pudimos actualizar el paso del pendiente. Intenta de nuevo.'));
      }
    } finally {
      setBusyStepId(null);
    }
  }

  if (!canView) return null;

  return (
    <section className={styles.card} aria-labelledby="emp-pendientes" data-testid="employee-tasks-section">
      <div className={styles.cardHeader}>
        <h2 id="emp-pendientes" className={styles.sectionTitle}>
          Pendientes
        </h2>
        {!forbidden && canCreate && !terminated && scope && (
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => {
              setNotice(null);
              setActionError(null);
              setCreating(true);
            }}
            data-testid="open-create-task-btn"
          >
            Nuevo pendiente
          </button>
        )}
      </div>

      {forbidden ? (
        <p className={styles.statusText} data-testid="tasks-forbidden-notice">
          No tienes permiso para ver los pendientes de esta persona.
        </p>
      ) : (
        <>
          {notice && (
            <div className={styles.notice} role="status" data-testid="tasks-notice">
              <p>{notice}</p>
            </div>
          )}
          {actionError && (
            <p className={styles.errorBanner} role="alert" data-testid="tasks-error">
              {actionError}
            </p>
          )}
          {loadError && (
            <p className={styles.errorBanner} role="alert">
              {loadError}{' '}
              <button type="button" className={styles.smallButton} onClick={() => void loadTasks()}>
                Reintentar
              </button>
            </p>
          )}
          {loading && tasks.length === 0 ? (
            <p className={styles.statusText}>Cargando pendientes…</p>
          ) : tasks.length === 0 ? (
            <EmptyState
              title="Sin pendientes registrados"
              description="Todavía no hay pendientes con checklist para esta persona."
            />
          ) : (
            <ul className={taskStyles.taskList} data-testid="employee-tasks-list">
              {tasks.map((task) => (
                <li key={task.id}>
                  <TaskCard
                    task={task}
                    linkState={linkState}
                    canCompleteStep={canCompleteStep}
                    canManageTasks={canManageTasks}
                    terminated={terminated}
                    busyStepId={busyStepId}
                    onToggleStep={(t, s, done) => void handleToggleStep(t, s, done)}
                    onEdit={(t) => { setNotice(null); setActionError(null); setEditingTask(t); }}
                    onDelete={(t) => { setNotice(null); setActionError(null); setDeletingTask(t); }}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {creating && scope && (
        <TaskFormDialog
          mode="create"
          scope={scope}
          employeeId={employeeId}
          canManageTasks={canManageTasks}
          onReload={loadTasks}
          onSaved={(created) => {
            setTasks((prev) => [created, ...prev]);
            setCreating(false);
            setNotice(`Pendiente «${created.title}» creado con avance ${created.progress}.`);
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
          onReload={loadTasks}
          onSaved={(updated) => {
            setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            setEditingTask(null);
            setNotice(`Pendiente «${updated.title}» actualizado.`);
          }}
          onCancel={() => setEditingTask(null)}
        />
      )}

      {deletingTask && scope && (
        <TaskDeleteConfirmDialog
          task={deletingTask}
          scope={scope}
          onReload={loadTasks}
          onDeleted={(deletedId) => {
            setTasks((prev) => prev.filter((t) => t.id !== deletedId));
            setDeletingTask(null);
            setNotice('Pendiente eliminado.');
          }}
          onCancel={() => setDeletingTask(null)}
        />
      )}
    </section>
  );
}

interface MyTasksTarget {
  employeeId: string | null;
  linkError: string | null;
}

function MyTasksContent() {
  const { state, data, context } = useHrResource<MyTasksTarget>(async (token, scope) => {
    try {
      const mine = await getMyEmployee(token, scope);
      return { employeeId: mine.id, linkError: null };
    } catch (err) {
      return {
        employeeId: null,
        linkError: describeHrError(err, 'No pudimos encontrar tu ficha de colaborador. Intenta de nuevo.'),
      };
    }
  }, 'my-tasks');

  const scope = context ? { companyId: context.companyId, branchId: context.branchId } : null;

  return (
    <HrFrame pageTitle="Mis pendientes" context={context} state={state} hasData={!!data} subject="tus pendientes">
      {data?.linkError && (
        <p className={styles.errorBanner} role="alert" data-testid="my-tasks-link-error">
          {data.linkError}
        </p>
      )}
      {data?.employeeId && (
        <EmployeeTasksSection
          employeeId={data.employeeId}
          terminated={false}
          scope={scope}
          linkState={context ?? undefined}
        />
      )}
    </HrFrame>
  );
}

/**
 * Ruta `/personal/mis-pendientes` — Autoservicio para que cada colaborador consulte, cree y marque
 * sus propios pendientes (VIEW_OWN_TASKS) resolviendo su ficha con `GET /me/employee` y reutilizando
 * `EmployeeTasksSection`.
 */
export function MyTasksScreen() {
  const { can, ready } = useHrPermissions();
  if (!ready) return null;
  if (!can('VIEW_OWN_TASKS')) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Mis pendientes" />
        <div className={styles.content}>
          <p className={styles.statusText} role="alert" data-testid="my-tasks-access-denied">
            No tienes permiso para consultar tus pendientes.
          </p>
        </div>
      </main>
    );
  }
  return <MyTasksContent />;
}
