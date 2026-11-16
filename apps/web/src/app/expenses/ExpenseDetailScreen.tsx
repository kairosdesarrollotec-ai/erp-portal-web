import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { AppHeader } from '../shared/AppHeader';
import { Button, EmptyState, LoadingState } from '../../design-system';
import { formatLimaDate } from '../shared/lima-time';
import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import { useExpensePermissions } from './expense-permissions';
import { useExpenseDetail } from './useExpenseDetail';
import { PAYMENT_METHOD_LABELS, formatPen } from './expense-domain';
import { ExpenseStatusBadge } from './ExpenseStatusBadge';
import { ExpenseEditForm } from './ExpenseEditForm';
import { ExpenseHistory } from './ExpenseHistory';
import { VoidExpenseDialog } from './VoidExpenseDialog';
import styles from './ExpenseDetailScreen.module.css';

/**
 * GAS-03 - Detalle de gasto (/gastos/:id). EXPENSE.READ para ver datos y comprobante (BR-GAS-011);
 * EXPENSE.CREATE corrige datos menores; EXPENSE.VOID anula con motivo. Monto, fecha, categoría y vehículo no se editan.
 */
export function ExpenseDetailScreen() {
  const navigate = useNavigate();
  const { canRead, canCreate, canVoid } = useExpensePermissions();
  const { context } = useWorkContextForIncidents();
  const detail = useExpenseDetail(canRead);
  const [editing, setEditing] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { expense } = detail;

  const back = () => navigate('/gastos', { state: context ?? undefined });
  const active = expense?.status === 'ACTIVE';

  async function save(input: Parameters<typeof detail.save>[0]) {
    if (await detail.save(input)) {
      setEditing(false);
      setNotice('Datos del gasto corregidos.');
    }
  }

  async function confirmVoid(reason: string) {
    if (await detail.voidIt(reason)) {
      setVoiding(false);
      setNotice('Gasto anulado. Sigue visible, pero ya no suma en los totales.');
    }
  }

  function body() {
    if (!canRead) return <EmptyState title="Acceso restringido" description="Necesitas el permiso EXPENSE.READ para ver este gasto." />;
    if (detail.state === 'LOADING') return <LoadingState message="Cargando gasto…" />;
    if (detail.state === 'FORBIDDEN') return <EmptyState title="Acceso restringido" description="No tienes permiso para ver este gasto en tu empresa y sede." />;
    if (detail.state === 'NOT_FOUND') return <EmptyState title="Gasto no encontrado" description="No existe en tu empresa y sede." action={<Button type="button" variant="secondary" size="sm" onClick={back}>Volver a Gastos</Button>} />;
    if (!expense) {
      return (
        <div role="alert">
          <p className={styles.status}>No pudimos cargar el gasto.</p>
          <Button type="button" variant="secondary" size="sm" onClick={detail.reload}>Reintentar</Button>
        </div>
      );
    }
    const voucherIsImage = expense.voucherFileType?.startsWith('image/');
    return (
      <>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{expense.description}</h1>
          <ExpenseStatusBadge status={expense.status} />
        </div>
        {notice && <p className={styles.notice} role="status">{notice}</p>}
        {!active && (
          <p className={styles.voidedBanner} role="status">
            Este gasto está anulado y no suma en los totales{expense.voidReason ? `. Motivo: ${expense.voidReason}` : ''}.
          </p>
        )}

        <section className={styles.card} aria-labelledby="expense-data-title">
          <h2 id="expense-data-title" className={styles.cardTitle}>Datos del gasto</h2>
          <dl className={styles.grid}>
            <div><dt>Monto</dt><dd className={!active ? styles.struck : undefined}>{formatPen(expense.amount)}</dd></div>
            <div><dt>Fecha</dt><dd>{formatLimaDate(expense.expenseDate)}</dd></div>
            <div><dt>Categoría</dt><dd>{expense.category?.name ?? '—'}</dd></div>
            <div><dt>Vehículo</dt><dd>{expense.vehiclePlate ?? '—'}</dd></div>
            <div><dt>Proveedor</dt><dd>{expense.provider || '—'}</dd></div>
            <div><dt>Medio de pago</dt><dd>{expense.paymentMethod ? PAYMENT_METHOD_LABELS[expense.paymentMethod] : '—'}</dd></div>
            <div><dt>Número de operación</dt><dd>{expense.operationNumber || '—'}</dd></div>
          </dl>
          {active && canCreate && !editing && (
            <div className={styles.cardActions}>
              <Button type="button" variant="secondary" size="sm" onClick={() => { setNotice(null); detail.clearActionError(); setEditing(true); }}>Corregir datos</Button>
              <p className={styles.hint}>Monto, fecha, categoría y vehículo no se editan: para corregirlos, anula el gasto y regístralo de nuevo.</p>
            </div>
          )}
          {editing && <ExpenseEditForm expense={expense} busy={detail.busy} error={detail.actionError} onSave={(input) => void save(input)} onCancel={() => setEditing(false)} />}
        </section>

        <section className={styles.card} aria-labelledby="expense-voucher-title">
          <h2 id="expense-voucher-title" className={styles.cardTitle}>Comprobante</h2>
          {voucherIsImage && <img className={styles.voucherImage} src={expense.voucherUrl} alt={`Comprobante del gasto ${expense.description}`} />}
          <a className={styles.link} href={expense.voucherUrl} target="_blank" rel="noopener noreferrer">Ver comprobante</a>
        </section>

        <ExpenseHistory expense={expense} />

        {active && canVoid && (
          <div className={styles.dangerZone}>
            <Button type="button" variant="danger" onClick={() => { setNotice(null); detail.clearActionError(); setVoiding(true); }}>Anular gasto</Button>
          </div>
        )}
        {voiding && <VoidExpenseDialog busy={detail.busy} error={detail.actionError} onConfirm={(reason) => void confirmVoid(reason)} onCancel={() => setVoiding(false)} />}
      </>
    );
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Detalle de gasto" />
      <div className={styles.content}>
        <Button type="button" variant="ghost" size="sm" onClick={back} aria-label="Volver a la bandeja de gastos">
          <ChevronLeft size={14} aria-hidden="true" />
          Volver a Gastos
        </Button>
        {body()}
      </div>
    </main>
  );
}
