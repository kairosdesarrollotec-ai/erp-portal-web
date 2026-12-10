import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ActorStamp } from '../shared/actors/ActorStamp';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { useRentalsList } from './useRentalsList';
import { ResponsibleFilter } from '../shared/actors/ResponsibleFilter';
import { urgencyFor } from '../shared/urgency';
import { UrgencyBadge } from '../shared/UrgencyBadge';
import { RENTAL_STATUS_LABELS, rentalStageForStatus, rentalWizardPathForStatus } from './rental-status';
import { type RentalResponse } from './rentals-client';
import { AppHeader } from '../shared/AppHeader';
import { useIncidentPermissions } from '../incidents/incident-permissions';
import { usePermissions } from '../shared/usePermissions';
import { SeriousBreachModal } from './SeriousBreachModal';
import { LoadingState, Button } from '../../design-system';
import styles from './RentalsListScreen.module.css';

/**
 * ALQ-01 - Bandeja de Alquileres. Fuente: PANTALLAS-V3-B-ALQUILER.md.
 * Tabla (desktop) / tarjetas (movil, via CSS) con Cliente, Vehiculo, Etapa,
 * Empresa. El boton "Continuar" por fila lleva directo a la etapa del
 * asistente de Entrega donde se quedo el expediente. No hay boton
 * "Nuevo alquiler": todo alquiler nace de una Consulta (CON-04 ->
 * "Convertir a Alquiler").
 */
