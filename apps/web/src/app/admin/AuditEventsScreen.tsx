import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { ActorLabel } from '../shared/actors/ActorLabel';
import { formatActorInline } from '../shared/actors/actor-display';
import { useAuditEvents } from './useAuditEvents';
import type { AuditEvent } from './audit-events-client';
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
  return: 'Devoluciones',
  rental_deposit: 'Garantías',
  work_context: 'Selección de contexto',
  auth: 'Autenticación',
  evidence_deletion_request: 'Eliminación de evidencia',
  role: 'Roles y permisos',
  vacancy: 'Vacantes',
  candidate: 'Candidatos',
  interview: 'Entrevistas',
  onboarding: 'Incorporación',
  employee: 'Personal',
  hr_area: 'Áreas de RR.HH.',
  field_trip: 'Salidas a campo',
  hr_document: 'Documentos institucionales',
  memo: 'Memorándums',
};

const ACTION_LABELS: Record<string, string> = {
  VEHICLE_CREATED: 'Vehículo registrado',
  VEHICLE_UPDATED: 'Vehículo actualizado',
  RENTAL_CREATED: 'Alquiler creado',
  RENTAL_DELIVERED: 'Vehículo entregado',
  RENTAL_CANCELLED: 'Alquiler cancelado',
  RENTAL_EXTENDED: 'Alquiler ampliado',
  EXTENSION_REQUESTED: 'Ampliación solicitada',
  EXTENSION_APPROVED: 'Ampliación aprobada',
  EXTENSION_REJECTED: 'Ampliación rechazada',
  RETURN_PROVISIONAL_RECEIVED: 'Recepción provisional',
  RETURN_INSPECTION_COMPLETED: 'Inspección completada',
  RETURN_FINANCIAL_CLOSED: 'Cierre financiero',
  RETURN_CLOSED: 'Devolución cerrada',
  RETURN_FUEL_PENALTY_ADJUSTED: 'Penalidad de combustible ajustada',
  RETURN_LATE_CHARGE_ADJUSTED: 'Cargo por retraso ajustado',
  INCIDENT_REGISTERED: 'Incidencia registrada',
  INCIDENT_SEVERITY_ASSESSED: 'Severidad evaluada',
  INCIDENT_CLOSED: 'Incidencia cerrada',
  RESERVATION_CREATED: 'Reserva creada',
  RESERVATION_CONFIRMED: 'Reserva confirmada',
  RESERVATION_CANCELLED: 'Reserva cancelada',
  INQUIRY_CREATED: 'Consulta creada',
  INQUIRY_CONVERTED: 'Consulta convertida',
  INQUIRY_CLOSED: 'Consulta cerrada',
  USER_ASSIGNMENT_CREATED_OR_REACTIVATED: 'Asignación creada o reactivada',
  USER_ASSIGNMENT_REVOKED: 'Asignación revocada',
  USER_ROLE_CHANGED: 'Rol de usuario cambiado',
  USER_MFA_RESET: 'Autenticador (MFA) reiniciado',
  LOGIN_ATTEMPT: 'Intento de inicio de sesión',
  LOGIN_SUCCESS: 'Inicio de sesión exitoso',
  LOGIN_FAILURE_ALERT: 'Alerta de fallos de acceso',
  WORK_CONTEXT_SELECTED: 'Contexto de trabajo seleccionado',
  EVIDENCE_DELETION_REQUESTED: 'Eliminación de evidencia solicitada',
  EVIDENCE_DELETION_APPROVED: 'Eliminación de evidencia aprobada',
  EVIDENCE_DELETION_REJECTED: 'Eliminación de evidencia rechazada',
  ROLE_CREATED: 'Rol creado',
  ROLE_RENAMED: 'Rol renombrado',
  ROLE_DEACTIVATED: 'Rol desactivado',
  PERMISSIONS_UPDATED: 'Permisos actualizados',
  EMPLOYEE_CREATED: 'Empleado registrado',
  EMPLOYEE_UPDATED: 'Empleado actualizado',
  HR_AREA_CREATED: 'Área creada',
  HR_AREA_ACTIVATED: 'Área activada',
  HR_AREA_DEACTIVATED: 'Área desactivada',
  HR_AREA_FUNCTIONS_UPDATED: 'Funciones permanentes de área actualizadas',
  EMPLOYMENT_TERMINATED: 'Término laboral registrado',
  FIELD_TRIP_REQUESTED: 'Salida a campo solicitada',
  FIELD_TRIP_AUTHORIZED: 'Salida a campo autorizada',
  FIELD_TRIP_REJECTED: 'Salida a campo rechazada',
  MEMO_GENERATED: 'Memorándum generado',
  OPERATIONAL_OBSERVATION_SUBSANATED: 'Observación operativa subsanada',
};

