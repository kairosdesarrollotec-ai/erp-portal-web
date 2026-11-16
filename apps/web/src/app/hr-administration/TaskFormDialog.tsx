import { useState, type FormEvent } from 'react';
import { getFirebaseAuth } from '../providers/firebase';
import { HrDialog } from './HrDialog';
import {
  createEmployeeTask,
  updateEmployeeTask,
  type EmployeeResponse,
  type EmployeeTask,
  type HrScope,
  type UpdateEmployeeTaskInput,
} from './hr-client';
import { describeHrError, isVersionConflict } from './hr-errors';
import { TaskStepsFieldset, type ExistingStepDraft } from './TaskCard';
import styles from './HrDialog.module.css';
import taskStyles from './HrTasks.module.css';

interface TaskFormDialogProps {
  mode: 'create' | 'edit';
  scope: HrScope;
  employeeId?: string;
  employees?: EmployeeResponse[];
  task?: EmployeeTask;
  canManageTasks: boolean;
  onReload: () => Promise<void>;
  onSaved: (task: EmployeeTask) => void;
  onCancel: () => void;
}

function initExistingSteps(task?: EmployeeTask): ExistingStepDraft[] {
  if (!task) return [];
  return task.steps.map((s) => ({ id: s.id, text: s.text, isDone: s.isDone, removed: false }));
}

