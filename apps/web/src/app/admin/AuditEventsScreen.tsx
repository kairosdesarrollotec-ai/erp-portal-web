import { useState } from 'react';
import { useAuditEvents } from './useAuditEvents';
import { AppHeader } from '../shared/AppHeader';
import { Button, LoadingState } from '../../design-system';
import styles from './AuditEventsScreen.module.css';
import { formatLimaDateTime, limaDateToInstant, limaEndOfDayInstant, toLimaDateOnly } from '../shared/lima-time';

const ENTITY_TYPE_LABELS: Record<string, string> = {
  rental: 'Alquileres y devoluciones',
  incident: 'Incidencias',
  vehicle: 'Flota / Vehículos',
  hr_administration: 'Personal / RR.HH.',
  recruitment: 'Reclutamiento',
  attendance: 'Asistencia',
  reporting: 'Reportes',
  admin_user_assignment: 'Usuarios y asignaciones',
  reservation: 'Reservas',
  inquiry: 'Consultas',
  auth: 'Autenticación',
  rental_deposit: 'Garantías',
  work_context: 'Selección de contexto',
};

export function formatEventSummary(event: { action: string; changes?: unknown }): string {
  const c = (event.changes && typeof event.changes === 'object' ? event.changes : {}) as Record<string, unknown>;
  switch (event.action) {
    case 'RETURN_CLOSED':
      return 'Devolución cerrada · vehículo disponible';
    case 'RETURN_FINANCIAL_CLOSED':
      if (c.refundAmount != null && c.retainedAmount != null) {
        return `Liquidación final de garantía · Reembolso: S/ ${Number(c.refundAmount).toFixed(2)}, Retenido: S/ ${Number(c.retainedAmount).toFixed(2)}`;
      }
      return 'Liquidación final de garantía';
    case 'SERIOUS_BREACH_REGISTERED':
      return c.penaltyAmount != null
        ? `Falta grave registrada · garantía retenida S/ ${Number(c.penaltyAmount).toFixed(2)}`
        : 'Falta grave registrada · garantía retenida';
    case 'RENTAL_CREATED':
      return 'Alquiler registrado';
    case 'RENTAL_CONFIRMED':
      return 'Alquiler confirmado y formalizado';
    case 'RENTAL_DELIVERED':
      return 'Vehículo entregado al cliente';
    case 'RENTAL_EXTENSION_REQUESTED':
      return 'Solicitud de ampliación registrada';
    case 'RENTAL_EXTENSION_APPROVED':
      return 'Ampliación de alquiler aprobada';
    case 'RENTAL_EXTENSION_REJECTED':
      return 'Ampliación de alquiler rechazada';
    case 'RETURN_RECEIVED_PROVISIONAL':
      return 'Recepción provisional de vehículo registrada';
    case 'RETURN_ALCOHOL_TEST_REGISTERED':
      return c.result ? `Prueba de alcoholímetro: ${String(c.result)}` : 'Prueba de alcoholímetro registrada';
    case 'RETURN_INSPECTION_COMPLETED':
      return 'Inspección de devolución completada';
    case 'RETURN_LEGAL_ESCALATED':
      return 'Devolución escalada a asesoría legal';
    case 'VEHICLE_CREATED':
      return c.plate ? `Vehículo registrado en flota (${String(c.plate)})` : 'Vehículo registrado en flota';
    case 'VEHICLE_UPDATED':
      return c.plate ? `Vehículo actualizado (${String(c.plate)})` : 'Vehículo actualizado';
    case 'VEHICLE_STATUS_UPDATED':
      return c.to ? `Estado de vehículo cambiado a ${String(c.to)}` : 'Estado de vehículo actualizado';
    case 'INCIDENT_CREATED':
      return c.type ? `Incidencia registrada (${String(c.type)})` : 'Incidencia registrada';
    case 'INCIDENT_RESOLVED':
      return 'Incidencia resuelta';
    case 'INCIDENT_ESCALATED_LEGAL':
      return 'Incidencia derivada a vía legal';
    case 'RESERVATION_CREATED':
      return 'Reserva registrada';
    case 'RESERVATION_CONFIRMED':
      return 'Reserva confirmada';
    case 'RESERVATION_CANCELLED':
      return 'Reserva cancelada';
    case 'INQUIRY_CREATED':
      return 'Consulta registrada';
    case 'INQUIRY_QUOTED':
      return 'Cotización enviada al cliente';
    case 'INQUIRY_CONVERTED':
      return 'Consulta convertida a alquiler';
    case 'REPORT_EXPORTED':
      return 'Reporte operacional exportado';
    case 'USER_ASSIGNED':
      return 'Usuario asignado a empresa/sede';
    case 'LOGIN_ATTEMPT':
      return 'Inicio de sesión en el sistema';
    default:
      return event.action.replace(/_/g, ' ').toLowerCase();
  }
}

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
                        <p className={styles.eventSummary}>{formatEventSummary(event)}</p>
                        {event.changes ? (
                          <details className={styles.changesDetails}>
                            <summary className={styles.changesSummary}>Ver detalle técnico</summary>
                            <pre className={styles.changesPre}>{JSON.stringify(event.changes, null, 2)}</pre>
                          </details>
                        ) : null}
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
