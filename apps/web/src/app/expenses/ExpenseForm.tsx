import type { FormEvent } from 'react';
import { Button, Input } from '../../design-system';
import {
  CATEGORY_GROUP_LABELS,
  DESCRIPTION_MAX,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  VOUCHER_ACCEPT,
  type ExpensePaymentMethod,
} from './expense-domain';
import type { ExpenseFormErrors, ExpenseFormValues } from './expense-form-validation';
import type { ExpenseCategory } from './expenses-client';
import type { VehicleOption } from './useVehicleOptions';
import type { SubmitPhase } from './useCreateExpense';
import { limaToday } from '../shared/lima-time';
import { UploadHint } from '../shared/UploadHint';
import styles from './ExpenseForm.module.css';

interface Props {
  values: ExpenseFormValues;
  errors: ExpenseFormErrors;
  categories: readonly ExpenseCategory[];
  vehicles: readonly VehicleOption[];
  /** El selector de vehículo aparece (y es obligatorio) solo si la categoría elegida lo exige. */
  showVehicle: boolean;
  phase: SubmitPhase;
  formError: string | null;
  voucherError: string | null;
  onChange: <K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

const PHASE_LABELS: Record<SubmitPhase, string> = { idle: 'Registrar gasto', uploading: 'Subiendo comprobante…', saving: 'Guardando gasto…' };

/** GAS-02 - formulario de registro de gasto con comprobante obligatorio. Moneda fija: soles (PEN). */
export function ExpenseForm({ values, errors, categories, vehicles, showVehicle, phase, formError, voucherError, onChange, onSubmit, onCancel }: Props) {
  const busy = phase !== 'idle';
  const groups = Array.from(new Set(categories.map((c) => c.group)));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!busy) onSubmit();
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate aria-label="Registrar gasto">
      <div className={styles.field}>
        <label htmlFor="expense-category">Categoría</label>
        <select id="expense-category" className={styles.control} value={values.categoryId} aria-required="true" aria-invalid={Boolean(errors.categoryId)} onChange={(e) => onChange('categoryId', e.target.value)}>
          <option value="">Selecciona una categoría</option>
          {groups.map((group) => (
            <optgroup key={group} label={CATEGORY_GROUP_LABELS[group]}>
              {categories.filter((c) => c.group === group).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
        {errors.categoryId && <p className={styles.error} role="alert">{errors.categoryId}</p>}
      </div>

      {showVehicle && (
        <div className={styles.field}>
          <label htmlFor="expense-vehicle">Vehículo</label>
          <select id="expense-vehicle" className={styles.control} value={values.vehicleId} aria-required="true" aria-invalid={Boolean(errors.vehicleId)} onChange={(e) => onChange('vehicleId', e.target.value)}>
            <option value="">Selecciona el vehículo</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>{v.label}</option>
            ))}
          </select>
          {errors.vehicleId && <p className={styles.error} role="alert">{errors.vehicleId}</p>}
        </div>
      )}

      <div className={styles.row}>
        <Input label="Monto (S/)" required inputMode="decimal" placeholder="0.00" value={values.amount} error={errors.amount} onChange={(e) => onChange('amount', e.target.value)} />
        <Input label="Fecha del gasto" required type="date" max={limaToday()} value={values.expenseDate} error={errors.expenseDate} onChange={(e) => onChange('expenseDate', e.target.value)} />
      </div>

      <div className={styles.field}>
        <label htmlFor="expense-description">Descripción</label>
        <textarea id="expense-description" className={`${styles.control} ${styles.textarea}`} value={values.description} maxLength={DESCRIPTION_MAX} aria-required="true" aria-invalid={Boolean(errors.description)} onChange={(e) => onChange('description', e.target.value)} />
        <p className={styles.hint}>Entre 5 y 500 caracteres.</p>
        {errors.description && <p className={styles.error} role="alert">{errors.description}</p>}
      </div>

      <div className={styles.row}>
        <Input label="Proveedor (opcional)" value={values.provider} onChange={(e) => onChange('provider', e.target.value)} />
        <div className={styles.field}>
          <label htmlFor="expense-payment">Medio de pago (opcional)</label>
          <select id="expense-payment" className={styles.control} value={values.paymentMethod} onChange={(e) => onChange('paymentMethod', e.target.value as ExpensePaymentMethod | '')}>
            <option value="">Sin indicar</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>
            ))}
          </select>
        </div>
      </div>

      <Input label="Número de operación (opcional)" value={values.operationNumber} onChange={(e) => onChange('operationNumber', e.target.value)} />

      <div className={styles.field}>
        <label htmlFor="expense-voucher">Comprobante</label>
        <input id="expense-voucher" type="file" className={styles.control} accept={VOUCHER_ACCEPT} aria-required="true" aria-invalid={Boolean(errors.voucher || voucherError)} onChange={(e) => onChange('voucher', e.target.files?.[0] ?? null)} />
        <p className={styles.hint}>
          <UploadHint category="EXPENSE_VOUCHER" /> · Imagen JPEG, PNG o PDF de hasta 12 MB. Es obligatorio.
        </p>
        {errors.voucher && <p className={styles.error} role="alert">{errors.voucher}</p>}
        {voucherError && <p className={styles.error} role="alert">{voucherError}</p>}
      </div>

      {formError && <p className={styles.error} role="alert">{formError}</p>}

      <div className={styles.actions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={busy} loading={busy}>
          {voucherError && !busy ? 'Reintentar subida' : PHASE_LABELS[phase]}
        </Button>
      </div>
    </form>
  );
}
