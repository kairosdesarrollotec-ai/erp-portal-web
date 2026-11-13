import { useState, type FormEvent } from 'react';
import { Button } from '../../design-system';
import { VOID_REASON_MIN, validateVoidReason } from './expense-domain';
import { ExpenseDialog } from './ExpenseDialog';
import styles from './ExpenseDialog.module.css';

interface Props {
  busy: boolean;
  error: string | null;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

/** «Anular gasto»: el gasto no se borra; pasa a anulado con motivo auditado de al menos 5 caracteres (BR-GAS-006). */
export function VoidExpenseDialog({ busy, error, onConfirm, onCancel }: Props) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const invalid = validateVoidReason(reason);

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (invalid || busy) return;
    onConfirm(reason.trim());
  }

  return (
    <ExpenseDialog titleId="void-expense-title" title="Anular gasto" onClose={onCancel}>
      <form onSubmit={submit} noValidate>
        <div className={styles.field}>
          <label htmlFor="void-expense-reason">Motivo de la anulación</label>
          <textarea id="void-expense-reason" className={styles.input} value={reason} aria-required="true" aria-invalid={touched && Boolean(invalid)} onChange={(e) => setReason(e.target.value)} />
          <p className={styles.hint}>Mínimo {VOID_REASON_MIN} caracteres. El gasto seguirá visible, pero dejará de sumar en los totales.</p>
        </div>
        {touched && invalid && <p className={styles.error} role="alert">{invalid}</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="danger" disabled={busy} loading={busy}>Confirmar anulación</Button>
        </div>
      </form>
    </ExpenseDialog>
  );
}
