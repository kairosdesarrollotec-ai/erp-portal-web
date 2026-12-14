import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import { Button, LoadingState } from '../../design-system';
import { formatLimaDateTime } from '../shared/lima-time';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { RegisteredByCells, RegisteredByHeaders, type WithRegisteredBy } from '../shared/actors/RegisteredByCells';
import { usePaymentPermissions } from './payment-permissions';
import {
  formatCurrency,
  formatPendingChargeConceptLabel,
  PENDING_CHARGE_STATUS_LABELS,
  type PendingChargeStatus,
} from './payment-domain';
import {
  listPendingCharges,
  type PendingChargeItem,
  type PendingChargesMeta,
} from './payments-client';
import { CollectPendingChargeModal } from './CollectPendingChargeModal';
import styles from './DepositsListScreen.module.css';

type TabState = 'LOADING' | 'READY' | 'EMPTY' | 'RECOVERABLE_ERROR';

const PAGE_SIZE = 20;

interface WorkContext {
  companyId: string;
  branchId: string;
  companyName?: string;
  branchName?: string;
}

interface PendingChargesTabProps {
  context: WorkContext | null;
  contextLoading: boolean;
}

function isSafeVoucherUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

/**
 * C5 Ronda 4 (11-dic-2026): pestaña «Cargos pendientes» dentro de /pagos.
 * Lista multas de combustible, daños, paralización y saldos tras retención de garantía,
 * permite registrar cobro con voucher obligatorio y muestra columnas de auditoría solo con AUDIT.VIEW_ACTORS.
 */
