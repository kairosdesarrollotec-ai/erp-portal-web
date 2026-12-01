import { useNavigate } from 'react-router-dom';
import { ActorStamp } from '../shared/actors/ActorStamp';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { RotateCcw } from 'lucide-react';
import type { ReturnAlertItem } from './returns-client';
import { ResponsibleFilter } from '../shared/actors/ResponsibleFilter';
import { useReturnsList } from './useReturnsList';
import { RETURN_STATUS_LABELS, returnPathForStatus, isReturnFinal, type ReturnStatus } from './return-status';
import { urgencyFor } from '../shared/urgency';
import { UrgencyBadge } from '../shared/UrgencyBadge';
import { ActiveRentalsPanel } from './ActiveRentalsPanel';
import { useReturnPermissions } from './return-permissions';
import { useReturnReminders } from './useReturnReminders';
import { useReturnAlerts } from './useReturnAlerts';
import { ReturnRemindersPanel } from './ReturnRemindersPanel';
import { ReturnAlertsInbox } from './ReturnAlertBanners';
import { AppHeader } from '../shared/AppHeader';
import { Button, LoadingState, EmptyState } from '../../design-system';
import styles from './ReturnsListScreen.module.css';
import { latenessChargeBadge, latenessLabel } from './return-lateness';
import { formatLimaDateTime } from '../shared/lima-time';

const FILTER_OPTIONS: { value: ReturnStatus | ''; label: string }[] = [
  { value: '', label: 'Todos los estados' },
  { value: 'PROGRAMADA', label: 'Programada' },
  { value: 'RECEPCION_PROVISIONAL', label: 'Recepción' },
  { value: 'INSPECCION', label: 'En inspección' },
  { value: 'SIN_DANOS', label: 'Sin daños' },
  { value: 'CON_DANOS', label: 'Con daños' },
  { value: 'CIERRE_FINANCIERO', label: 'Financiero' },
  { value: 'CERRADA', label: 'Cerrada' },
];

/**
 * DEV-01 - Bandeja de Devoluciones. Fuente: PANTALLAS-V3-B-DEVOLUCION.md.
 * Tabla (desktop) / tarjetas (movil, via CSS) con Cliente, Vehiculo, Etapa
 * (badge) y Fecha programada; filtros conservados en sesion. El boton
 * "Continuar" retoma el expediente en la pantalla que corresponde a su estado.
 *
 * Prototipo(s) aprobado(s): PROTO-DEV-01-BANDEJA.
 */
