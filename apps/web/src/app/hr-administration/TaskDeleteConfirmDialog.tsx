import { useState } from 'react';
import { getFirebaseAuth } from '../providers/firebase';
import { HrDialog } from './HrDialog';
import { deleteEmployeeTask, type EmployeeTask, type HrScope } from './hr-client';
import { describeHrError, isVersionConflict } from './hr-errors';
import styles from './HrDialog.module.css';

interface TaskDeleteConfirmDialogProps {
  task: EmployeeTask;
  scope: HrScope;
  onReload: () => Promise<void>;
  onDeleted: (taskId: string) => void;
  onCancel: () => void;
}

export function TaskDeleteConfirmDialog({
  task,
  scope,
  onReload,
  onDeleted,
  onCancel,
}: TaskDeleteConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setBusy(true);
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible');
      const idToken = await user.getIdToken();
      await deleteEmployeeTask(idToken, task.id, scope, task.version);
      onDeleted(task.id);
    } catch (err) {
      if (isVersionConflict(err)) {
        setError(describeHrError(err, 'Este pendiente cambió mientras lo editabas. Recargamos los datos actuales.'));
        await onReload().catch(() => undefined);
      } else {
        setError(describeHrError(err, 'No pudimos eliminar el pendiente. Intenta de nuevo.'));
      }
      setBusy(false);
    }
  }

  return (
    <HrDialog
      titleId="delete-task-title"
      title="Eliminar pendiente"
      description={`¿Confirmas eliminar el pendiente «${task.title}»? Se borrarán todos sus pasos y ya no aparecerá en la lista. La eliminación quedará registrada en auditoría.`}
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <div className={styles.summary}>
        <p>
          <strong>Pendiente:</strong> {task.title}
        </p>
        <p>
          <strong>Avance actual:</strong> {task.progress}
        </p>
      </div>
      <p className={styles.consequence}>Esta acción no se puede deshacer.</p>
      {error && (
        <p className={styles.error} role="alert" data-testid="delete-task-error">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
        <button
          type="button"
          className={styles.dangerSolid}
          onClick={() => void handleConfirm()}
          disabled={busy}
          data-testid="confirm-delete-task-btn"
        >
          {busy ? 'Eliminando…' : 'Sí, eliminar pendiente'}
        </button>
      </div>
    </HrDialog>
  );
}