export function PendingChargesTab({ context, contextLoading }: PendingChargesTabProps) {
  const navigate = useNavigate();
  const canViewActors = useCanViewActors();
  const { can } = usePaymentPermissions();
  const canCollect = can('REGISTER_ADJUSTMENT') || can('APPROVE_REFUND');

  const [loadState, setLoadState] = useState<TabState>('LOADING');
  const [charges, setCharges] = useState<PendingChargeItem[]>([]);
  const [meta, setMeta] = useState<PendingChargesMeta>({ total: 0, limit: PAGE_SIZE, offset: 0 });
  const [statusFilter, setStatusFilter] = useState<PendingChargeStatus | ''>('');
  const [offset, setOffset] = useState(0);
  const [collectingCharge, setCollectingCharge] = useState<PendingChargeItem | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!context) return;
    setLoadState('LOADING');
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) {
        setLoadState('RECOVERABLE_ERROR');
        return;
      }
      const idToken = await user.getIdToken();
      const result = await listPendingCharges(idToken, context.companyId, context.branchId, {
        status: statusFilter || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setCharges(result.data);
      setMeta(result.meta);
      setLoadState(result.data.length === 0 ? 'EMPTY' : 'READY');
    } catch {
      setLoadState('RECOVERABLE_ERROR');
    }
  }, [context, statusFilter, offset]);

  useEffect(() => {
    if (!contextLoading && context) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load();
    } else if (!contextLoading && !context) {
      queueMicrotask(() => setLoadState('RECOVERABLE_ERROR'));
    }
  }, [context, contextLoading, load]);

  function handleStatusChange(next: PendingChargeStatus | '') {
    setStatusFilter(next);
    setOffset(0);
  }

  function handleCollected(updated: PendingChargeItem) {
    setCollectingCharge(null);
    setSuccessMessage(
      `Cobro registrado (${formatCurrency(updated.montoPagado ?? updated.monto, updated.moneda)}). Ya figura en «Pagos recibidos».`,
    );
    void load();
  }

  const rangeStart = meta.total === 0 ? 0 : meta.offset + 1;
  const rangeEnd = Math.min(meta.offset + charges.length, meta.total);
  const canPrev = meta.offset > 0;
  const canNext = meta.offset + meta.limit < meta.total;

  return (
    <section aria-label="Cargos pendientes" data-testid="pending-charges-panel">
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Filtros de cargos pendientes">
          <label className={styles.filter}>
            Estado
            <select
              className={styles.select}
              aria-label="Estado del cargo"
              value={statusFilter}
              onChange={(e) => handleStatusChange(e.target.value as PendingChargeStatus | '')}
            >
              <option value="">Todos</option>
              <option value="PENDING">Pendiente</option>
              <option value="PAID">Cobrado</option>
            </select>
          </label>
        </div>
      </div>

      {successMessage && (
        <p className={styles.statusText} role="status" data-testid="pending-charge-collected-notice">
          {successMessage}
        </p>
      )}

      <div aria-live="polite">
        {loadState === 'LOADING' && <LoadingState message="Cargando cargos pendientes…" />}
        {loadState === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText} role="alert">
            No pudimos cargar los cargos pendientes. Intenta de nuevo en unos segundos.
          </p>
        )}
        {loadState === 'EMPTY' && (
          <p className={styles.statusText} data-testid="pending-charges-empty">
            No hay cargos pendientes registrados
          </p>
        )}
      </div>

      {loadState === 'READY' && (
        <>
          <div className={styles.tableWrapper}>
            <table className={styles.table} aria-label="Listado de cargos pendientes">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Placa</th>
                  <th scope="col">Concepto</th>
                  <th scope="col" className={styles.right}>Monto</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Comprobante</th>
                  <RegisteredByHeaders visible={canViewActors} />
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {charges.map((ch) => {
                  const statusKey = (ch.estado || 'PENDING').toUpperCase() as PendingChargeStatus;
                  const statusLabel = PENDING_CHARGE_STATUS_LABELS[statusKey] ?? ch.estado;
                  const conceptLabel = formatPendingChargeConceptLabel(ch.concepto, ch.conceptoLabel);
                  const isPending = statusKey === 'PENDING';
                  const actorRecord: WithRegisteredBy = {
                    registradoPor: ch.cobradoPor ?? ch.registradoPor ?? null,
                    createdByEmail: ch.paidByEmail ?? ch.createdByEmail ?? null,
                    createdByName: ch.paidByName ?? ch.createdByName ?? null,
                    registradoEn: ch.cobradoEn ?? ch.paidAt ?? ch.registradoEn ?? ch.createdAt,
                  };
                  return (
                    <tr key={ch.id} data-testid={`pending-charge-row-${ch.id}`}>
                      <td>{formatLimaDateTime(ch.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className={styles.voucherLink}
                          onClick={() => navigate(`/alquileres/${ch.rentalId}`, { state: context ?? undefined })}
                        >
                          {ch.clientName || '—'}
                        </button>
                      </td>
                      <td>{ch.vehiclePlate || '—'}</td>
                      <td>
                        <div>{conceptLabel}</div>
                        {ch.descripcion && (
                          <div className={styles.mutedText}>{ch.descripcion}</div>
                        )}
                      </td>
                      <td className={`${styles.right} ${styles.amount}`}>
                        {formatCurrency(ch.monto, ch.moneda)}
                        {isPending && ch.montoPagado && ch.montoPagado > 0 ? (
                          <div className={styles.mutedText}>
                            Pendiente: {formatCurrency(ch.saldoPendiente ?? ch.monto, ch.moneda)}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span data-testid={`pending-charge-status-${ch.id}`}>{statusLabel}</span>
                      </td>
                      <td>
                        {isSafeVoucherUrl(ch.voucherUrl) ? (
                          <a
                            href={ch.voucherUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.voucherLink}
                          >
                            Ver voucher
                          </a>
                        ) : isPending ? (
                          <span className={styles.mutedText}>Pendiente</span>
                        ) : (
                          <span className={styles.mutedText}>Sin voucher</span>
                        )}
                      </td>
                      <RegisteredByCells visible={canViewActors} item={actorRecord} />
                      <td>
                        {isPending && canCollect ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setSuccessMessage(null);
                              setCollectingCharge(ch);
                            }}
                            data-testid={`collect-charge-btn-${ch.id}`}
                          >
                            Registrar cobro
                          </Button>
                        ) : (
                          <span className={styles.mutedText}>{isPending ? 'Solo lectura' : 'Cobrado'}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.paginationBar} data-testid="pending-charges-pagination">
            <span className={styles.paginationInfo}>
              Mostrando {rangeStart}–{rangeEnd} de {meta.total}
            </span>
            <div className={styles.paginationActions}>
              <Button
                variant="secondary"
                size="sm"
                disabled={!canPrev}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                Anterior
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!canNext}
                onClick={() => setOffset(offset + PAGE_SIZE)}
              >
                Siguiente
              </Button>
            </div>
          </div>
        </>
      )}

      {collectingCharge && context && (
        <CollectPendingChargeModal
          charge={collectingCharge}
          context={context}
          onSuccess={handleCollected}
          onCancel={() => setCollectingCharge(null)}
        />
      )}
    </section>
  );
}
