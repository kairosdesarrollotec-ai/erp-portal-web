import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ActorStamp } from '../shared/actors/ActorStamp';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { ResponsibleFilter } from '../shared/actors/ResponsibleFilter';
import { useResponsibleOptions } from '../shared/actors/useResponsibleOptions';
import { HelpCircle, Search, Plus, Zap } from 'lucide-react';
import { useInquiriesList } from './useInquiriesList';
import {
  INQUIRY_CHANNEL_LABELS,
  inquiryChannelLabel,
  INQUIRY_STATUS_GROUP,
  INQUIRY_STATUS_LABELS,
} from './inquiry-status';
import { AppHeader } from '../shared/AppHeader';
import { useRolePermissions } from '../shared/useRolePermissions';
import { LoadingState, Button, EmptyState } from '../../design-system';
import { QuickInquiryModal } from './QuickInquiryModal';
import { CompleteQuickInquiryModal } from './CompleteQuickInquiryModal';
import styles from './InquiriesListScreen.module.css';
import { formatLimaDate } from '../shared/lima-time';

/**
 * CON-01 - Bandeja de Consultas. Fuente: PANTALLAS-V3-B-CONSULTA.md.
 * Estados: READY, LOADING, EMPTY, RECOVERABLE_ERROR, FORBIDDEN (contrato
 * punto 9). Filtros persistentes en sesion (punto 6/15, ver
 * useInquiriesList.ts, con debounce - hallazgo de revision PR#11).
 *
 * Hallazgo de revision PR#11 (finding "filas clicables inaccesibles"):
 * las filas ya no usan `<tr onClick>` - cada fila tiene un `<Link>` real
 * "estirado" con nombre accesible propio, navegable con Tab/Enter (mismo
 * patron que ReservationsListScreen.tsx, PR#10 finding #3).
 */
