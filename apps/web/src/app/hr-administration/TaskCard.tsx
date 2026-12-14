import type { Dispatch, SetStateAction } from 'react';
import { Link } from 'react-router-dom';
import type { EmployeeTask, EmployeeTaskStep } from './hr-client';
import { formatDate } from './hr-format';
import { ActorLabel } from '../shared/actors/ActorLabel';
import { formatActorInline } from '../shared/actors/actor-display';
import dialogStyles from './HrDialog.module.css';
import styles from './HrFlow.module.css';
import taskStyles from './HrTasks.module.css';

export interface ExistingStepDraft {
  id: string;
  text: string;
  isDone: boolean;
  removed: boolean;
}

interface TaskStepsFieldsetProps {
  isEdit: boolean;
  activeExisting: ExistingStepDraft[];
  setExistingSteps: Dispatch<SetStateAction<ExistingStepDraft[]>>;
  newSteps: string[];
  setNewSteps: Dispatch<SetStateAction<string[]>>;
}

export function TaskStepsFieldset({
  isEdit,
  activeExisting,
  setExistingSteps,
  newSteps,
  setNewSteps,
}: TaskStepsFieldsetProps) {
  return (
    <fieldset className={dialogStyles.field}>
      <legend>Pasos del checklist</legend>
      {isEdit &&
        activeExisting.map((step, idx) => (
          <div key={step.id} className={taskStyles.stepEditorRow}>
            <input
              type="checkbox"
              checked={step.isDone}
              aria-label={`Paso completado: ${step.text || idx + 1}`}
              onChange={(e) =>
                setExistingSteps((list) =>
                  list.map((item) => (item.id === step.id ? { ...item, isDone: e.target.checked } : item)),
                )
              }
            />
            <input
              className={`${dialogStyles.inputLine} ${taskStyles.stepEditorInput}`}
              aria-label={`Texto del paso ${idx + 1}`}
              value={step.text}
              onChange={(e) =>
                setExistingSteps((list) =>
                  list.map((item) => (item.id === step.id ? { ...item, text: e.target.value } : item)),
                )
              }
            />
            <button
              type="button"
              className={dialogStyles.secondaryButton}
              aria-label={`Quitar paso ${idx + 1}`}
              onClick={() =>
                setExistingSteps((list) =>
                  list.map((item) => (item.id === step.id ? { ...item, removed: true } : item)),
                )
              }
            >
              Quitar
            </button>
          </div>
        ))}

      {newSteps.map((stepText, idx) => {
        const stepNumber = activeExisting.length + idx + 1;
        return (
          <div key={`new-${idx}`} className={taskStyles.stepEditorRow}>
            <input
              className={`${dialogStyles.inputLine} ${taskStyles.stepEditorInput}`}
              aria-label={`Paso ${stepNumber}`}
              placeholder={`Paso ${stepNumber}`}
              value={stepText}
              onChange={(e) => setNewSteps((list) => list.map((v, i) => (i === idx ? e.target.value : v)))}
            />
            {(newSteps.length > 1 || isEdit) && (
              <button
                type="button"
                className={dialogStyles.secondaryButton}
                aria-label={`Quitar paso nuevo ${idx + 1}`}
                onClick={() => setNewSteps((list) => list.filter((_, i) => i !== idx))}
              >
                Quitar
              </button>
            )}
          </div>
        );
      })}

      <button
        type="button"
        className={dialogStyles.secondaryButton}
        onClick={() => setNewSteps((list) => [...list, ''])}
      >
        + Agregar paso
      </button>
    </fieldset>
  );
}

export function formatActor(
  val: string | null | undefined,
  email?: string | null,
  name?: string | null,
): string {
  return formatActorInline({ email, name, fallback: val }, 'Personal autorizado');
}

interface TaskCardProps {
  task: EmployeeTask;
  employeeName?: string;
  linkState?: unknown;
  showDetailLink?: boolean;
  canCompleteStep: boolean;
  canManageTasks: boolean;
  terminated?: boolean;
  busyStepId?: string | null;
  onToggleStep: (task: EmployeeTask, step: EmployeeTaskStep, nextDone: boolean) => void;
  onEdit?: (task: EmployeeTask) => void;
  onDelete?: (task: EmployeeTask) => void;
}