export function RentalsListScreen() {
  const canViewActors = useCanViewActors();
  const { state, rentals, context, reload, createdBy, setCreatedBy, responsibleOptions } = useRentalsList();
  const navigate = useNavigate();
  const { can: canIncident } = useIncidentPermissions();
  const { can } = usePermissions();
  const canReportBreach = can('RENTAL', 'REPORT_EXTENSION_BREACH');

  const [breachTarget, setBreachTarget] = useState<RentalResponse | null>(null);

  function openRental(rental: (typeof rentals)[number]) {
    // ACTIVE ya no pertenece al asistente de Entrega: el alquiler en curso se
    // devuelve desde el modulo Devolucion (ALQ-10 -> DEV-02/DEV-01).
    if (rental.status === 'RETURN_IN_PROGRESS') {
      navigate('/devoluciones', { state: context ?? undefined });
      return;
    }
    if (rental.status === 'ACTIVE' || rental.status === 'EXTENSION_PENDING') {
      // ALQ-10: alquiler activo (resumen, garantia, ampliacion, GPS, acciones).
      navigate(`/alquileres/${rental.id}`, { state: context ?? undefined });
      return;
    }
    navigate(rentalWizardPathForStatus(rental.id, rental.status), { state: context ?? undefined });
  }

  /** ALQ-10 -> DEV-02: "Iniciar devolucion" en 1 accion (PANTALLAS-V3-B-DEVOLUCION.md). */
  function startReturn(rental: (typeof rentals)[number]) {
    navigate(`/devoluciones/recepcion/${rental.id}`, { state: context ?? undefined });
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Alquileres" />

      <div className={styles.content}>
        {can('RENTAL', 'READ') && (
          <p>
            <Link to="/alquileres/correlativos" state={context ?? undefined} className={styles.secondaryLink} data-testid="contract-sequences-link">
              Correlativos de contrato de la sede
            </Link>
          </p>
        )}
        {(state === 'READY' || createdBy !== '') && (
          <div className={styles.filters}>
            <ResponsibleFilter className={styles.filterInput} value={createdBy} options={responsibleOptions} onChange={setCreatedBy} />
          </div>
        )}
        {state === 'LOADING' && <LoadingState message="Cargando alquileres…" />}

        {state === 'RECOVERABLE_ERROR' && (
          <p className={styles.statusText}>
            No pudimos cargar la bandeja de alquileres. Intenta de nuevo en unos segundos.
          </p>
        )}

        {state === 'EMPTY' && <p className={styles.statusText}>Todavía no hay alquileres registrados.</p>}

        {state === 'READY' && (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Vehículo</th>
                  <th>Etapa</th>
                  <th>Empresa</th>
                  {canViewActors && <th>Registrado por</th>}
                  <th />
                </tr>
              </thead>
              <tbody>
                {rentals.map((rental) => {
                  const stage = rentalStageForStatus(rental.status);
                  // Solo alquileres en uso (el vehiculo aun no regresa); cerrados y cancelados no se colorean.
                  const inUse = rental.status === 'ACTIVE' || rental.status === 'EXTENSION_PENDING' || rental.status === 'RETURN_IN_PROGRESS';
                  const urgency = urgencyFor(rental.expectedEndAt, inUse);
                  return (
                    <tr key={rental.id} className={styles.row} data-urgency={urgency ?? undefined} onClick={() => openRental(rental)}>
                      <td data-label="Cliente">{rental.customerName}</td>
                      <td data-label="Vehículo">
                        {rental.vehicleBrand} {rental.vehicleModel} - {rental.vehiclePlate}
                      </td>
                      <td data-label="Etapa">
                        <span className={`${styles.badge} ${styles[`badge_${rental.status}`] ?? ''}`}>
                          {RENTAL_STATUS_LABELS[rental.status]}
                        </span>
                        <UrgencyBadge level={urgency} />
                        {rental.hasExtensionBreach && (
                          <span className={`${styles.badge} ${styles.badge_BREACH}`} data-testid={`rental-breach-${rental.id}`}>
                            Incumplimiento grave
                          </span>
                        )}
                        {rental.hasExtensionBreach && (rental.status === 'ACTIVE' || rental.status === 'RETURN_IN_PROGRESS') && (
                          <span className={`${styles.badge} ${styles.badge_BREACH}`} data-testid={`rental-guarantee-retained-${rental.id}`}>
                            Garantía retenida por falta grave
                          </span>
                        )}
                        {stage && (
                          <div className={styles.progressTrack} aria-hidden="true">
                            <div className={styles.progressFill} style={{ width: `${(stage / 5) * 100}%` }} />
                          </div>
                        )}
                      </td>
                      <td data-label="Empresa">{context?.companyName ?? '—'}</td>
                      {canViewActors && (
                        <td data-label="Registrado por">
                          <ActorStamp
                            actor={(rental as typeof rental & { registradoPor?: { id: string; nombre: string } | null }).registradoPor}
                            name={rental.createdByName}
                            at={(rental as typeof rental & { registradoEn?: string | null }).registradoEn ?? rental.createdAt}
                          />
                        </td>
                      )}
                      <td>
                        {rental.status === 'ACTIVE' && (
                          <Button
                            variant="primary"
                            aria-label={`Iniciar devolución de ${rental.vehiclePlate}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              startReturn(rental);
                            }}
                          >
                            Iniciar devolución
                          </Button>
                        )}
                        {rental.status === 'RETURN_IN_PROGRESS' && (
                          <Button
                            variant="primary"
                            aria-label={`Continuar devolución de ${rental.vehiclePlate}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              openRental(rental);
                            }}
                          >
                            Continuar devolución
                          </Button>
                        )}
                        {(rental.status === 'ACTIVE' || rental.status === 'EXTENSION_PENDING' || rental.status === 'RETURN_IN_PROGRESS') &&
                          canIncident('VIEW') && (
                            // ALQ-10 -> INC-01: incidencias del expediente (ver o registrar).
                            <Link
                              to={`/incidencias?rentalId=${rental.id}`}
                              state={context ?? undefined}
                              className={styles.secondaryLink}
                              aria-label={`Ver o registrar incidencias de ${rental.vehiclePlate}`}
                              onClick={(event) => event.stopPropagation()}
                            >
                              Ver/Registrar incidencias
                            </Link>
                          )}
                        {rental.status === 'EXTENSION_PENDING' && canReportBreach && (
                          // UC-ALQ-006b / BR-ALQ-013 — solo Gerencia (RENTAL.REPORT_EXTENSION_BREACH).
                          <Button
                            variant="danger"
                            aria-label={`Registrar falta grave de ampliación de ${rental.vehiclePlate}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              setBreachTarget(rental);
                            }}
                          >
                            Registrar falta grave
                          </Button>
                        )}
                        {rental.status !== 'CLOSED' &&
                          rental.status !== 'CANCELLED' &&
                          rental.status !== 'ACTIVE' &&
                          rental.status !== 'RETURN_IN_PROGRESS' && (
                            <Button
                              variant="primary"
                              onClick={(event) => {
                                event.stopPropagation();
                                openRental(rental);
                              }}
                            >
                              Continuar
                            </Button>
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

      {breachTarget && context && (
        <SeriousBreachModal
          open={breachTarget !== null}
          rental={breachTarget}
          companyId={context.companyId}
          branchId={context.branchId}
          onClose={() => setBreachTarget(null)}
          onSuccess={() => {
            setBreachTarget(null);
            void reload();
          }}
        />
      )}
    </main>
  );
}
