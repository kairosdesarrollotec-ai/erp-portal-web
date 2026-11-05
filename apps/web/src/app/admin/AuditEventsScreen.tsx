import { useState } from 'react';
import { useAuditEvents } from './useAuditEvents';
import { AppHeader } from '../shared/AppHeader';
import { Button, LoadingState } from '../../design-system';
import styles from './AuditEventsScreen.module.css';
import { formatLimaDateTime, limaDateToInstant, limaEndOfDayInstant, toLimaDateOnly } from '../shared/lima-time';

const ENTITY_TYPE_LABELS: Record<string, string> = {
  admin_user_assignment: 'Usuarios y asignaciones',
  reservation: 'Reservas',
  inquiry: 'Consultas',
  work_context: 'Selección de contexto',
  auth: 'Autenticación',
  rental: 'Alquileres',
  incident: 'Incidencias',
  vehicle: 'Flota / Vehículos',
  hr_administration: 'Personal / RR.HH.',
  recruitment: 'Reclutamiento',
  attendance: 'Asistencia',
  rental_deposit: 'Garantías',
};

/**
 * ADM-04 - Auditoría administrativa. Fuente: PANTALLAS-V2-B-SOPORTE.md.
 * Solo lectura (contrato punto 7: "Ninguna de escritura") - sin botones
 * de editar/eliminar en ninguna fila (criterio de aceptación punto 14).
 * Estados READY, LOADING, EMPTY (contrato punto 9).
 */
export function AuditEventsScreen() {
  const { state, events, filter, applyFilter } = useAuditEvents();
  const [entityType, setEntityType] = useState(filter.entityType ?? '');
  const [dateFrom, setDateFrom] = useState(toLimaDateOnly(filter.dateFrom));
  const [dateTo, setDateTo] = useState(toLimaDateOnly(filter.dateTo));

  function handleApplyFilter() {
    applyFilter({
      entityType: entityType || undefined,
      dateFrom: dateFrom ? (limaDateToInstant(dateFrom) ?? undefined) : undefined,
      dateTo: dateTo ? (limaEndOfDayInstant(dateTo) ?? undefined) : undefined,
    });
  }

  function handleClearFilter() {
    setEntityType('');
    setDateFrom('');
    setDateTo('');
    applyFilter({});
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Auditoría administrativa" />

      <div className={styles.content}>
        <section className={styles.filters}>
          <label className={styles.field}>
            <span>Tipo de cambio</span>
            <select className={styles.input} value={entityType} onChange={(event) => setEntityType(event.target.value)}>
              <option value="">Todos</option>
              {Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Desde</span>
            <input
              className={styles.input}
              type="date"
              value={dateFrom}
              onChange={(event) => setDateFrom(event.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span>Hasta</span>
            <input className={styles.input} type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
          </label>
          <div className={styles.filterActions}>
            <Button type="button" variant="primary" size="sm" onClick={handleApplyFilter}>
              Filtrar
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={handleClearFilter}>
              Limpiar
            </Button>
          </div>
        </section>

        {state === 'LOADING' && <LoadingState message="Cargando historial…" />}

        {state === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText}>No pudimos cargar el historial de auditoría. Intenta de nuevo en unos segundos.</p>
        )}

        {state === 'EMPTY' && <p className={styles.statusText}>No hay eventos que coincidan con este filtro.</p>}

        {state === 'READY' && (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Actor</th>
                  <th>Fecha/hora</th>
                  <th>Tipo</th>
                  <th>Acción</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const actorDisplay = event.actorName
                    ? `${event.actorName}${event.actorEmail ? ` (${event.actorEmail})` : ''}`
                    : (event.actorEmail ?? 'Sistema');
                  return (
                    <tr key={event.id} className={styles.row}>
                      <td data-label="Actor">{actorDisplay}</td>
                      <td data-label="Fecha/hora">{formatLimaDateTime(event.createdAt)}</td>
                      <td data-label="Tipo">{ENTITY_TYPE_LABELS[event.entityType] ?? event.entityType}</td>
                      <td data-label="Acción">{event.action}</td>
                      <td data-label="Detalle" className={styles.detailCell}>
                        {event.changes ? (
                          <details className={styles.changesDetails}>
                            <summary className={styles.changesSummary}>Ver detalle técnico</summary>
                            <pre className={styles.changesPre}>{JSON.stringify(event.changes, null, 2)}</pre>
                          </details>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
