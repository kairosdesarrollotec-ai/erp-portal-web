import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import { LoadingState, Button } from '../../design-system';
import { formatLimaDateTime } from '../shared/lima-time';
import { formatRentalChargeBreakdown } from '../rentals/rental-charge-breakdown';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { RegisteredByCells, RegisteredByHeaders, type WithRegisteredBy } from '../shared/actors/RegisteredByCells';
import {
  formatCurrency,
  formatPaymentMethodLabel,
  PAYMENT_MOVEMENT_SOURCES,
  PAYMENT_MOVEMENT_SOURCE_LABELS,
  type PaymentMovementSource,
} from './payment-domain';
import {
  listPaymentMovements,
  type PaymentMovement,
  type PaymentMovementsMeta,
} from './payments-client';
import styles from './DepositsListScreen.module.css';

type MovementsState = 'LOADING' | 'READY' | 'EMPTY' | 'RECOVERABLE_ERROR';

const PAGE_SIZE = 20;

interface WorkContext {
  companyId: string;
  branchId: string;
  companyName?: string;
  branchName?: string;
}

interface PaymentMovementsTabProps {
  context: WorkContext | null;
  contextLoading: boolean;
}

function isSafeVoucherUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

function movementDetailPath(movement: PaymentMovement): string | null {
  if (movement.source === 'RESERVATION' && movement.reservationId) {
    return `/reservas/${movement.reservationId}`;
  }
  if (movement.rentalId) {
    return `/alquileres/${movement.rentalId}`;
  }
  if (movement.reservationId) {
    return `/reservas/${movement.reservationId}`;
  }
  return null;
}

