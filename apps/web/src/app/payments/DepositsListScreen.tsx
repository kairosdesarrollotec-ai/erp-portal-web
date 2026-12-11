import { useCallback, useEffect, useState } from 'react';
import { rentalDisplayCode } from "./rental-display-code";
import { useNavigate } from 'react-router-dom';
import { AppHeader } from '../shared/AppHeader';
import { getFirebaseAuth } from '../providers/firebase';
import { useWorkContextForPayments } from './useWorkContextForPayments';
import { usePaymentPermissions } from './payment-permissions';
import {
  DEPOSIT_STATUSES,
  DEPOSIT_STATUS_LABELS,
  formatCurrency,
  type DepositStatus,
} from './payment-domain';
import { getDepositsSummary, listDeposits, type DepositsSummary, type DepositSummary } from './payments-client';
import { DepositStatusBadge } from './DepositBadges';
import { PaymentMovementsTab } from './PaymentMovementsTab';
import { PendingChargesTab } from './PendingChargesTab';
import { LoadingState, Button } from '../../design-system';
import styles from './DepositsListScreen.module.css';
import { formatLimaDate } from '../shared/lima-time';

/**
 * PAG-01 — Bandeja de Garantías de Alquiler.
 * Fuente: BDD-PAG-001, SDD-PAG-001, payments.yaml v0.1.0, UX/UI §PAG-01.
 * Baseline visual: PROTO-PAG-01-BANDEJA-GARANTIAS-DESKTOP (APPROVED 2026-10-11).
 * Tabla desktop / tarjetas mobile (via CSS).
 * Resumen de tarjetas de estado derivado de los depósitos cargados (no endpoint dedicado).
 */

type ListState = 'LOADING' | 'READY' | 'EMPTY' | 'RECOVERABLE_ERROR';
type PaymentsViewTab = 'deposits' | 'movements' | 'pending-charges';

const PAGE_SIZE = 20;
const FILTER_KEY = 'kairos.pagos.garantias.filtros';

interface Filters {
  status: DepositStatus | '';
}
const EMPTY_FILTERS: Filters = { status: '' };

function loadFilters(): Filters {
  try {
    const raw = sessionStorage.getItem(FILTER_KEY);
    return raw ? { ...EMPTY_FILTERS, ...(JSON.parse(raw) as Partial<Filters>) } : EMPTY_FILTERS;
  } catch {
    return EMPTY_FILTERS;
  }
}

function saveFilters(f: Filters): void {
  try {
    sessionStorage.setItem(FILTER_KEY, JSON.stringify(f));
  } catch {
    // sessionStorage puede no estar disponible
  }
}

function formatDate(isoDate: string): string {
  return formatLimaDate(isoDate);
}

