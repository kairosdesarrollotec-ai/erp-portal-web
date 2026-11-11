import { useState, type FormEvent } from 'react';
import { Button, Input } from '../../design-system';
import { CATEGORY_GROUPS, CATEGORY_GROUP_LABELS, suggestCategoryCode, validateCategoryName, type ExpenseCategoryGroup } from './expense-domain';
import type { ExpenseCategory } from './expenses-client';
import { ExpenseDialog } from './ExpenseDialog';
import styles from './ExpenseDialog.module.css';

export interface CategoryFormResult {
  name: string;
  code: string;
  group: ExpenseCategoryGroup;
  requiresVehicle: boolean;
}

interface Props {
  /** Si viene, el diálogo renombra esa categoría (solo cambia el nombre); si no, crea una nueva. */
  category?: ExpenseCategory;
  busy: boolean;
  error: string | null;
  onConfirm: (result: CategoryFormResult) => void;
  onCancel: () => void;
}

/** GAS-04 - alta o renombrado de categoría (EXPENSE.MANAGE_CATEGORIES). */
export function CategoryDialog({ category, busy, error, onConfirm, onCancel }: Props) {
  const renaming = Boolean(category);
  const [name, setName] = useState(category?.name ?? '');
  const [code, setCode] = useState(category?.code ?? '');
  const [codeTouched, setCodeTouched] = useState(false);
  const [group, setGroup] = useState<ExpenseCategoryGroup>(category?.group ?? 'OTROS');
  const [requiresVehicle, setRequiresVehicle] = useState(category?.requiresVehicle ?? false);
  const [touched, setTouched] = useState(false);
  const nameError = validateCategoryName(name);
  const codeError = !renaming && !code.trim() ? 'El código es obligatorio.' : null;

  function changeName(value: string) {
    setName(value);
    if (!renaming && !codeTouched) setCode(suggestCategoryCode(value));
  }

  function changeGroup(value: ExpenseCategoryGroup) {
    setGroup(value);
    if (value === 'MANTENIMIENTO_VEHICULO') setRequiresVehicle(true);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (nameError || codeError || busy) return;
    onConfirm({ name: name.trim(), code: code.trim(), group, requiresVehicle });
  }

  return (
    <ExpenseDialog titleId="category-dialog-title" title={renaming ? 'Renombrar categoría' : 'Nueva categoría'} onClose={onCancel}>
      <form onSubmit={submit} noValidate>
        <Input label="Nombre" required value={name} error={touched ? nameError ?? undefined : undefined} onChange={(e) => changeName(e.target.value)} />
        {!renaming && (
          <>
            <Input label="Código" required value={code} hint="Identificador único en la empresa." error={touched ? codeError ?? undefined : undefined} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase()); }} />
            <div className={styles.field}>
              <label htmlFor="category-group">Grupo</label>
              <select id="category-group" className={styles.select} value={group} onChange={(e) => changeGroup(e.target.value as ExpenseCategoryGroup)}>
                {CATEGORY_GROUPS.map((g) => (
                  <option key={g} value={g}>{CATEGORY_GROUP_LABELS[g]}</option>
                ))}
              </select>
            </div>
            <label className={styles.field}>
              <span>
                <input type="checkbox" checked={requiresVehicle} disabled={group === 'MANTENIMIENTO_VEHICULO'} onChange={(e) => setRequiresVehicle(e.target.checked)} /> Exige elegir el vehículo
              </span>
            </label>
          </>
        )}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="primary" disabled={busy} loading={busy}>{renaming ? 'Guardar nombre' : 'Crear categoría'}</Button>
        </div>
      </form>
    </ExpenseDialog>
  );
}
