import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader } from '../shared/AppHeader';
import { EmptyState, LoadingState, Button } from '../../design-system';
import { limaToday } from '../shared/lima-time';
import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import { useExpensePermissions } from './expense-permissions';
import { useExpenseCategoriesQuery } from './expense-queries';
import { useVehicleOptions } from './useVehicleOptions';
import { useCreateExpense } from './useCreateExpense';
import { categoryRequiresVehicle } from './expense-domain';
import { validateExpenseForm, type ExpenseFormErrors, type ExpenseFormValues } from './expense-form-validation';
import { ExpenseForm } from './ExpenseForm';
import styles from './NewExpenseScreen.module.css';

function initialValues(): ExpenseFormValues {
  return { categoryId: '', amount: '', expenseDate: limaToday(), description: '', provider: '', paymentMethod: '', operationNumber: '', vehicleId: '', voucher: null };
}

/**
 * GAS-02 - Registrar gasto (/gastos/nuevo). EXPENSE.CREATE. Categoría -> si exige vehículo (grupo Mantenimiento)
 * el selector aparece y es obligatorio (BR-GAS-005). Solo se ofrecen categorías activas (BR-GAS-008).
 */
export function NewExpenseScreen() {
  const navigate = useNavigate();
  const { canCreate } = useExpensePermissions();
  const { context, loading } = useWorkContextForIncidents();
  const categories = useExpenseCategoriesQuery(context?.companyId, true, canCreate);
  const vehicles = useVehicleOptions(context, canCreate);
  const create = useCreateExpense(context);

  const [values, setValues] = useState<ExpenseFormValues>(initialValues);
  const [errors, setErrors] = useState<ExpenseFormErrors>({});
  const [attempted, setAttempted] = useState(false);

  const selected = useMemo(() => categories.data?.find((c) => c.id === values.categoryId), [categories.data, values.categoryId]);
  const showVehicle = categoryRequiresVehicle(selected);

  function change<K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) {
    const next = { ...values, [key]: value };
    if (key === 'categoryId') {
      const category = categories.data?.find((c) => c.id === value);
      if (!categoryRequiresVehicle(category)) next.vehicleId = '';
    }
    if (key === 'voucher') create.resetVoucher();
    setValues(next);
    if (attempted) setErrors(validateExpenseForm(next, key === 'categoryId' ? categories.data?.find((c) => c.id === value) : selected));
  }

  async function submit() {
    setAttempted(true);
    const found = validateExpenseForm(values, selected);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const created = await create.submit(values);
    if (created) navigate(`/gastos/${created.id}`, { state: context ?? undefined });
  }

  if (!canCreate) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Registrar gasto" />
        <div className={styles.content}>
          <EmptyState title="Acceso restringido" description="Necesitas el permiso EXPENSE.CREATE para registrar gastos." />
        </div>
      </main>
    );
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Registrar gasto" />
      <div className={styles.content}>
        <h1 className={styles.title}>Registrar gasto</h1>
        {context && <p className={styles.subtitle}>{context.companyName} · {context.branchName} · Moneda: soles (PEN)</p>}
        {(loading || categories.isLoading) && <LoadingState message="Cargando categorías…" />}
        {categories.isError && (
          <div role="alert">
            <p className={styles.status}>No pudimos cargar las categorías de gasto.</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void categories.refetch()}>Reintentar</Button>
          </div>
        )}
        {categories.data && (
          <ExpenseForm
            values={values}
            errors={errors}
            categories={categories.data}
            vehicles={vehicles.data ?? []}
            showVehicle={showVehicle}
            phase={create.phase}
            formError={create.error}
            voucherError={create.voucherError}
            onChange={change}
            onSubmit={() => void submit()}
            onCancel={() => navigate('/gastos', { state: context ?? undefined })}
          />
        )}
      </div>
    </main>
  );
}