export function TaskFormDialog({
  mode,
  scope,
  employeeId,
  employees,
  task,
  canManageTasks,
  onReload,
  onSaved,
  onCancel,
}: TaskFormDialogProps) {
  const isEdit = mode === 'edit' && !!task;
  const [targetEmployeeId, setTargetEmployeeId] = useState(
    task?.employeeId ?? employeeId ?? employees?.[0]?.id ?? '',
  );
  const [title, setTitle] = useState(task?.title ?? '');
  const [dueDateLima, setDueDateLima] = useState<string>(task?.dueDateLima ?? '');
  const [existingSteps, setExistingSteps] = useState<ExistingStepDraft[]>(() => initExistingSteps(task));
  const [newSteps, setNewSteps] = useState<string[]>(() => (isEdit ? [] : ['']));
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [reloadedNotice, setReloadedNotice] = useState(false);

  const baseVersion = task?.version ?? 1;
  const [seenVersion, setSeenVersion] = useState(baseVersion);
  if (isEdit && task && seenVersion !== task.version) {
    setSeenVersion(task.version);
    setTitle(task.title);
    setDueDateLima(task.dueDateLima ?? '');
    setExistingSteps(initExistingSteps(task));
    setNewSteps([]);
    setSubmitted(false);
    setError(null);
    setReloadedNotice(conflict);
    setConflict(false);
  }

  const activeExisting = existingSteps.filter((s) => !s.removed);
  const trimmedNewSteps = newSteps.map((s) => s.trim()).filter(Boolean);
  const totalRemainingSteps = isEdit ? activeExisting.length + trimmedNewSteps.length : trimmedNewSteps.length;
  const hasEmptyExisting = isEdit && activeExisting.some((s) => !s.text.trim());
  const dueDateInvalid =
    canManageTasks && dueDateLima.trim() !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(dueDateLima.trim());

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setReloadedNotice(false);
    setError(null);

    if (!title.trim()) return setError('El título del pendiente es obligatorio.');
    if (!isEdit && !targetEmployeeId) return setError('Selecciona la persona responsable del pendiente.');
    if (dueDateInvalid) return setError('La fecha límite no es válida: usa el formato AAAA-MM-DD.');
    if (totalRemainingSteps === 0) return setError('Todo pendiente debe tener al menos un paso en su checklist.');
    if (hasEmptyExisting) return setError('El texto de cada paso del checklist es obligatorio.');

    setBusy(true);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible');
      const idToken = await user.getIdToken();

      if (!isEdit) {
        const created = await createEmployeeTask(idToken, targetEmployeeId, {
          ...scope,
          title: title.trim(),
          steps: trimmedNewSteps,
          ...(canManageTasks && dueDateLima.trim() ? { dueDateLima: dueDateLima.trim() } : {}),
        });
        onSaved(created);
        return;
      }

      const stepsToRemove = existingSteps.filter((s) => s.removed).map((s) => s.id);
      const stepsToUpdate = activeExisting
        .filter((s) => {
          const orig = task.steps.find((o) => o.id === s.id);
          return orig && (orig.text !== s.text.trim() || orig.isDone !== s.isDone);
        })
        .map((s) => ({ id: s.id, text: s.text.trim(), isDone: s.isDone }));

      const payload: UpdateEmployeeTaskInput = {
        ...scope,
        title: title.trim(),
        dueDateLima: dueDateLima.trim() ? dueDateLima.trim() : null,
        ...(trimmedNewSteps.length > 0 ? { stepsToAdd: trimmedNewSteps } : {}),
        ...(stepsToRemove.length > 0 ? { stepsToRemove } : {}),
        ...(stepsToUpdate.length > 0 ? { stepsToUpdate } : {}),
      };

      const updated = await updateEmployeeTask(idToken, task.id, payload, baseVersion);
      onSaved(updated);
    } catch (err) {
      if (isVersionConflict(err)) {
        setConflict(true);
        setError(describeHrError(err, 'Este pendiente cambió mientras lo editabas. Recargamos los datos actuales.'));
        await onReload().catch(() => undefined);
      } else {
        setError(describeHrError(err, 'No pudimos guardar el pendiente. Intenta de nuevo.'));
      }
      setBusy(false);
    }
  }

  return (
    <HrDialog
      titleId="task-form-dialog-title"
      title={isEdit ? 'Editar pendiente' : 'Nuevo pendiente'}
      description={
        isEdit
          ? 'Actualiza el título, la fecha límite o los pasos del checklist.'
          : 'Registra un pendiente con al menos un paso en su checklist.'
      }
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      {conflict && (
        <div className={styles.error} role="alert" data-testid="task-version-conflict">
          <p>Este pendiente fue modificado por otra persona mientras lo editabas. Recargamos los datos actuales.</p>
          <button type="button" className={styles.secondaryButton} onClick={() => void onReload()} disabled={busy}>
            Recargar pendiente
          </button>
        </div>
      )}
      {reloadedNotice && (
        <p className={styles.description} role="status" data-testid="task-reloaded-notice">
          Cargamos la versión actual del pendiente. Revisa los datos y vuelve a aplicar tus cambios.
        </p>
      )}
      <form onSubmit={(e) => void handleSubmit(e)} noValidate aria-label={isEdit ? 'Editar pendiente' : 'Nuevo pendiente'}>
        {!isEdit && canManageTasks && employees && employees.length > 0 && (
          <div className={styles.field}>
            <label htmlFor="task-employee">Responsable</label>
            <select
              id="task-employee"
              className={styles.inputLine}
              value={targetEmployeeId}
              onChange={(e) => setTargetEmployeeId(e.target.value)}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor="task-title">Título del pendiente</label>
          <input
            id="task-title"
            className={styles.inputLine}
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={submitted && !title.trim()}
            required
          />
        </div>

        {canManageTasks && (
          <div className={styles.field}>
            <label htmlFor="task-due-date">Fecha límite (opcional)</label>
            <div className={taskStyles.stepEditorRow}>
              <input
                id="task-due-date"
                type="date"
                className={`${styles.inputLine} ${taskStyles.stepEditorInput}`}
                value={dueDateLima}
                onChange={(e) => setDueDateLima(e.target.value)}
                aria-invalid={submitted && dueDateInvalid}
              />
              {dueDateLima && (
                <button type="button" className={styles.secondaryButton} onClick={() => setDueDateLima('')}>
                  Quitar fecha
                </button>
              )}
            </div>
          </div>
        )}

        <TaskStepsFieldset
          isEdit={isEdit}
          activeExisting={activeExisting}
          setExistingSteps={setExistingSteps}
          newSteps={newSteps}
          setNewSteps={setNewSteps}
        />

        {error && (
          <p className={styles.error} role="alert" data-testid="task-form-error">
            {error}
          </p>
        )}

        <div className={styles.actions}>
          <button type="button" className={styles.secondaryButton} onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className={styles.primaryButton} disabled={busy} data-testid="save-task-btn">
            {busy ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Crear pendiente'}
          </button>
        </div>
      </form>
    </HrDialog>
  );
}