const FIELD_LABELS: Record<string, string> = {
  brand: 'Marca',
  model: 'Modelo',
  year: 'Año',
  color: 'Color',
  category: 'Categoría',
  dailyRate: 'Tarifa diaria',
  depositMinimum: 'Garantía mínima',
  passengerCapacity: 'Capacidad de pasajeros',
  fuelPrice: 'Precio de combustible',
  fuelPenaltyPerLine: 'Multa de combustible por línea',
  suitableForTrocha: 'Apto para trocha',
  rateNormal: 'Tarifa Plan Normal',
  ratePlus: 'Tarifa Plan Plus',
  rateLibre: 'Tarifa Plan Libre',
  photoUrl: 'Foto del vehículo',
  targetEmail: 'Correo del usuario',
  reason: 'Motivo',
  appliedAmount: 'Monto aplicado',
  calculatedAmount: 'Monto calculado',
  registeredById: 'Registrado por',
  registeredAt: 'Fecha de registro',
  status: 'Estado',
  severity: 'Severidad',
  channel: 'Canal',
  destination: 'Destino',
  plate: 'Placa',
  description: 'Descripción',
  note: 'Nota',
  subsanatedByName: 'Subsanado por',
  subsanatedAt: 'Fecha de subsanación',
  subsanacionAction: 'Acción de subsanación',
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IGNORED_KEYS = new Set([
  'organizationId',
  'operatingCompanyId',
  'branchId',
  'id',
  'firebaseUid',
  'version',
  'subsanatedBy',
  'recordId',
]);

function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return 'vacío';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') {
    if (UUID_REGEX.test(v)) return 'Identificador interno';
    return v;
  }
  return 'Detalle registrado';
}

export function formatEventSummary(event: { action: string; changes?: unknown }): string {
  const c = (event.changes && typeof event.changes === 'object' ? event.changes : {}) as Record<string, unknown>;
  switch (event.action) {
    case 'OPERATIONAL_OBSERVATION_SUBSANATED':
      return c.subsanacionAction
        ? `Observación de Formato 05 (RIO) subsanada · ${String(c.subsanacionAction)}`
        : 'Observación de Formato 05 (RIO) subsanada';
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
      // O-59: antes se mostraba el codigo en minusculas ("rental created"), que lee como ingles.
      // Se usa la etiqueta en espanol del catalogo de acciones; si el codigo aun no esta catalogado,
      // un texto neutro en espanol, sin exponer el codigo tecnico (queda en el detalle tecnico colapsado).
      return ACTION_LABELS[event.action] ?? 'Evento registrado';
  }
}

function renderDiff(key: string, val: unknown): { label: string; text: string } | null {
  if (IGNORED_KEYS.has(key)) return null;
  const label = FIELD_LABELS[key] ?? key;
  if (val && typeof val === 'object' && 'from' in (val as Record<string, unknown>) && 'to' in (val as Record<string, unknown>)) {
    const diff = val as { from: unknown; to: unknown };
    return {
      label,
      text: `de ${formatValue(diff.from)} a ${formatValue(diff.to)}`,
    };
  }
  return {
    label,
    text: formatValue(val),
  };
}

function formatAction(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  return action
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function formatActor(event: AuditEvent): string {
  return formatActorInline({ email: event.actorEmail, name: event.actorName }, 'Sistema');
}

function AuditChangesDetails({ changes }: { changes: Record<string, unknown> | null }) {
  if (!changes || Object.keys(changes).length === 0) return <span>—</span>;
  const items = Object.entries(changes)
    .map(([k, v]) => renderDiff(k, v))
    .filter((item): item is { label: string; text: string } => item !== null);

  if (items.length === 0) return <span>—</span>;

  return (
    <details style={{ cursor: 'pointer' }}>
      <summary style={{ fontWeight: 500, color: 'var(--color-primary, #0284c7)' }}>
        Ver cambios ({items.length})
      </summary>
      <ul style={{ margin: '0.375rem 0 0', paddingLeft: '1.25rem', listStyle: 'disc', fontSize: '0.8125rem' }}>
        {items.map((it, idx) => (
          <li key={idx} style={{ marginBottom: '0.25rem' }}>
            <strong>{it.label}:</strong> {it.text}
          </li>
        ))}
      </ul>
    </details>
  );
}

/**
 * ADM-04 - Auditoría administrativa. Fuente: PANTALLAS-V2-B-SOPORTE.md.
 * Solo lectura (contrato punto 7: "Ninguna de escritura") - sin botones
 * de editar/eliminar en ninguna fila (criterio de aceptación punto 14).
 * Estados READY, LOADING, EMPTY (contrato punto 9).
 */
export function AuditEventsScreen() {
  const canViewActors = useCanViewActors();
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
        {canViewActors && (
          <p>
            <Link to="/admin/auditoria/uso-personal">Ver uso del personal</Link>
          </p>
        )}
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
                {events.map((event) => (
                  <tr key={event.id} className={styles.row}>
                    <td data-label="Actor">
                      <ActorLabel email={event.actorEmail} name={event.actorName} emptyLabel="Sistema" />
                    </td>
                    <td data-label="Fecha/hora">{formatLimaDateTime(event.createdAt)}</td>
                    <td data-label="Tipo">{ENTITY_TYPE_LABELS[event.entityType] ?? event.entityType}</td>
                    <td data-label="Acción">{formatAction(event.action)}</td>
                    <td data-label="Detalle" className={styles.detailCell}>
                      <p className={styles.eventSummary}>{formatEventSummary(event)}</p>
                      <AuditChangesDetails changes={event.changes} />
                      {event.changes ? (
                        <details className={styles.changesDetails}>
                          <summary className={styles.changesSummary}>Ver detalle técnico</summary>
                          <pre className={styles.changesPre}>{JSON.stringify(event.changes, null, 2)}</pre>
                        </details>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
