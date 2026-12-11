import { HoldCountdownBadge } from './ReservationHoldPanel';
import { Link, useNavigate } from 'react-router-dom';
import { ActorStamp } from '../shared/actors/ActorStamp';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { CalendarCheck, Search, Info, Plus } from 'lucide-react';
import { useReservationsList } from './useReservationsList';
import { ResponsibleFilter } from '../shared/actors/ResponsibleFilter';
import { RESERVATION_STATUS_LABELS, type ReservationStatus } from './reservation-status';
import { AppHeader } from '../shared/AppHeader';
import { Button, LoadingState, EmptyState } from '../../design-system';
import styles from './ReservationsListScreen.module.css';
import { formatLimaDate } from '../shared/lima-time';

/**
 * RES-01 - Bandeja de Reservas. Fuente: PANTALLAS-V3-B-RESERVA.md,
 * prototipo aprobado PROTO-RES-01-BANDEJA (READY, desktop). Estados:
 * READY, LOADING, EMPTY, RECOVERABLE_ERROR (contrato punto 9).
 */
export function ReservationsListScreen() {
  const canViewActors = useCanViewActors();
  const { state, reservations, totalCount, responsibleOptions, context, filters, setFilters } = useReservationsList();
  const navigate = useNavigate();

  return (
    <main className={styles.wrapper}>
      <AppHeader
        pageTitle="Reservas"
        actions={
          <Button
            type="button"
            variant="primary"
            onClick={() => navigate('/consultas', { state: context ?? undefined })}
            title="Una reserva nace de una Consulta: elige la consulta cotizada y usa «Reservar este vehículo»."
          >
            <Plus size={16} aria-hidden="true" />
            Nueva reserva (desde Consulta)
          </Button>
        }
      />

      <div className={styles.content}>
        <div className={styles.helperBanner}>
          <Info size={16} className={styles.helperIcon} aria-hidden="true" />
          <p className={styles.helperText}>
            Toda reserva nace de una Consulta. Para crear una, abre la consulta cotizada del cliente y reserva el vehículo.
          </p>
        </div>

        {(state === 'READY' || state === 'EMPTY' || totalCount > 0) && (
          <div className={styles.filters}>
            <input
              type="text"
              className={styles.filterInput}
              placeholder="Buscar por cliente o vehículo"
              aria-label="Filtrar por cliente o vehículo"
              value={filters.query}
              onChange={(event) => setFilters({ ...filters, query: event.target.value })}
            />
            <select
              className={styles.filterInput}
              aria-label="Filtrar por estado"
              value={filters.status}
              onChange={(event) => setFilters({ ...filters, status: event.target.value as ReservationStatus | '' })}
            >
              <option value="">Todos los estados</option>
              {(Object.keys(RESERVATION_STATUS_LABELS) as ReservationStatus[]).map((status) => (
                <option key={status} value={status}>
                  {RESERVATION_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
            <ResponsibleFilter
              className={styles.filterInput}
              value={filters.createdBy}
              options={responsibleOptions}
              onChange={(createdBy) => setFilters({ ...filters, createdBy })}
            />
          </div>
        )}

        {state === 'LOADING' && <LoadingState message="Cargando reservas…" />}

        {state === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText}>
            No pudimos cargar la bandeja de reservas. Intenta de nuevo en unos segundos.
          </p>
        )}

        {state === 'EMPTY' && (
          <EmptyState
            icon={<CalendarCheck size={28} />}
            title="Sin reservas registradas"
            description="Todavía no hay reservas registradas."
            action={
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => navigate('/consultas', { state: context ?? undefined })}
              >
                Ir a Consultas para reservar
              </Button>
            }
          />
        )}

        {state === 'READY' && reservations.length === 0 && (
          <EmptyState
            icon={<Search size={28} />}
            title="Sin resultados"
            description="Ninguna reserva coincide con los filtros."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFilters({ query: '', status: '', createdBy: '' })}
              >
                Limpiar filtros
              </Button>
            }
          />
        )}

        {state === 'READY' && reservations.length > 0 && (
          <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Vehículo</th>
                <th>Fechas</th>
                <th>Empresa</th>
                <th>Estado</th>
                {canViewActors && <th>Registrado por</th>}
              </tr>
            </thead>
            <tbody>
              {reservations.map((reservation) => (
                <tr
                  key={reservation.id}
                  className={styles.row}
                  onClick={() =>
                    navigate(`/reservas/${reservation.id}`, {
                      state: context ?? undefined,
                    })
                  }
                >
                  <td data-label="Cliente">{reservation.customer.name}</td>
                  <td data-label="Vehículo">{reservation.vehicle.label}</td>
                  <td data-label="Fechas">
                    {formatLimaDate(reservation.startAt)} –{' '}
                    {formatLimaDate(reservation.endAt)}
                  </td>
                  <td data-label="Empresa">{context?.companyName ?? '—'}</td>
                  <td data-label="Estado">
                    <span className={`${styles.badge} ${styles[`badge_${reservation.status}`]}`}>
                      {RESERVATION_STATUS_LABELS[reservation.status]}
                    </span>
                    <HoldCountdownBadge reservation={reservation} />
                    {reservation.status === 'DRAFT' && (
                      <Link
                        to={`/reservas/${reservation.id}`}
                        state={context ?? undefined}
                        className={styles.continueButton}
                        onClick={(event: React.MouseEvent) => event.stopPropagation()}
                      >
                        Continuar
                      </Link>
                    )}
                  </td>
                  {canViewActors && (
                    <td data-label="Registrado por">
                      <ActorStamp
                        actor={reservation.registradoPor}
                        email={reservation.createdByEmail}
                        name={reservation.createdByName}
                        at={reservation.registradoEn ?? reservation.createdAt}
                      />
                    </td>
                  )}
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
