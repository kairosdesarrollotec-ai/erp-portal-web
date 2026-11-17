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
            <span className={panelStyles.sectionBadge}>Comercial y cotizaciones</span>
          </div>

          <div className={panelStyles.grid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                </span>
                <span className={styles.kpiLabel}>Reservas creadas</span>
              </div>
              <p className={styles.kpiValue}>{customerService.reservationsCreated}</p>
              <p className={styles.kpiSub}>En el período consultado</p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconTeal}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                </span>
                <span className={styles.kpiLabel}>Consultas atendidas</span>
              </div>
              <p className={styles.kpiValue}>{customerService.totalInquiries}</p>
              <p className={styles.kpiSub}>Total de contactos / cotizaciones</p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <span className={styles.kpiLabel}>Tasa de conversión</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>
                {(customerService.conversionRate * 100).toFixed(1)}%
              </p>
              <p className={styles.kpiSub}>
                {customerService.convertedInquiries} de {customerService.totalInquiries} consultas convertidas
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconOrange}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                </span>
                <span className={styles.kpiLabel}>Tiempo de respuesta promedio</span>
              </div>
              <p className={styles.kpiValue}>
                {customerService.averageResponseTimeMinutes !== null && customerService.averageResponseTimeMinutes !== undefined
                  ? `${customerService.averageResponseTimeMinutes.toFixed(1)} min`
                  : '—'}
              </p>
              <p className={styles.kpiSub}>Hasta cotización o interacción inicial</p>
            </div>
          </div>
        </section>
      )}

      {showAdministrative && (
        <section className={panelStyles.roleSection} aria-label="Indicadores Administrativos">
          <div className={panelStyles.sectionHeader}>
            <h3 className={panelStyles.sectionTitle}>Administrativo</h3>
            <span className={panelStyles.sectionBadge}>Contratos y garantías</span>
          </div>

          <div className={panelStyles.grid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconPurple}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                </span>
                <span className={styles.kpiLabel}>Contratos formalizados</span>
              </div>
              <p className={styles.kpiValue}>{administrative.contractsFormalized}</p>
              <p className={styles.kpiSub}>Contratos firmados en el período</p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 14 14"/></svg>
                </span>
                <span className={styles.kpiLabel}>% Reembolsos en plazo</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>
                {(administrative.onTimeRefundRate * 100).toFixed(1)}%
              </p>
              <p className={styles.kpiSub}>
                {administrative.refundsApprovedOnTime} de {administrative.totalRefundsProcessed} dentro de 24h (BR-DEV-001)
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconOrange}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                </span>
                <span className={styles.kpiLabel}>Incidencias tramitadas</span>
              </div>
              <p className={styles.kpiValue}>{administrative.incidentsProcessed}</p>
              <p className={styles.kpiSub}>Cerradas o resueltas en el período</p>
            </div>
          </div>
        </section>
      )}

      {showOperational && (
        <section className={panelStyles.roleSection} aria-label="Indicadores Operativos">
          <div className={panelStyles.sectionHeader}>
            <h3 className={panelStyles.sectionTitle}>Operativo</h3>
            <span className={panelStyles.sectionBadge}>Entregas y devoluciones de flota</span>
          </div>

          <div className={panelStyles.grid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconGreen}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </span>
                <span className={styles.kpiLabel}>% Entregas a tiempo</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>
                {(operational.onTimeDeliveryRate * 100).toFixed(1)}%
              </p>
              <p className={styles.kpiSub}>
                {operational.onTimeDeliveries} de {operational.totalDeliveries} a tiempo (ventana 30m)
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconBlue}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                </span>
                <span className={styles.kpiLabel}>% Checklist completo</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueGreen}`}>
                {(operational.completeChecklistRate * 100).toFixed(1)}%
              </p>
              <p className={styles.kpiSub}>
                {operational.returnsWithCompleteChecklist} de {operational.totalReturns} con inspección registrada
              </p>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiCardHead}>
                <span className={`${styles.kpiIcon} ${styles.kpiIconRed}`} aria-hidden="true">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                </span>
                <span className={styles.kpiLabel}>Incidencias reportadas</span>
              </div>
              <p className={`${styles.kpiValue} ${styles.kpiValueRed}`}>
                {operational.incidentsReported}
              </p>
              <p className={styles.kpiSub}>En el período consultado</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