export function InquiriesListScreen() {
  const canViewActors = useCanViewActors();
  const { state, inquiries, customerNames, context, filters, setFilters, hasMore, loadingMore, loadMore, reload } = useInquiriesList();
  const responsibleOptions = useResponsibleOptions(inquiries);
  const navigate = useNavigate();
  const { can } = useRolePermissions();
  const [showQuickModal, setShowQuickModal] = useState(false);
  const [completeInquiry, setCompleteInquiry] = useState<{ id: string; version: number; phone?: string | null; name?: string | null } | null>(null);

  // O-68: con filtros activos, una lista vacía significa "ningún resultado", no "aún no hay consultas".
  const hasActiveFilters = filters.customerQuery.trim() !== '' || filters.channel !== '' || filters.status !== '' || filters.createdBy !== '';
  const clearFilters = () => setFilters({ customerQuery: '', channel: '', status: '', createdBy: '' });

  return (
    <main className={styles.wrapper}>
      <AppHeader
        pageTitle="Consultas"
        actions={
          can('INQUIRY', 'REGISTER') ? (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowQuickModal(true)}
              >
                <Zap size={16} aria-hidden="true" />
                Registro Rápido («Solo precio»)
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate('/consultas/nueva', { state: context ?? undefined })}
              >
                <Plus size={16} aria-hidden="true" />
                Nueva Consulta
              </Button>
            </div>
          ) : undefined
        }
      />

      <div className={styles.content}>
        <div className={styles.filters}>
          <input
            type="text"
            className={styles.filterInput}
            placeholder="Buscar por cliente"
            value={filters.customerQuery}
            onChange={(event) => setFilters({ ...filters, customerQuery: event.target.value })}
            aria-label="Filtrar por cliente"
          />
          <select
            className={styles.filterInput}
            value={filters.channel}
            onChange={(event) => setFilters({ ...filters, channel: event.target.value as typeof filters.channel })}
            aria-label="Filtrar por canal"
          >
            <option value="">Todos los canales</option>
            {Object.entries(INQUIRY_CHANNEL_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            className={styles.filterInput}
            value={filters.status}
            onChange={(event) => setFilters({ ...filters, status: event.target.value as typeof filters.status })}
            aria-label="Filtrar por estado"
          >
            <option value="">Todos los estados</option>
            <option value="SOLO_PRECIO">Solo precio</option>
            <option value="REGISTRADA">Registrada</option>
            <option value="COTIZADA">Cotizada</option>
            <option value="CONVERTIDA">Convertida</option>
            <option value="CERRADA_SIN_CONVERSION">Cerrada sin conversión</option>
            <option value="CANCELADA">Cancelada</option>
          </select>
          <ResponsibleFilter
            className={styles.filterInput}
            value={filters.createdBy}
            options={responsibleOptions}
            onChange={(createdBy) => setFilters({ ...filters, createdBy })}
          />
        </div>

        {state === 'LOADING' && <LoadingState message="Cargando consultas…" />}

        {state === 'FORBIDDEN' && (
          <p className={styles.statusText}>No tienes permisos para ver la bandeja de consultas de esta sede.</p>
        )}

        {state === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText}>
            No pudimos cargar la bandeja de consultas. Intenta de nuevo en unos segundos.
          </p>
        )}

        {state === 'EMPTY' && !hasActiveFilters && (
          <EmptyState
            icon={<HelpCircle size={28} />}
            title="Sin consultas registradas"
            description="Todavía no hay consultas registradas."
            action={
              can('INQUIRY', 'REGISTER') ? (
                <Button type="button" variant="primary" size="sm" onClick={() => navigate('/consultas/nueva', { state: context ?? undefined })}>
                  <Plus size={16} aria-hidden="true" />
                  Nueva Consulta
                </Button>
              ) : undefined
            }
          />
        )}

        {(state === 'EMPTY' || (state === 'READY' && inquiries.length === 0)) && hasActiveFilters && (
          <EmptyState
            icon={<Search size={28} />}
            title="Sin resultados"
            description="No hay consultas que coincidan con los filtros."
            action={
              <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                Limpiar filtros
              </Button>
            }
          />
        )}

        {state === 'READY' && inquiries.length > 0 && (
          <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Canal</th>
                <th>Estado</th>
                <th>Fecha</th>
                <th>Empresa</th>
                {canViewActors && <th>Registrado por</th>}
              </tr>
            </thead>
            <tbody>
              {inquiries.map((inquiry) => {
                const group = INQUIRY_STATUS_GROUP[inquiry.status];
                const customerName = inquiry.customerId
                  ? customerNames[inquiry.customerId] ?? 'Cargando cliente…'
                  : inquiry.contactName
                    ? `${inquiry.contactName} (${inquiry.contactPhone ?? 'Solo precio'})`
                    : inquiry.contactPhone
                      ? `Solo precio: ${inquiry.contactPhone}`
                      : 'Sin cliente registrado';
                return (
                  <tr key={inquiry.id} className={styles.row}>
                    <td data-label="Cliente">
                      <Link
                        to={`/consultas/${inquiry.id}`}
                        state={context ?? undefined}
                        className={styles.rowLink}
                        aria-label={`Ver detalle de la consulta de ${customerName}`}
                      />
                      {customerName}
                    </td>
                    <td data-label="Canal">{inquiryChannelLabel(inquiry.channel)}</td>
                    <td data-label="Estado">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span className={`${styles.badge} ${styles[`badge_${group}`]} ${inquiry.status === 'SOLO_PRECIO' ? styles.badge_SOLO_PRECIO : ''}`}>
                          {INQUIRY_STATUS_LABELS[inquiry.status] ?? inquiry.status}
                        </span>
                        {inquiry.status === 'SOLO_PRECIO' && can('INQUIRY', 'REGISTER') && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            style={{ position: 'relative', zIndex: 2, padding: '0.2rem 0.5rem', fontSize: '11px' }}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setCompleteInquiry({
                                id: inquiry.id,
                                version: inquiry.version,
                                phone: inquiry.contactPhone,
                                name: inquiry.contactName,
                              });
                            }}
                          >
                            Completar
                          </Button>
                        )}
                      </div>
                    </td>
                    <td data-label="Fecha">{formatLimaDate(inquiry.createdAt)}</td>
                    <td data-label="Empresa">{context?.companyName ?? '—'}</td>
                    {canViewActors && (
                      <td data-label="Registrado por">
                        <ActorStamp
                          actor={inquiry.registradoPor}
                          email={inquiry.createdByEmail}
                          name={inquiry.createdByName}
                          at={inquiry.registradoEn ?? inquiry.createdAt}
                        />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}

        {state === 'READY' && hasMore && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            loading={loadingMore}
          >
            Cargar más consultas
          </Button>
        )}
      </div>

      {showQuickModal && context && (
        <QuickInquiryModal
          companyId={context.companyId}
          branchId={context.branchId}
          onClose={() => setShowQuickModal(false)}
          onSuccess={() => {
            setShowQuickModal(false);
            void reload();
          }}
        />
      )}

      {completeInquiry && context && (
        <CompleteQuickInquiryModal
          inquiryId={completeInquiry.id}
          version={completeInquiry.version}
          companyId={context.companyId}
          branchId={context.branchId}
          initialPhone={completeInquiry.phone}
          initialName={completeInquiry.name}
          onClose={() => setCompleteInquiry(null)}
          onSuccess={() => {
            setCompleteInquiry(null);
            void reload();
          }}
        />
      )}
    </main>
  );
}