export function DepositsListScreen() {
  const { context, loading: contextLoading } = useWorkContextForPayments();
  const navigate = useNavigate();
  usePaymentPermissions(); // permisos listos; acciones futuras en PAG-01 requieren PAYMENT.READ_LIST

  const [activeTab, setActiveTab] = useState<PaymentsViewTab>('deposits');
  const [listState, setListState] = useState<ListState>('LOADING');
  const [deposits, setDeposits] = useState<DepositSummary[]>([]);
  const [serverSummary, setServerSummary] = useState<DepositsSummary | null>(null);
  const [filters, setFiltersState] = useState<Filters>(loadFilters);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const setFilter = useCallback(<K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFiltersState((prev) => {
      const next = { ...prev, [key]: value };
      saveFilters(next);
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    if (!context) return;
    setListState('LOADING');
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) {
        setListState('RECOVERABLE_ERROR');
        return;
      }
      const idToken = await user.getIdToken();
      const [result, summary] = await Promise.all([
        listDeposits(idToken, context.companyId, context.branchId, {
          status: filters.status || undefined,
          limit: PAGE_SIZE,
        }),
        getDepositsSummary(idToken, context.companyId, context.branchId),
      ]);
      setDeposits(result.data);
      setServerSummary(summary);
      setHasMore(result.hasMore);
      setListState(result.data.length === 0 ? 'EMPTY' : 'READY');
    } catch {
      setListState('RECOVERABLE_ERROR');
    }
  }, [context, filters]);

  const loadMore = useCallback(async () => {
    if (!context || deposits.length === 0) return;
    const last = deposits[deposits.length - 1];
    setLoadingMore(true);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) return;
      const idToken = await user.getIdToken();
      const result = await listDeposits(idToken, context.companyId, context.branchId, {
        status: filters.status || undefined,
        limit: PAGE_SIZE,
        cursor: { createdAt: last.createdAt, id: last.id },
      });
      setDeposits((prev) => [...prev, ...result.data]);
      setHasMore(result.hasMore);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [context, deposits, filters]);

  useEffect(() => {
    if (!contextLoading && context) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void reload();
    } else if (!contextLoading && !context) {
      queueMicrotask(() => setListState('RECOVERABLE_ERROR'));
    }
  }, [context, contextLoading, reload]);


  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Pagos y Garantías" />

      <div className={styles.content}>
        <div className={styles.pageHeader}>
          <h2 className={styles.pageTitle}>Pagos y Garantías</h2>
          <p className={styles.pageSubtitle}>Gestión de garantías, pagos recibidos y resolución financiera de alquileres</p>
        </div>

        <div className={styles.tabBar} role="tablist" aria-label="Vistas de Pagos y Garantías">
          <button
            type="button"
            role="tab"
            id="tab-deposits"
            aria-selected={activeTab === 'deposits'}
            aria-controls="panel-deposits"
            className={`${styles.tabButton} ${activeTab === 'deposits' ? styles.tabButtonActive : ''}`}
            onClick={() => setActiveTab('deposits')}
          >
            Garantías
          </button>
          <button
            type="button"
            role="tab"
            id="tab-movements"
            aria-selected={activeTab === 'movements'}
            aria-controls="panel-movements"
            className={`${styles.tabButton} ${activeTab === 'movements' ? styles.tabButtonActive : ''}`}
            onClick={() => setActiveTab('movements')}
          >
            Pagos recibidos
          </button>
          <button
            type="button"
            role="tab"
            id="tab-pending-charges"
            aria-selected={activeTab === 'pending-charges'}
            aria-controls="panel-pending-charges"
            className={`${styles.tabButton} ${activeTab === 'pending-charges' ? styles.tabButtonActive : ''}`}
            onClick={() => setActiveTab('pending-charges')}
          >
            Cargos pendientes
          </button>
        </div>

        {activeTab === 'movements' ? (
          <div id="panel-movements" role="tabpanel" aria-labelledby="tab-movements">
            <PaymentMovementsTab context={context} contextLoading={contextLoading} />
          </div>
        ) : activeTab === 'pending-charges' ? (
          <div id="panel-pending-charges" role="tabpanel" aria-labelledby="tab-pending-charges">
            <PendingChargesTab context={context} contextLoading={contextLoading} />
          </div>
        ) : (
        <div id="panel-deposits" role="tabpanel" aria-labelledby="tab-deposits">

        {/* Tarjetas de resumen — PROTO-PAG-01-BANDEJA-GARANTIAS-DESKTOP (totales del servidor) */}
        {listState === 'READY' && serverSummary && (
          <div className={styles.summaryGrid} role="region" aria-label="Resumen de garantías">
            <div className={styles.summaryCard}>
              <p className={styles.summaryLabel}>En custodia</p>
              <p className={styles.summaryCount}>{serverSummary.held}</p>
              <p className={styles.summaryAmount}>{formatCurrency(serverSummary.heldAmount)} en custodia</p>
            </div>
            <div className={styles.summaryCard}>
              <p className={styles.summaryLabel}>Parcialmente retenidas</p>
              <p className={`${styles.summaryCount} ${styles.summaryCountWarning}`}>
                {serverSummary.partiallyRetained}
              </p>
              <p className={styles.summaryAmount}>{formatCurrency(serverSummary.retainedAmount)} retenidos por descuentos</p>
            </div>
            <div className={styles.summaryCard}>
              <p className={styles.summaryLabel}>Devueltas</p>
              <p className={`${styles.summaryCount} ${styles.summaryCountSuccess}`}>
                {serverSummary.returned}
              </p>
              <p className={styles.summaryAmount}>{formatCurrency(serverSummary.returnedAmount)} devueltos al cliente</p>
            </div>
            <div className={styles.summaryCard}>
              <p className={styles.summaryLabel}>Retenidas definitivas</p>
              <p className={`${styles.summaryCount} ${styles.summaryCountRetained}`}>
                {serverSummary.retained}
              </p>
              <p className={styles.summaryAmount}>
                {formatCurrency(serverSummary.fullyRetainedAmount ?? 0)} retenidos íntegramente
              </p>
            </div>
          </div>
        )}

        {/* Filtros */}
        <div className={styles.toolbar}>
          <div className={styles.filters} role="group" aria-label="Filtros de garantías">
            <label className={styles.filter}>
              Estado
              <select
                className={styles.select}
                value={filters.status}
                onChange={(e) => setFilter('status', e.target.value as DepositStatus | '')}
              >
                <option value="">Todos los estados</option>
                {DEPOSIT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {DEPOSIT_STATUS_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Estados */}
        <div aria-live="polite">
          {listState === 'LOADING' && <LoadingState message="Cargando garantías…" />}
          {listState === 'RECOVERABLE_ERROR' && (
            <p className={styles.statusText} role="alert">
              No pudimos cargar las garantías. Intenta de nuevo en unos segundos.
            </p>
          )}
          {listState === 'EMPTY' && (
            <p className={styles.statusText}>
              {filters.status
                ? 'Ninguna garantía coincide con el filtro seleccionado.'
                : 'Todavía no hay garantías registradas.'}
            </p>
          )}
        </div>

        {listState === 'READY' && (
          <>
            <div className={styles.tableWrapper}>
              <table className={styles.table} aria-label="Listado de garantías de alquiler">
                <thead>
                  <tr>
                    <th scope="col">Alquiler</th>
                    <th scope="col">Cliente</th>
                    <th scope="col" className={styles.right}>Monto original</th>
                    <th scope="col" className={styles.right}>Saldo neto</th>
                    <th scope="col" className={styles.center}>Estado</th>
                    <th scope="col">Registrado</th>
                    <th scope="col">
                      <span className={styles.srOnly}>Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {deposits.map((dep) => (
                    <tr
                      key={dep.id}
                      className={styles.row}
                      onClick={() => navigate(`/pagos/garantias/${dep.id}`, { state: context ?? undefined })}
                    >
                      <td data-label="Alquiler">
                        <span className={styles.srOnly}>Alquiler: </span>
                        <span className={styles.rentalCode}>{rentalDisplayCode(dep.rentalCode)}</span>
                      </td>
                      <td data-label="Cliente">
                        <span className={styles.srOnly}>Cliente: </span>
                        {dep.clientName}
                      </td>
                      <td data-label="Monto original" className={styles.right}>
                        <span className={styles.srOnly}>Monto original: </span>
                        {formatCurrency(dep.originalAmount)}
                      </td>
                      <td data-label="Saldo neto" className={styles.right}>
                        <span className={styles.srOnly}>Saldo neto: </span>
                        {formatCurrency(dep.netAmount ?? dep.originalAmount)}
                      </td>
                      <td data-label="Estado" className={styles.center}>
                        <span className={styles.srOnly}>Estado: </span>
                        <DepositStatusBadge status={dep.currentStatus} />
                      </td>
                      <td data-label="Registrado" className={styles.dateCell}>
                        <span className={styles.srOnly}>Registrado: </span>
                        {formatDate(dep.createdAt)}
                      </td>
                      <td data-label="Acciones" className={styles.actions}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={styles.openButton}
                          aria-label={`Ver detalle de garantía ${rentalDisplayCode(dep.rentalCode)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/pagos/garantias/${dep.id}`, { state: context ?? undefined });
                          }}
                        >
                          Ver detalle
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {hasMore && (
              <Button
                type="button"
                variant="secondary"
                className={styles.loadMore}
                onClick={() => void loadMore()}
                disabled={loadingMore}
                loading={loadingMore}
              >
                Cargar más
              </Button>
            )}
          </>
        )}
        </div>
        )}
      </div>
    </main>
  );
}
