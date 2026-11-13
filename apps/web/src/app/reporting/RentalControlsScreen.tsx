/**
 * EXP-02 — Controles del Mes.
 *
 * Pestañas:
 *  1. Control interno: GET /reporting/rental-control?month=YYYY-MM
 *  2. Resumen por vehículo: GET /reporting/vehicle-monthly?month=YYYY-MM
 *
 * Permiso requerido: REPORT.READ_OPERATIONAL (y REPORT.EXPORT para CSV).
 * Sistema de diseño: Clarity Royal (tokens --color-* y --space-*, EmptyState canónico).
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Download, Calendar, Car, FileSpreadsheet, AlertTriangle, ArrowLeft } from 'lucide-react';
import { Button, LoadingState, EmptyState } from '../../design-system';
import { AppHeader } from '../shared/AppHeader';
import { usePermissions } from '../shared/usePermissions';
import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import {
  useRentalControl,
  useVehicleMonthly,
  useExportReport,
  type RentalControlItem,
  type VehicleMonthlyItem,
} from './hooks/useReporting';
import { formatLimaDateTime, limaToday } from '../shared/lima-time';
import { formatPen } from '../rentals/guarantee-breakdown';
import styles from './RentalControlsScreen.module.css';

type ControlTab = 'control-interno' | 'resumen-vehiculo';

function defaultMonth(): string {
  return limaToday().slice(0, 7);
}

export function RentalControlsScreen() {
  const navigate = useNavigate();
  const { can, ready: permissionsReady } = usePermissions();
  const { context, loading: contextLoading } = useWorkContextForIncidents();

  const [activeTab, setActiveTab] = useState<ControlTab>('control-interno');
  const [month, setMonth] = useState<string>(defaultMonth);

  const canOperational = can('REPORT', 'READ_OPERATIONAL');
  const canExport = can('REPORT', 'EXPORT');

  const queryParams =
    contextLoading || !context || !month || !canOperational
      ? null
      : { companyId: context.companyId, branchId: context.branchId, month };

  const rentalControlQuery = useRentalControl(queryParams);
  const vehicleMonthlyQuery = useVehicleMonthly(queryParams);
  const exportMutation = useExportReport();

  function handleExport() {
    if (!context || !month || exportMutation.isPending) return;
    const type = activeTab === 'control-interno' ? 'rental_control' : 'vehicle_monthly';
    exportMutation.mutate({
      companyId: context.companyId,
      branchId: context.branchId,
      month,
      type,
    });
  }

  if (contextLoading) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Controles del mes" />
        <div className={styles.content}>
          <LoadingState message="Cargando controles operativos…" />
        </div>
      </main>
    );
  }

  if (permissionsReady && !canOperational) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Controles del mes" />
        <div className={styles.content}>
          <EmptyState
            icon={<AlertTriangle size={28} />}
            title="Acceso restringido"
            description="No tienes permiso para consultar los controles operativos del mes (REPORT.READ_OPERATIONAL requerido)."
            action={
              <Button type="button" variant="secondary" onClick={() => navigate('/reportes')}>
                Volver a reportes
              </Button>
            }
          />
        </div>
      </main>
    );
  }

  const isCurrentLoading =
    activeTab === 'control-interno'
      ? rentalControlQuery.isPending
      : vehicleMonthlyQuery.isPending;

  const isCurrentError =
    activeTab === 'control-interno'
      ? rentalControlQuery.isError
      : vehicleMonthlyQuery.isError;

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Controles del mes" />

      <div className={styles.content}>
        {/* Cabecera de la página */}
        <div className={styles.pageHeader}>
          <div className={styles.pageTitleGroup}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => navigate('/reportes')}
                aria-label="Volver a reportes"
              >
                <ArrowLeft size={16} aria-hidden="true" />
              </Button>
              <h1 className={styles.pageTitle}>Controles del mes</h1>
              <span className={styles.readOnlyBadge}>Solo lectura</span>
            </div>
            {context && (
              <p className={styles.pageSubtitle}>
                {context.companyName} · {context.branchName} · Valores calculados en hora de Lima
              </p>
            )}
          </div>

          <div className={styles.headerActions}>
            {/* Selector de mes (America/Lima) */}
            <div className={styles.monthSelectorGroup}>
              <Calendar size={16} aria-hidden="true" />
              <label htmlFor="control-month-input" className={styles.monthLabel}>
                Mes
              </label>
              <input
                id="control-month-input"
                type="month"
                className={styles.monthInput}
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                aria-label="Seleccionar mes de control"
              />
            </div>

            {/* Pestañas de control */}
            <div className={styles.tabBar} role="tablist" aria-label="Pestañas de control">
              <button
                type="button"
                id="tab-control-interno"
                role="tab"
                aria-selected={activeTab === 'control-interno'}
                aria-controls="panel-control-interno"
                className={`${styles.tab} ${activeTab === 'control-interno' ? styles.tabActive : ''}`}
                onClick={() => setActiveTab('control-interno')}
              >
                Control interno
              </button>
              <button
                type="button"
                id="tab-resumen-vehiculo"
                role="tab"
                aria-selected={activeTab === 'resumen-vehiculo'}
                aria-controls="panel-resumen-vehiculo"
                className={`${styles.tab} ${activeTab === 'resumen-vehiculo' ? styles.tabActive : ''}`}
                onClick={() => setActiveTab('resumen-vehiculo')}
              >
                Resumen por vehículo
              </button>
            </div>

            {/* Botón de exportación CSV */}
            {canExport && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleExport}
                disabled={!month || exportMutation.isPending || isCurrentLoading}
                loading={exportMutation.isPending}
                aria-label="Exportar datos de la pestaña actual como CSV"
                className={styles.exportButton}
              >
                <Download size={14} aria-hidden="true" />
                Exportar CSV
              </Button>
            )}
          </div>
        </div>

        {/* Contenido de las pestañas */}
        {isCurrentLoading ? (
          <LoadingState message="Cargando datos del periodo seleccionado…" />
        ) : isCurrentError ? (
          <EmptyState
            icon={<AlertTriangle size={28} />}
            title="Error al consultar controles"
            description="No pudimos recuperar los datos de control para el mes seleccionado. Intenta nuevamente."
            action={
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  if (activeTab === 'control-interno') void rentalControlQuery.refetch();
                  else void vehicleMonthlyQuery.refetch();
                }}
              >
                Reintentar
              </Button>
            }
          />
        ) : activeTab === 'control-interno' ? (
          <RentalControlTabPanel data={rentalControlQuery.data?.items ?? []} />
        ) : (
          <VehicleMonthlyTabPanel
            vehicles={vehicleMonthlyQuery.data?.vehicles ?? []}
            totalVehicles={vehicleMonthlyQuery.data?.totalVehicles ?? 0}
          />
        )}
      </div>
    </main>
  );
}

