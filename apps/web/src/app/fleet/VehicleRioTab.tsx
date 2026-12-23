import { checklistItemLabel, humanizeChecklistCodes } from '../shared/vehicle-checklist-items';
import { useState } from 'react';
import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { getFirebaseAuth } from '../providers/firebase';
import { Button, EmptyState, LoadingState } from '../../design-system';
import { formatLimaDateTime } from '../shared/lima-time';
import { ActorLabel } from '../shared/actors/ActorLabel';
import { SubsanateObservationModal } from './operational-formats/SubsanateObservationModal';
import type { OperationalRecordItem } from './operational-formats/operational-format-types';
import {
  CLASSIFIABLE_RIO_GRADES,
  UNCLASSIFIED_RIO_GRADE,
  classifyRioObservation,
  rioBlocksVehicle,
  severityLabel,
  severityTone,
  type ClassifiableRioGrade,
  type RioObservationStatus,   type RioSeverityTone,
  type VehicleRioFilters,
  type VehicleRioItem,
  type VehicleRioPage,
} from './fleet-rio-client';
import { useVehicleRio } from './useVehicleRio';
import styles from './VehicleRioTab.module.css';

interface Props {
  vehicleId: string;
  vehiclePlate: string;
  companyId: string;
  branchId: string;
  canSubsanate: boolean;
}

const PROCESS_LABELS: Record<string, string> = { RENTAL: 'Alquiler', RETURN: 'Devolución' };

const SEVERITY_CLASS: Record<RioSeverityTone, string> = {
  high: styles.sevHigh,
  mid: styles.sevMid,
  low: styles.sevLow,
  none: styles.sevNone,
};

/** Lleva el ítem RIO al registro operativo que espera el modal de subsanación existente. */
function toOperationalRecord(item: VehicleRioItem, vehicleId: string): OperationalRecordItem {
  return {
    id: item.id,
    vehicleId,
    formatType: 'FORMATO_05_RIO',
    processType: item.processType,
    processId: item.processId,
    odometerKm: null,
    fuelLevelLines: null,
    data: {},
    observations: item.observations,
    observationStatus: item.observationStatus,
    subsanacionAction: item.subsanacionAction,
    subsanatedByEmail: item.subsanatedByEmail,
    subsanatedByName: item.subsanatedByName,
    subsanatedAt: item.subsanatedAt,
    performedBy: item.performedBy,
    performedByEmail: item.performedByEmail,
    performedByName: item.performedByName,
    performedAt: item.performedAt,
    createdAt: item.performedAt,
  };
}