export function ReturnsListScreen() {
  const canViewActors = useCanViewActors();
  const { state, returns, activeRentals, context, reload, statusFilter, setStatusFilter, createdBy, setCreatedBy, responsibleOptions, hasMore, loadingMore, loadMore } =
    useReturnsList();
  const navigate = useNavigate();
  const { can } = useReturnPermissions();

  const scope = context ? { companyId: context.companyId, branchId: context.branchId } : null;
  const reminders = useReturnReminders(scope, can('READ'));
  const alertsInbox = useReturnAlerts(scope, can('READ'));

  function openAlert(alert: ReturnAlertItem) {
    // La garantia por liberar se resuelve en DEV-09; el cobro por paralizacion, en el dano tecnico (DEV-08).
    const path = alert.type === 'WARRANTY_RELEASE' ? 'garantia' : 'dano/tecnico';
    navigate(`/devoluciones/${alert.returnId}/${path}`, { state: context ?? undefined });
  }

  function openReturn(item: (typeof returns)[number]) {
    navigate(returnPathForStatus(item.id, item.rentalId, item.status), { state: context ?? undefined });
  }

  const rentalIdsWithReturn = new Set(returns.filter((r) => r.status !== 'CANCELADA').map((r) => r.rentalId));

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Devoluciones" />

      <div className={styles.content}>
        <ReturnAlertsInbox alerts={alertsInbox.alerts} onOpen={openAlert} />
        {alertsInbox.loadError && (
          <p className={styles.statusText} role="alert">
            No pudimos cargar las alertas operativas. La bandeja sigue disponible.
          </p>
        )}
        <ReturnRemindersPanel
          items={reminders.items}
          loading={reminders.loading}
          loadError={reminders.loadError}
          busyId={reminders.busyId}
          actionError={reminders.actionError}
          canRegister={can('CREATE')}
          onRegister={reminders.register}
        />

        <div className={styles.toolbar}>
          <label htmlFor="returns-status-filter">Estado</label>
          <select
            id="returns-status-filter"
            className={styles.select}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as ReturnStatus | '')}
          >
            {FILTER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ResponsibleFilter className={styles.select} value={createdBy} options={responsibleOptions} onChange={setCreatedBy} />
        </div>

        {state === 'LOADING' && <LoadingState message="Cargando devoluciones…" />}

        {state === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText} role="alert">
            No pudimos cargar la bandeja de devoluciones. Intenta de nuevo en unos segundos.
          </p>
        )}

        {state === 'EMPTY' && (
          <EmptyState
            icon={<RotateCcw size={28} />}
            title="Sin devoluciones"
            description="Todavía no hay devoluciones registradas."
          />
        )}

        {state === 'READY' && (
          <>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Cliente</th>
                    <th scope="col">Vehículo</th>
                    <th scope="col">Etapa</th>
                    <th scope="col">Fecha programada</th>
                    {canViewActors && <th scope="col">Registrado por</th>}
                    <th scope="col"><span className={styles.srOnly}>Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {returns.map((item) => {
                    const urgency = urgencyFor(item.scheduledAt, !isReturnFinal(item.status));
                    return (
                    <tr key={item.id} className={styles.row} data-urgency={urgency ?? undefined} onClick={() => openReturn(item)}>
                      <td data-label="Cliente">{item.customerName ?? '—'}</td>
                      <td data-label="Vehículo">{item.vehiclePlate ?? '—'}</td>
                      <td data-label="Etapa">
                        <span className={`${styles.badge} ${styles[`badge_${item.status}`] ?? ''}`}>
                          {RETURN_STATUS_LABELS[item.status]}
                        </span>
                        {latenessLabel(item.lateness) && (
                          <span className={`${styles.badge} ${styles.badge_alert}`} data-testid="lateness-badge">
                            {latenessLabel(item.lateness)}
                          </span>
                        )}
                        {latenessChargeBadge(item.latenessCharge) && (
                          <span className={`${styles.badge} ${styles.badge_alert}`} data-testid="lateness-charge-badge">
                            {latenessChargeBadge(item.latenessCharge)}
                          </span>
                        )}
                        {item.alerts?.warrantyRelease && (
                          <span className={`${styles.badge} ${styles.badge_alert}`}>
                            {item.alerts.warrantyRelease.level === 'OVERDUE' ? 'Garantía vencida' : 'Garantía por liberar'}
                          </span>
                        )}
                        {item.alerts?.immobilization && (
                          <span className={`${styles.badge} ${styles.badge_alert}`}>Inmovilización &gt; 24 h</span>
                        )}
                      </td>
                      <td data-label="Fecha programada">
                        {formatLimaDateTime(item.scheduledAt)}
                        <UrgencyBadge level={urgency} />
                      </td>
                      {canViewActors && (
                        <td data-label="Registrado por">
                          <ActorStamp name={item.createdByName} at={item.createdAt} />
                        </td>
                      )}
                      <td>
                        <Button
                          variant="primary"
                          onClick={(event) => {
                            event.stopPropagation();
                            openReturn(item);
                          }}
                        >
                          {item.status === 'CERRADA' || item.status === 'CANCELADA' ? 'Ver expediente' : 'Continuar'}
                        </Button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {hasMore && (
              <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void loadMore()}
                  loading={loadingMore}
                  disabled={loadingMore}
                >
                  Cargar más
                </Button>
              </div>
            )}
          </>
        )}

        <ActiveRentalsPanel
          rentals={activeRentals}
          context={context}
          canCreate={can('CREATE')}
          canReceive={can('RECEIVE_PROVISIONAL')}
          rentalIdsWithReturn={rentalIdsWithReturn}
          onScheduled={() => void reload()}
        />
      </div>
    </main>
  );
}
