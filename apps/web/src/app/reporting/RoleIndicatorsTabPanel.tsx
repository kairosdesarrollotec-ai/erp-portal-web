import { LoadingState } from '../../design-system';
import type { RoleIndicatorsResponse } from './hooks/useReporting';
import styles from './ReportsDashboardScreen.module.css';
import panelStyles from './RoleIndicatorsTabPanel.module.css';

export type RoleCategoryFilter = 'ALL' | 'CUSTOMER_SERVICE' | 'ADMINISTRATIVE' | 'OPERATIONAL';

interface Props {
  canReadOwn: boolean;
  canReadTeam: boolean;
  isPending: boolean;
  isError: boolean;
  errorMessage?: string | null;
  data: RoleIndicatorsResponse | undefined;
  roleFilter: RoleCategoryFilter;
  onRoleFilterChange: (role: RoleCategoryFilter) => void;
}

export function RoleIndicatorsTabPanel({
  canReadOwn,
  canReadTeam,
  isPending,
  isError,
  errorMessage,
  data,
  roleFilter,
  onRoleFilterChange,
}: Props) {
  if (!canReadOwn && !canReadTeam) {
    return (
      <div className={styles.accessDenied} role="status">
        <p className={styles.accessDeniedTitle}>Sin acceso a los indicadores por rol</p>
        <p className={styles.accessDeniedBody}>
          Necesitas el permiso REPORT.READ_OWN_INDICATORS o REPORT.READ_TEAM_INDICATORS para ver esta información.
        </p>
      </div>
    );
  }

  if (isPending) return <LoadingState message="Cargando indicadores por rol…" />;
  if (isError) {
    return (
      <p className={styles.statusText} role="alert">
        {errorMessage ?? 'No pudimos cargar los indicadores por rol. Intenta ajustar el rango de fechas.'}
      </p>
    );
  }
  if (!data) return null;

  const { customerService, administrative, operational } = data.indicators;
  const isTeamScope = data.scope === 'TEAM';

  const showCustomerService = (roleFilter === 'ALL' || roleFilter === 'CUSTOMER_SERVICE') && customerService;
  const showAdministrative = (roleFilter === 'ALL' || roleFilter === 'ADMINISTRATIVE') && administrative;
  const showOperational = (roleFilter === 'ALL' || roleFilter === 'OPERATIONAL') && operational;

  return (
    <div aria-label="Indicadores de desempeño por rol">
      <div className={panelStyles.roleFilterBar}>
        <div className={panelStyles.pillGroup} role="group" aria-label="Filtrar por área o rol">
          <button
            type="button"
            className={`${panelStyles.filterPill} ${roleFilter === 'ALL' ? panelStyles.filterPillActive : ''}`}
            onClick={() => onRoleFilterChange('ALL')}
            aria-pressed={roleFilter === 'ALL'}
          >
            Todos los roles
          </button>
          <button
            type="button"
            className={`${panelStyles.filterPill} ${roleFilter === 'CUSTOMER_SERVICE' ? panelStyles.filterPillActive : ''}`}
            onClick={() => onRoleFilterChange('CUSTOMER_SERVICE')}
            aria-pressed={roleFilter === 'CUSTOMER_SERVICE'}
          >
            Atención al cliente
          </button>
          <button
            type="button"
            className={`${panelStyles.filterPill} ${roleFilter === 'ADMINISTRATIVE' ? panelStyles.filterPillActive : ''}`}
            onClick={() => onRoleFilterChange('ADMINISTRATIVE')}
            aria-pressed={roleFilter === 'ADMINISTRATIVE'}
          >
            Administrativo
          </button>
          <button
            type="button"
            className={`${panelStyles.filterPill} ${roleFilter === 'OPERATIONAL' ? panelStyles.filterPillActive : ''}`}
            onClick={() => onRoleFilterChange('OPERATIONAL')}
            aria-pressed={roleFilter === 'OPERATIONAL'}
          >
            Operativo
          </button>
        </div>

        <div
          className={`${panelStyles.scopeBadge} ${isTeamScope ? panelStyles.scopeBadgeTeam : panelStyles.scopeBadgeOwn}`}
          role="status"
        >
          {isTeamScope ? 'Ámbito: Equipo (Sede)' : 'Ámbito: Individual'}
        </div>
      </div>

      {showCustomerService && (
        <section className={panelStyles.roleSection} aria-label="Indicadores de Atención al Cliente">
          <div className={panelStyles.sectionHeader}>
            <h3 className={panelStyles.sectionTitle}>Atención al cliente</h3>
            <span className={panelStyles.sectionBadge}>Consultas y conversión</span>
          </div>

          <div className={panelStyles.grid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </span>
                <span className={styles.kpiLabel}>Consultas atendidas</span>
              </div>
              <p className={styles.kpiValue}>{customerService.inquiriesAttended}</p>
              <p className={styles.kpiSub}>Total de consultas del período</p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <span className={styles.kpiLabel}>Consultas convertidas</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>{customerService.convertedInquiries}</p>
              <p className={styles.kpiSub}>
                Contacto efectivo (reserva o alquiler) · {((customerService.conversionRate ?? 0) * 100).toFixed(1)}% conversión
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconOrange}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                </span>
                <span className={styles.kpiLabel}>Consultas abiertas sin seguimiento</span>
              </div>
              <p className={`${styles.kpiValue} ${customerService.unfollowedOpenInquiries > 0 ? styles.kpiValueOrange : ''}`}>
                {customerService.unfollowedOpenInquiries}
              </p>
              <p className={styles.kpiSub}>Registradas o cotizadas sin interacciones</p>
            </div>
          </div>
        </section>
      )}

      {showAdministrative && (
        <section className={panelStyles.roleSection} aria-label="Indicadores Administrativos">
          <div className={panelStyles.sectionHeader}>
            <h3 className={panelStyles.sectionTitle}>Administrativo</h3>
            <span className={panelStyles.sectionBadge}>Formalización, expedientes y garantías</span>
          </div>

          <div className={panelStyles.grid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconPurple}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                </span>
                <span className={styles.kpiLabel}>Alquileres formalizados</span>
              </div>
              <p className={styles.kpiValue}>{administrative.formalizedRentals}</p>
              <p className={styles.kpiSub}>
                {isTeamScope ? 'Contratos firmados del equipo' : 'Formalizados por el usuario'}
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                </span>
                <span className={styles.kpiLabel}>Expedientes completos al cierre</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>{administrative.closedFilesCompleteness100}</p>
              <p className={styles.kpiSub}>
                {administrative.closedFilesCompleteness100} de {administrative.totalClosedRentals} cerrados con 100% de requisitos
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                </span>
                <span className={styles.kpiLabel}>
                  {isTeamScope ? 'Devoluciones cerradas en 24 h' : 'Cerradas por el usuario'}
                </span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>{administrative.returnsClosedWithin24h}</p>
              <p className={styles.kpiSub}>
                {administrative.returnsClosedWithin24h} de {administrative.returnsEvaluated} en plazo (
                {((administrative.returnsClosedWithin24hRate ?? 0) * 100).toFixed(1)}%) · {administrative.returnsWithoutReferenceDate} sin fecha ref.
              </p>
            </div>
          </div>

          <div className={panelStyles.subSection}>
            <div className={panelStyles.subSectionHeader}>
              <h4 className={panelStyles.subSectionTitle}>Pagos pendientes con antigüedad</h4>
              <span className={panelStyles.sectionBadge}>Ámbito de equipo</span>
            </div>

            <div className={panelStyles.grid}>
              <div className={styles.kpiCard}>
                <div className={styles.kpiCardHead}>
                  <span className={`${styles.kpiIcon} ${styles.kpiIconOrange}`} aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                  </span>
                  <span className={styles.kpiLabel}>Reservas sin pago validado</span>
                </div>
                <p className={styles.kpiValue}>{administrative.pendingPayments.unvalidatedReservations.count}</p>
                <p className={styles.kpiSub}>
                  Promedio: {administrative.pendingPayments.unvalidatedReservations.averageAgeDays}d · Más antigua: {administrative.pendingPayments.unvalidatedReservations.oldestAgeDays}d
                </p>
              </div>

              <div className={styles.kpiCard}>
                <div className={styles.kpiCardHead}>
                  <span className={`${styles.kpiIcon} ${styles.kpiIconTeal}`} aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
                  </span>
                  <span className={styles.kpiLabel}>Garantías sin liquidar</span>
                </div>
                <p className={styles.kpiValue}>{administrative.pendingPayments.unsettledDeposits.count}</p>
                <p className={styles.kpiSub}>
                  Promedio: {administrative.pendingPayments.unsettledDeposits.averageAgeDays}d · Más antigua: {administrative.pendingPayments.unsettledDeposits.oldestAgeDays}d
                </p>
              </div>

              <div className={styles.kpiCard}>
                <div className={styles.kpiCardHead}>
                  <span className={`${styles.kpiIcon} ${styles.kpiIconRed}`} aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                  </span>
                  <span className={styles.kpiLabel}>Reembolsos por venta pendientes</span>
                </div>
                <p className={styles.kpiValue}>{administrative.pendingPayments.pendingSaleRefunds.count}</p>
                <p className={styles.kpiSub}>
                  Promedio: {administrative.pendingPayments.pendingSaleRefunds.averageAgeDays}d · Más antigua: {administrative.pendingPayments.pendingSaleRefunds.oldestAgeDays}d
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {showOperational && (
        <section className={panelStyles.roleSection} aria-label="Indicadores Operativos">
          <div className={panelStyles.sectionHeader}>
            <h3 className={panelStyles.sectionTitle}>Operativo</h3>
            <span className={panelStyles.sectionBadge}>Gestión y resolución de incidencias</span>
          </div>

          <div className={panelStyles.grid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconRed}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                </span>
                <span className={styles.kpiLabel}>Incidencias abiertas</span>
              </div>
              <p className={`${styles.kpiValue} ${operational.openIncidents > 0 ? styles.kpiValueRed : ''}`}>
                {operational.openIncidents}
              </p>
              <p className={styles.kpiSub}>En estado ABIERTA o VIA_LEGAL</p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                </span>
                <span className={styles.kpiLabel}>Tiempo de cierre de incidencias</span>
              </div>
              <p className={styles.kpiValue}>
                {operational.averageIncidentResolutionHours !== null && operational.averageIncidentResolutionHours !== undefined
                  ? `${operational.averageIncidentResolutionHours.toFixed(1)} h`
                  : '—'}
              </p>
              <p className={styles.kpiSub}>Promedio (resolved_at menos reported_at)</p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                </span>
                <span className={styles.kpiLabel}>Tiempo de cierre de observaciones</span>
              </div>
              <p className={styles.kpiValue}>
                {operational.averageObservationClosureHours !== null && operational.averageObservationClosureHours !== undefined
                  ? `${operational.averageObservationClosureHours.toFixed(1)} h`
                  : '—'}
              </p>
              <p className={styles.kpiSub}>Promedio Formato 05 (subsanated_at menos performed_at)</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