export function TaskCard({
  task,
  employeeName,
  linkState,
  showDetailLink = true,
  canCompleteStep,
  canManageTasks,
  terminated = false,
  busyStepId = null,
  onToggleStep,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const isDone = task.status === 'HECHO';
  const isOverdue = Boolean(task.isOverdue) && !isDone;

  return (
    <article
      className={`${taskStyles.taskCard} ${isOverdue ? taskStyles.taskCardOverdue : ''}`}
      data-testid={`task-card-${task.id}`}
    >
      <div className={taskStyles.taskHeader}>
        <div className={taskStyles.taskTitleGroup}>
          <h3 className={taskStyles.taskTitle}>
            {showDetailLink ? (
              <Link to={`/personal/pendientes/${task.id}`} state={linkState} className={taskStyles.taskTitleLink}>
                {task.title}
              </Link>
            ) : (
              task.title
            )}
          </h3>
          <p className={taskStyles.taskMeta}>
            {employeeName && (
              <span>
                Responsable: <strong>{employeeName}</strong>
              </span>
            )}
            <span>{task.dueDateLima ? `Fecha límite: ${formatDate(task.dueDateLima)}` : 'Sin fecha límite'}</span>
            {task.closedAt && <span>Cerrado: {formatDate(task.closedAt)}</span>}
          </p>
        </div>

        <div className={taskStyles.badgesRow}>
          {isOverdue && (
            <span className={taskStyles.badgeOverdue} data-testid={`task-overdue-badge-${task.id}`}>
              Vencido
            </span>
          )}
          <span
            className={isDone ? taskStyles.badgeDone : taskStyles.badgePending}
            data-testid={`task-status-badge-${task.id}`}
          >
            {isDone ? 'Hecho' : 'Pendiente'}
          </span>
        </div>
      </div>

      <div className={taskStyles.progressRow}>
        <div className={taskStyles.progressHeader}>
          <span>Avance del checklist</span>
          <span data-testid={`task-progress-${task.id}`}>{task.progress}</span>
        </div>
        <progress
          className={`${taskStyles.progressBar} ${isDone ? taskStyles.progressBarDone : ''}`}
          value={task.completedSteps}
          max={Math.max(task.totalSteps, 1)}
          aria-label={`Avance de ${task.title}: ${task.progress}`}
        />
      </div>

      <ul className={taskStyles.stepList} aria-label={`Checklist de ${task.title}`}>
        {task.steps.map((step) => {
          const canToggleThisStep =
            !terminated && busyStepId === null && (canManageTasks || (canCompleteStep && !step.isDone));

          return (
            <li key={step.id} className={taskStyles.stepItem} data-testid={`task-step-${step.id}`}>
              <label className={taskStyles.stepLabel}>
                <input
                  type="checkbox"
                  className={taskStyles.stepCheckbox}
                  checked={step.isDone}
                  disabled={!canToggleThisStep}
                  onChange={() => onToggleStep(task, step, !step.isDone)}
                  aria-label={step.text}
                />
                <span className={step.isDone ? taskStyles.stepTextDone : undefined}>{step.text}</span>
              </label>
              {step.isDone && (
                <span className={taskStyles.stepAudit} data-testid={`task-step-audit-${step.id}`}>
                  Marcado por{' '}
                  <ActorLabel
                    email={step.doneByEmail}
                    name={step.doneByName}
                    fallback={step.doneBy}
                    emptyLabel="Personal autorizado"
                  />
                  {step.doneAt ? ` · ${formatDate(step.doneAt)}` : ''}
                </span>
              )}
            </li>
          );
        })}
      </ul>

      {(showDetailLink || (canManageTasks && !terminated)) && (
        <div className={taskStyles.actionsRow}>
          {showDetailLink && (
            <Link to={`/personal/pendientes/${task.id}`} state={linkState} className={styles.smallButton}>
              Ver detalle
            </Link>
          )}
          {canManageTasks && !terminated && onEdit && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => onEdit(task)}
              aria-label={`Editar pendiente ${task.title}`}
            >
              Editar
            </button>
          )}
          {canManageTasks && !terminated && onDelete && (
            <button
              type="button"
              className={styles.dangerButton}
              onClick={() => onDelete(task)}
              aria-label={`Borrar pendiente ${task.title}`}
            >
              Borrar
            </button>
          )}
        </div>
      )}
    </article>
  );
}