/** Panel Tab 1: Control interno de alquileres */
function RentalControlTabPanel({ data }: { data: RentalControlItem[] }) {
  if (data.length === 0) {
    return (
      <EmptyState
        icon={<FileSpreadsheet size={28} />}
        title="Sin alquileres en el mes"
        description="No hay alquileres registrados en el periodo seleccionado para esta sede."
      />
    );
  }

  return (
    <div id="panel-control-interno" role="tabpanel" aria-labelledby="tab-control-interno" className={styles.card}>
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>Control interno de alquileres</h2>
        <span className={styles.cardCount}>{data.length} alquiler(es) registrado(s)</span>
      </div>

      <div className={styles.tableContainer}>
        <table className={styles.table}>
          <caption className="sr-only">Detalle de control interno de alquileres del mes</caption>
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">Vehículo</th>
              <th scope="col">Cliente</th>
              <th scope="col">Contacto</th>
              <th scope="col" className={styles.num}>Días</th>
              <th scope="col">Período</th>
              <th scope="col" className={styles.num}>Alquiler</th>
              <th scope="col" className={styles.num}>Garantía pactada</th>
              <th scope="col" className={styles.num}>Garantía depositada</th>
              <th scope="col" className={styles.num}>Total pactado</th>
              <th scope="col">Medio de pago</th>
              <th scope="col">Comprobantes</th>
              <th scope="col">Evidencias</th>
              <th scope="col">Daños</th>
              <th scope="col">Observaciones</th>
            </tr>
          </thead>
          <tbody>
            {data.map((item) => (
              <tr key={item.rentalId}>
                <td>
                  <Link to={`/alquileres/${item.rentalId}/expediente`} className={styles.link}>
                    {item.code}
                  </Link>
                </td>
                <td>{item.vehiclePlate} — {item.vehicleModel}</td>
                <td>{item.customerName} ({item.customerDocumentNumber})</td>
                <td>{item.customerContact}</td>
                <td className={styles.num}>{item.daysCount}</td>
                <td>
                  {formatLimaDateTime(item.startAt)} al {formatLimaDateTime(item.endAt)}
                </td>
                <td className={styles.num}>{formatPen(item.rentalAmount)}</td>
                <td className={styles.num}>{formatPen(item.depositAmount)}</td>
                <td className={styles.num}>
                  {item.depositedAmount != null ? formatPen(item.depositedAmount) : '—'}
                </td>
                <td className={styles.num}>{formatPen(item.totalCost)}</td>
                <td>{item.paymentMethod}</td>
                <td>
                  <span className={item.receiptsValidated ? styles.badgeSuccess : styles.badgeMuted}>
                    {item.receiptsValidated ? 'Conforme' : 'Pendiente'}
                  </span>
                </td>
                <td>
                  <span className={item.evidenceComplete ? styles.badgeSuccess : styles.badgeMuted}>
                    {item.evidenceComplete ? 'Completa' : 'Incompleta'}
                  </span>
                </td>
                <td>
                  <span className={item.damagesResolved ? styles.badgeSuccess : styles.badgeMuted}>
                    {item.damagesResolved ? 'Resueltos' : 'Pendientes'}
                  </span>
                </td>
                <td>{item.observations ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Panel Tab 2: Resumen por vehículo */
function VehicleMonthlyTabPanel({
  vehicles,
  totalVehicles,
}: {
  vehicles: VehicleMonthlyItem[];
  totalVehicles: number;
}) {
  if (vehicles.length === 0) {
    return (
      <EmptyState
        icon={<Car size={28} />}
        title="Sin vehículos en el mes"
        description="No se encontraron vehículos registrados para el periodo seleccionado."
      />
    );
  }

  return (
    <div id="panel-resumen-vehiculo" role="tabpanel" aria-labelledby="tab-resumen-vehiculo" className={styles.card}>
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>Resumen mensual por vehículo</h2>
        <span className={styles.cardCount}>{totalVehicles} vehículo(s) analizado(s)</span>
      </div>

      <div className={styles.vehiclesList}>
        {vehicles.map((veh) => (
          <div key={veh.vehicleId} className={styles.vehicleCard}>
            <div className={styles.vehicleHeader}>
              <div>
                <span className={styles.vehiclePlate}>{veh.plate}</span>
                <span className={styles.vehicleModel}>{veh.brand} {veh.model}</span>
              </div>
              <span className={styles.vehicleCountBadge}>
                {veh.rentalsCount} alquiler(es)
              </span>
            </div>

            {veh.rentalsCount === 0 || veh.rentals.length === 0 ? (
              <p className={styles.emptyVehicleNotice}>Sin alquileres en el mes para este vehículo.</p>
            ) : (
              <div className={styles.tableContainer}>
                <table className={styles.table}>
                  <caption className="sr-only">Alquileres del vehículo {veh.plate}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Código</th>
                      <th scope="col">Cliente</th>
                      <th scope="col">Inicio</th>
                      <th scope="col">Devolución prevista</th>
                      <th scope="col">Devolución real</th>
                      <th scope="col">Plan</th>
                      <th scope="col">Observaciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {veh.rentals.map((r) => (
                      <tr key={r.rentalId}>
                        <td>
                          <Link to={`/alquileres/${r.rentalId}/expediente`} className={styles.link}>
                            {r.code}
                          </Link>
                        </td>
                        <td>{r.customerName}</td>
                        <td>{formatLimaDateTime(r.startAt)}</td>
                        <td>{formatLimaDateTime(r.endAt)}</td>
                        <td>
                          {r.actualReturnAt ? formatLimaDateTime(r.actualReturnAt) : 'En curso'}
                        </td>
                        <td>{r.planName}</td>
                        <td>{r.observations ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