/** Pestaña «Observaciones (RIO)» de la ficha del vehículo (T6): lista paginada por cursor con filtros. */
export function VehicleRioTab({ vehicleId, vehiclePlate, companyId, branchId, canSubsanate }: Props) {
  const queryClient = useQueryClient();
  const [processType, setProcessType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState<'' | RioObservationStatus>('');
  const [severity, setSeverity] = useState('');
  const [toSubsanate, setToSubsanate] = useState<VehicleRioItem | null>(null);

  const filters: VehicleRioFilters = {
    ...(processType ? { processType } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(status ? { observationStatus: status } : {}),
    ...(severity.trim() ? { severityGrade: severity.trim() } : {}),
  };
  const query = useVehicleRio({ vehicleId, companyId, branchId, filters });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  const classify = useMutation({
    mutationFn: async ({ id, severityGrade }: { id: string; severityGrade: ClassifiableRioGrade }) => {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible. Por favor inicie sesión nuevamente.');
      return classifyRioObservation(await user.getIdToken(), id, { companyId, branchId, severityGrade });
    },
    onSuccess: (_data, { id, severityGrade }) => {
      // Refleja la gravedad nueva en la fila sin esperar la recarga de la lista.
      queryClient.setQueriesData<InfiniteData<VehicleRioPage>>({ queryKey: ['fleet', 'vehicle', vehicleId, 'rio'] }, (current) =>
        current
          ? { ...current, pages: current.pages.map((page) => ({ ...page, items: page.items.map((row) => (row.id === id ? { ...row, severityGrade } : row)) })) }
          : current,
      );
      void queryClient.invalidateQueries({ queryKey: ['fleet', 'vehicle', vehicleId] });
    },
  });

  return (
    <section className={styles.panel} role="tabpanel" id="vehicle-panel-rio" aria-labelledby="vehicle-tab-rio">
      <div className={styles.filters}>
        <label className={styles.field}>
          Proceso
          <select value={processType} onChange={(e) => setProcessType(e.target.value)}>
            <option value="">Todos</option>
            <option value="RENTAL">Alquiler</option>
            <option value="RETURN">Devolución</option>
          </select>
        </label>
        <label className={styles.field}>
          Desde
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className={styles.field}>
          Hasta
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className={styles.field}>
          Estado
          <select value={status} onChange={(e) => setStatus(e.target.value as '' | RioObservationStatus)}>
            <option value="">Pendientes y subsanadas</option>
            <option value="PENDIENTE">Pendiente</option>
            <option value="SUBSANADA">Subsanada</option>
          </select>
        </label>
        <label className={styles.field}>
          Gravedad
          <select value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="">Todas</option>
            <option value={UNCLASSIFIED_RIO_GRADE}>Sin clasificar</option>
            {CLASSIFIABLE_RIO_GRADES.map((grade) => (
              <option key={grade} value={grade}>
                {severityLabel(grade)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {canSubsanate && (
        <p className={styles.muted}>
          Clasifica cada observación pendiente. Las leves y moderadas no impiden alquilar ni reservar; las graves y las sin clasificar sí.
        </p>
      )}
      {classify.isError && (
        <div className={styles.error} role="alert">
          {classify.error.message}
        </div>
      )}

      {query.isLoading && <LoadingState message="Cargando observaciones del vehículo…" />}
      {query.isError && (
        <div className={styles.error} role="alert">
          {query.error.message}
        </div>
      )}
      {!query.isLoading && !query.isError && items.length === 0 && (
        <EmptyState title="Sin observaciones" description="Este vehículo no tiene observaciones RIO con los filtros elegidos." />
      )}
      {items.length > 0 && (
        <div className={styles.tableWrap}>
          <table className={styles.table} aria-label="Observaciones RIO del vehículo">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Proceso</th>
                <th>Origen</th>
                <th>Observación</th>
                <th>Gravedad</th>
                <th>Estado</th>
                <th>Subsanación</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} data-testid={`rio-row-${item.id}`}>
                  <td>{formatLimaDateTime(item.performedAt)}</td>
                  <td>{item.processType ? (PROCESS_LABELS[item.processType] ?? item.processType) : '—'}</td>
                  <td>
                    {[item.sourceFormatType, item.sourceZone, checklistItemLabel(item.sourceItem)].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td>
                    {item.observations ? humanizeChecklistCodes(item.observations) : '—'}
                    {item.detail && <div className={styles.muted}>{item.detail}</div>}
                    {item.documentUrl && (
                      <div>
                        <a href={item.documentUrl} target="_blank" rel="noopener noreferrer">Ver documento</a>
                      </div>
                    )}
                  </td>
                  <td>
                    <span className={`${styles.badge} ${SEVERITY_CLASS[severityTone(item.severityGrade)]}`} data-testid={`rio-severity-badge-${item.id}`}>
                      {severityLabel(item.severityGrade)}
                    </span>
                    {item.observationStatus !== 'SUBSANADA' && (
                      <div className={styles.muted}>{rioBlocksVehicle(item.severityGrade) ? 'Bloquea el alquiler y la reserva' : 'Solo advertencia'}</div>
                    )}
                    {item.observationStatus !== 'SUBSANADA' && canSubsanate && (
                      <select
                        aria-label={`Gravedad de la observación ${item.id}`}
                        data-testid={`rio-severity-${item.id}`}
                        value={CLASSIFIABLE_RIO_GRADES.includes(item.severityGrade as ClassifiableRioGrade) ? (item.severityGrade as string) : UNCLASSIFIED_RIO_GRADE}
                        disabled={classify.isPending}
                        onChange={(e) => classify.mutate({ id: item.id, severityGrade: e.target.value as ClassifiableRioGrade })}
                      >
                        <option value={UNCLASSIFIED_RIO_GRADE} disabled>
                          Sin clasificar
                        </option>
                        {CLASSIFIABLE_RIO_GRADES.map((grade) => (
                          <option key={grade} value={grade}>
                            {severityLabel(grade)}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>
                    <span
                      className={`${styles.badge} ${item.observationStatus === 'SUBSANADA' ? styles.done : styles.pending}`}
                      data-testid={`rio-status-${item.id}`}
                    >
                      {item.observationStatus === 'SUBSANADA' ? 'SUBSANADA' : 'PENDIENTE'}
                    </span>
                  </td>
                  <td>
                    {item.observationStatus === 'SUBSANADA' ? (
                      <>
                        <div>{item.subsanacionAction ?? '—'}</div>
                        <div className={styles.muted}>
                          {(item.subsanatedByEmail || item.subsanatedByName) && (
                            <>
                              Por:{' '}
                              <ActorLabel
                                email={item.subsanatedByEmail}
                                name={item.subsanatedByName}
                                emptyLabel="Usuario no identificado"
                              />
                            </>
                          )}
                          {item.subsanatedAt ? ` · ${formatLimaDateTime(item.subsanatedAt)}` : ''}
                        </div>
                      </>
                    ) : (
                      canSubsanate && (
                        <Button variant="secondary" size="sm" onClick={() => setToSubsanate(item)} data-testid={`rio-subsanate-${item.id}`}>
                          Subsanar
                        </Button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {query.hasNextPage && (
        <div className={styles.loadMore}>
          <Button variant="secondary" onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </Button>
        </div>
      )}

      <SubsanateObservationModal
        isOpen={Boolean(toSubsanate)}
        onClose={() => setToSubsanate(null)}
        onSuccess={() => {
          setToSubsanate(null);
          void queryClient.invalidateQueries({ queryKey: ['fleet', 'vehicle', vehicleId, 'rio'] });
        }}
        record={toSubsanate ? toOperationalRecord(toSubsanate, vehicleId) : null}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
      />
    </section>
  );
}
