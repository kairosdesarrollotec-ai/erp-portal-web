import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import { AppHeader } from '../shared/AppHeader';
import { HrFrame } from './HrFrame';
import {
  completeTaskStep,
  getEmployeeTask,
  type EmployeeTask,
  type EmployeeTaskStep,
} from './hr-client';
import { describeHrError, isVersionConflict, TASK_STEP_CONFLICT_MESSAGE } from './hr-errors';
import { useHrPermissions } from './hr-permissions';
import { TaskCard } from './TaskCard';
import { TaskDeleteConfirmDialog } from './TaskDeleteConfirmDialog';
import { TaskFormDialog } from './TaskFormDialog';
import { useHrResource } from './useHrResource';
import styles from './HrFlow.module.css';

function TaskDetailContent() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useHrPermissions();
  const canManageTasks = can('MANAGE_TASKS');
  const canCompleteStep = can('COMPLETE_OWN_TASK_STEP') || canManageTasks;
  const canViewTeam = can('VIEW_TEAM_TASKS');
  const canViewEmployees = can('VIEW_EMPLOYEES');

  const { state, data: task, context, reload, setData } = useHrResource<EmployeeTask>(
    id ? (token, scope) => getEmployeeTask(token, id, scope) : null,
    id ?? '',
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyStepId, setBusyStepId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const scope = context ? { companyId: context.companyId, branchId: context.branchId } : null;
  const backTarget = canViewTeam
    ? { label: 'Volver a Pendientes del equipo', to: '/personal/pendientes' }
    : canViewEmployees
      ? task
        ? { label: 'Volver a la ficha', to: `/personal/${task.employeeId}` }
        : { label: 'Volver a Personal', to: '/personal' }
      : { label: 'Volver a Mis pendientes', to: '/personal/mis-pendientes' };

  async function handleToggleStep(currentTask: EmployeeTask, step: EmployeeTaskStep, nextDone: boolean) {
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
        currentTask.id,
        step.id,
        { ...scope, done: nextDone },
        { ifMatch: currentTask.version },
      );
      setData(updated);
      if (updated.status === 'HECHO' && currentTask.status !== 'HECHO') {
        setNotice(`¡Pendiente «${updated.title}» completado! Pasó a estado Hecho automáticamente.`);
      }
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
      pageTitle={task ? task.title : 'Detalle del pendiente'}
      back={backTarget}
      context={context}
      state={state}
      hasData={state === 'READY' && !!task}
      subject="el pendiente"
    >
      {task && (
        <>
          {notice && (
            <div className={styles.notice} role="status" data-testid="task-detail-notice">
              <p>{notice}</p>
            </div>
          )}
          {actionError && (
            <p className={styles.errorBanner} role="alert" data-testid="task-detail-error">
              {actionError}
            </p>
          )}

          <TaskCard
            task={task}
            showDetailLink={false}
            canCompleteStep={canCompleteStep}
            canManageTasks={canManageTasks}
            busyStepId={busyStepId}
            onToggleStep={(t, s, done) => void handleToggleStep(t, s, done)}
            onEdit={() => {
              setNotice(null);
              setActionError(null);
              setEditing(true);
            }}
            onDelete={() => {
              setNotice(null);
              setActionError(null);
              setDeleting(true);
            }}
          />

          {editing && scope && (
            <TaskFormDialog
              mode="edit"
              scope={scope}
              task={task}
              canManageTasks={canManageTasks}
              onReload={reload}
              onSaved={(updated) => {
                setData(updated);
                setEditing(false);
                setNotice(`Pendiente «${updated.title}» actualizado.`);
              }}
              onCancel={() => setEditing(false)}
            />
          )}

          {deleting && scope && (
            <TaskDeleteConfirmDialog
              task={task}
              scope={scope}
              onReload={reload}
              onDeleted={() => {
                setDeleting(false);
                navigate(backTarget.to, { state: context ?? undefined });
              }}
              onCancel={() => setDeleting(false)}
            />
          )}
        </>
      )}
    </HrFrame>
  );
}

/**
 * Ruta `/personal/pendientes/:id` — Detalle de un pendiente (enlazado desde notificaciones de vencimiento,
 * desde la ficha ADP-01, desde Mis pendientes y desde ADP-PROP-01 «Pendientes del equipo»).
 * Abre el pendiente tanto para su dueño (VIEW_OWN_TASKS) como para quien tiene VIEW_TEAM_TASKS.
 */
export function TaskDetailScreen() {
  const { can, ready } = useHrPermissions();
  if (!ready) return null;
  if (!can('VIEW_OWN_TASKS') && !can('VIEW_TEAM_TASKS') && !can('MANAGE_TASKS')) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Detalle del pendiente" />
        <div className={styles.content}>
          {can('VIEW_EMPLOYEES') && (
            <Link className={styles.backLink} to="/personal">
              ← Volver a Personal
            </Link>
          )}
          <h1 className={styles.title}>Detalle del pendiente</h1>
          <p className={styles.statusText} role="alert" data-testid="task-detail-access-denied">
            No tienes permiso para ver este pendiente.
          </p>
        </div>
      </main>
    );
  }
  return <TaskDetailContent />;
}
