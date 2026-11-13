import { useState, type FormEvent } from 'react';
import { Button, Input } from '../../design-system';
import { DESCRIPTION_MAX, PAYMENT_METHODS, PAYMENT_METHOD_LABELS, validateDescription, type ExpensePaymentMethod } from './expense-domain';
import type { Expense, UpdateExpenseInput } from './expenses-client';
import styles from './ExpenseDetailScreen.module.css';

interface Props {
  expense: Expense;
  busy: boolean;
  error: string | null;
  onSave: (input: UpdateExpenseInput) => void;
  onCancel: () => void;
}

/** BR-GAS-007: solo descripción, proveedor, medio de pago y número de operación (monto, fecha, categoría y vehículo no se editan). */
export function ExpenseEditForm({ expense, busy, error, onSave, onCancel }: Props) {
  const [description, setDescription] = useState(expense.description);
  const [provider, setProvider] = useState(expense.provider ?? '');
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethod | ''>(expense.paymentMethod ?? '');
  const [operationNumber, setOperationNumber] = useState(expense.operationNumber ?? '');
  const [touched, setTouched] = useState(false);
  const invalid = validateDescription(description);

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (invalid || busy) return;
    onSave({
      description: description.trim(),
      provider: provider.trim() || null,
      paymentMethod: paymentMethod || null,
      operationNumber: operationNumber.trim() || null,
    });
  }

  return (
    <form className={styles.editForm} onSubmit={submit} noValidate aria-label="Corregir datos del gasto">
      <div className={styles.field}>
        <label htmlFor="edit-description">Descripción</label>
        <textarea id="edit-description" className={styles.control} value={description} maxLength={DESCRIPTION_MAX} aria-required="true" aria-invalid={touched && Boolean(invalid)} onChange={(e) => setDescription(e.target.value)} />
        {touched && invalid && <p className={styles.error} role="alert">{invalid}</p>}
      </div>
      <Input label="Proveedor" value={provider} onChange={(e) => setProvider(e.target.value)} />
      <div className={styles.field}>
        <label htmlFor="edit-payment">Medio de pago</label>
        <select id="edit-payment" className={styles.control} value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as ExpensePaymentMethod | '')}>
          <option value="">Sin indicar</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
          ))}
        </select>
      </div>
      <Input label="Número de operación" value={operationNumber} onChange={(e) => setOperationNumber(e.target.value)} />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.editActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={busy} loading={busy}>Guardar cambios</Button>
      </div>
    </form>
  );
}