export function PaymentMovementsTab({ context, contextLoading }: PaymentMovementsTabProps) {
  const navigate = useNavigate();
  const canViewActors = useCanViewActors();

  const [loadState, setLoadState] = useState<MovementsState>('LOADING');
  const [movements, setMovements] = useState<PaymentMovement[]>([]);
  const [meta, setMeta] = useState<PaymentMovementsMeta>({ total: 0, limit: PAGE_SIZE, offset: 0 });
  const [sourceFilter, setSourceFilter] = useState<PaymentMovementSource | ''>('');
  const [offset, setOffset] = useState(0);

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
      const result = await listPaymentMovements(idToken, context.companyId, context.branchId, {
        source: sourceFilter || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setMovements(result.data);
      setMeta(result.meta);
      setLoadState(result.data.length === 0 ? 'EMPTY' : 'READY');
    } catch {
      setLoadState('RECOVERABLE_ERROR');
    }
  }, [context, sourceFilter, offset]);

  useEffect(() => {
    if (!contextLoading && context) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void load();
    } else if (!contextLoading && !context) {
      queueMicrotask(() => setLoadState('RECOVERABLE_ERROR'));
    }
  }, [context, contextLoading, load]);

  function handleSourceChange(next: PaymentMovementSource | '') {
    setSourceFilter(next);
    setOffset(0);
  }

  const rangeStart = meta.total === 0 ? 0 : meta.offset + 1;
  const rangeEnd = Math.min(meta.offset + movements.length, meta.total);
  const canPrev = meta.offset > 0;
  const canNext = meta.offset + meta.limit < meta.total;

  return (
    <section aria-label="Pagos recibidos" data-testid="payment-movements-panel">
      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="Filtros de pagos recibidos">
          <label className={styles.filter}>
            Origen
            <select
              className={styles.select}
              aria-label="Origen"
              value={sourceFilter}
              onChange={(e) => handleSourceChange(e.target.value as PaymentMovementSource | '')}
            >
              <option value="">Todos</option>
              {PAYMENT_MOVEMENT_SOURCES.map((src) => (
                <option key={src} value={src}>
                  {PAYMENT_MOVEMENT_SOURCE_LABELS[src]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div aria-live="polite">
        {loadState === 'LOADING' && <LoadingState message="Cargando pagos recibidos…" />}
        {loadState === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText} role="alert">
            No pudimos cargar los pagos recibidos. Intenta de nuevo en unos segundos.
          </p>
        )}
        {loadState === 'EMPTY' && (
          <p className={styles.statusText} data-testid="movements-empty">
            Aún no hay pagos registrados
          </p>
        )}
      </div>

      {loadState === 'READY' && (
        <>
          <div className={styles.tableWrapper}>
            <table className={styles.table} aria-label="Listado de pagos recibidos">
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Origen</th>
                  <th scope="col">Cliente</th>
                  <th scope="col">Placa</th>
                  <th scope="col">Método</th>
                  <th scope="col" className={styles.right}>Monto</th>
                  <th scope="col">Nº de operación</th>
                  <th scope="col">Pagador</th>
                  <th scope="col">Voucher</th>
                  <RegisteredByHeaders visible={canViewActors} />
                  <th scope="col">
                    <span className={styles.srOnly}>Detalle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {movements.map((mov) => {
                  const detailPath = movementDetailPath(mov);
                  const detailLabel = mov.source === 'RESERVATION' || (!mov.rentalId && mov.reservationId)
                    ? 'Ver reserva'
                    : 'Ver alquiler';
                  return (
                    <tr
                      key={`${mov.source}-${mov.id}`}
                      className={detailPath ? styles.row : undefined}
                      onClick={() => {
                        if (detailPath) navigate(detailPath, { state: context ?? undefined });
                      }}
                    >
                      <td data-label="Fecha" className={styles.dateCell}>
                        {formatLimaDateTime(mov.registeredAt)}
                      </td>
                      <td data-label="Origen">
                        <span className={styles.sourceBadge}>
                          {PAYMENT_MOVEMENT_SOURCE_LABELS[mov.source] ?? mov.source}
                        </span>
                      </td>
                      <td data-label="Cliente">{mov.clientName}</td>
                      <td data-label="Placa">{mov.vehiclePlate || '—'}</td>
                      <td data-label="Método">{formatPaymentMethodLabel(mov.method)}</td>
                      <td data-label="Monto" className={styles.right}>
                        {formatCurrency(mov.amount, mov.currency)}
                        {(() => {
                          const breakdown = formatRentalChargeBreakdown({
                            apiSummaryText: mov.breakdownSummary,
                            apiLines: mov.lines,
                            totalLabel: 'Total cobrado',
                          });
                          return breakdown ? (
                            <div className={styles.mutedText} data-testid="movement-breakdown">
                              {breakdown}
                            </div>
                          ) : null;
                        })()}
                      </td>
                      <td data-label="Nº de operación">{mov.operationNumber || '—'}</td>
                      <td data-label="Pagador">
                        {mov.payerName || '—'}
                        {mov.payerDocumentNumber ? (
                          <span className={styles.mutedText}> ({mov.payerDocumentNumber})</span>
                        ) : null}
                      </td>
                      <td data-label="Voucher">
                        {isSafeVoucherUrl(mov.voucherUrl) ? (
                          <a
                            href={mov.voucherUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.voucherLink}
                            onClick={(e) => e.stopPropagation()}
                          >
                            Ver voucher
                          </a>
                        ) : (
                          <span className={styles.mutedText}>Sin voucher</span>
                        )}
                      </td>
                      <RegisteredByCells
                        visible={canViewActors}
                        item={{
                          ...(mov as WithRegisteredBy),
                          registradoEn: mov.registradoEn ?? mov.registeredAt,
                        }}
                      />
                      <td data-label="Detalle" className={styles.actions}>
                        {detailPath ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className={styles.openButton}
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(detailPath, { state: context ?? undefined });
                            }}
                          >
                            {detailLabel}
                          </Button>
                        ) : (
                          <span className={styles.mutedText}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className={styles.paginationBar} data-testid="movements-pagination">
            <p className={styles.paginationInfo}>
              Mostrando {rangeStart}–{rangeEnd} de {meta.total}
            </p>
            <div className={styles.paginationActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!canPrev}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                Anterior
              </Button>
              <Button
                type="button"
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
    </section>
  );
}
