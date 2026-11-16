import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Plus, Tags } from 'lucide-react';
import { AppHeader } from '../shared/AppHeader';
import { Button, EmptyState, LoadingState, StatusBadge } from '../../design-system';
import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import { useExpensePermissions } from './expense-permissions';
import { useExpenseCategoriesQuery } from './expense-queries';
import { useCategoryMutations } from './useCategoryMutations';
import { CategoryDialog } from './CategoryDialog';
import { CATEGORY_GROUP_LABELS } from './expense-domain';
import type { ExpenseCategory } from './expenses-client';
import styles from './ExpenseCategoriesScreen.module.css';

/**
 * GAS-04 - Categorías de gasto (/gastos/categorias). Lectura con EXPENSE.READ; alta, renombrar y
 * activar/desactivar solo con EXPENSE.MANAGE_CATEGORIES. Desactivar no borra: los gastos anteriores siguen visibles.
 */
export function ExpenseCategoriesScreen() {
  const navigate = useNavigate();
  const { canRead, canManageCategories } = useExpensePermissions();
  const { context } = useWorkContextForIncidents();
  const categories = useExpenseCategoriesQuery(context?.companyId, undefined, canRead || canManageCategories);
  const mutations = useCategoryMutations(context?.companyId);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ExpenseCategory | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function closeDialogs() {
    setCreating(false);
    setRenaming(null);
    mutations.clearError();
  }

  async function toggle(category: ExpenseCategory) {
    setNotice(null);
    const next = !category.active;
    if (await mutations.setActive(category.id, next)) {
      setNotice(next ? `Categoría «${category.name}» activada.` : `Categoría «${category.name}» desactivada: ya no se puede elegir en gastos nuevos y los gastos anteriores siguen visibles.`);
    }
  }

  const items = categories.data ?? [];

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Categorías de gasto" />
      <div className={styles.content}>
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/gastos', { state: context ?? undefined })} aria-label="Volver a la bandeja de gastos">
          <ChevronLeft size={14} aria-hidden="true" />
          Volver a Gastos
        </Button>
        <div className={styles.header}>
          <h1 className={styles.title}>Categorías de gasto</h1>
          {canManageCategories && (
            <Button type="button" variant="primary" onClick={() => { setNotice(null); setCreating(true); }}>
              <Plus size={16} aria-hidden="true" />
              Nueva categoría
            </Button>
          )}
        </div>

        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {mutations.error && !creating && !renaming && <p className={styles.error} role="alert">{mutations.error}</p>}

        {categories.isLoading && <LoadingState message="Cargando categorías…" />}
        {categories.isError && (
          <div role="alert">
            <p className={styles.status}>No pudimos cargar las categorías.</p>
            <Button type="button" variant="secondary" size="sm" onClick={() => void categories.refetch()}>Reintentar</Button>
          </div>
        )}
        {categories.data && items.length === 0 && (
          <EmptyState icon={<Tags size={28} />} title="Sin categorías" description="Todavía no hay categorías de gasto en esta empresa." />
        )}
        {items.length > 0 && (
          <div className={styles.tableWrapper}>
            <table className={styles.table} aria-label="Listado de categorías de gasto">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Grupo</th>
                  <th scope="col">Vehículo</th>
                  <th scope="col">Estado</th>
                  {canManageCategories && <th scope="col"><span className={styles.srOnly}>Acciones</span></th>}
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} className={c.active ? undefined : styles.rowInactive}>
                    <td data-label="Nombre">{c.name}</td>
                    <td data-label="Grupo">{CATEGORY_GROUP_LABELS[c.group]}</td>
                    <td data-label="Vehículo">{c.requiresVehicle ? 'Obligatorio' : 'Opcional'}</td>
                    <td data-label="Estado"><StatusBadge status={c.active ? 'success' : 'neutral'} label={c.active ? 'Activa' : 'Inactiva'} /></td>
                    {canManageCategories && (
                      <td data-label="Acciones" className={styles.actions}>
                        <Button type="button" variant="secondary" size="sm" aria-label={`Renombrar categoría ${c.name}`} onClick={() => { setNotice(null); setRenaming(c); }}>Renombrar</Button>
                        <Button type="button" variant="secondary" size="sm" disabled={mutations.busy} aria-label={`${c.active ? 'Desactivar' : 'Activar'} categoría ${c.name}`} onClick={() => void toggle(c)}>
                          {c.active ? 'Desactivar' : 'Activar'}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {creating && (
        <CategoryDialog
          busy={mutations.busy}
          error={mutations.error}
          onCancel={closeDialogs}
          onConfirm={async (input) => {
            if (await mutations.create(input)) {
              closeDialogs();
              setNotice(`Categoría «${input.name}» creada.`);
            }
          }}
        />
      )}
      {renaming && (
        <CategoryDialog
          category={renaming}
          busy={mutations.busy}
          error={mutations.error}
          onCancel={closeDialogs}
          onConfirm={async (input) => {
            if (await mutations.rename(renaming.id, input.name)) {
              closeDialogs();
              setNotice('Categoría renombrada.');
            }
          }}
        />
      )}
    </main>
  );
}
