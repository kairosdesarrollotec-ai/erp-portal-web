/**
 * REP-01 — Dashboard de Reportes Operativos y Financieros.
 *
 * Baseline visual: PROTO-REP-01-DASHBOARD-OPERATIVO-DESKTOP (APPROVED 2026-10-11).
 * Fuentes: BDD-REP-001, SDD-REP-001, TDD-REP-001, reporting.yaml v0.4.0 (dateFrom/dateTo inclusivos, America/Lima).
 * Permisos: REPORT.READ_OPERATIONAL (tab Operativo), REPORT.READ_FINANCIAL (tab Financiero),
 *           REPORT.EXPORT (botón Exportar CSV).
 *
 * Financiero tab: visual derivado del lenguaje aprobado en PROTO-REP-01 (mismas KPI cards).
 * Riesgo: no existe PROTO-ID exclusivo para el estado del tab Financiero en READY.
 * Requiere aprobación visual de PRODUCTO antes de release.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download } from 'lucide-react';
import { Button } from '../../design-system';
import { AppHeader } from '../shared/AppHeader';
import { usePermissions } from '../shared/usePermissions';
import { useWorkContextForIncidents } from '../incidents/useWorkContextForIncidents';
import {
  useOperationalKpis,
  useFinancialKpis,
  useRoleIndicators,
  useExportReport,
} from './hooks/useReporting';
import { OperationalTabPanel } from './OperationalTabPanel';
import { FinancialTabPanel } from './FinancialTabPanel';
import { RoleIndicatorsTabPanel, type RoleCategoryFilter } from './RoleIndicatorsTabPanel';
import styles from './ReportsDashboardScreen.module.css';
import { addDaysToDateOnly, limaToday } from '../shared/lima-time';
import { formatPeriodLabel, validateReportRange } from './reporting-range';
import { reportingDateErrorMessage } from './reporting-errors';

type Tab = 'operativo' | 'financiero' | 'indicadores';

function todayStr(): string {
  return limaToday();
}

function defaultDateFrom(): string {
  return addDaysToDateOnly(limaToday(), -30) ?? limaToday();
}

export function ReportsDashboardScreen() {
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { context, loading: contextLoading } = useWorkContextForIncidents();

  const [userSelectedTab, setUserSelectedTab] = useState<Tab | null>(null);
  const [dateFrom, setDateFrom] = useState(defaultDateFrom);
  const [dateTo, setDateTo] = useState(todayStr);
  const [rangeError, setRangeError] = useState<string | null>(null);

  const canOperational = can('REPORT', 'READ_OPERATIONAL');
  const canFinancial = can('REPORT', 'READ_FINANCIAL');
  const canReadExpenses = can('EXPENSE', 'READ');
  const canExport = can('REPORT', 'EXPORT');
  const canReadOwnIndicators = can('REPORT', 'READ_OWN_INDICATORS');
  const canReadTeamIndicators = can('REPORT', 'READ_TEAM_INDICATORS');
  const canRoleIndicators = canReadOwnIndicators || canReadTeamIndicators;
  const hasAnyPermission = canOperational || canFinancial || canRoleIndicators;

  const activeTab: Tab = (() => {
    if (userSelectedTab === 'operativo' && canOperational) return 'operativo';
    if (userSelectedTab === 'financiero' && canFinancial) return 'financiero';
    if (userSelectedTab === 'indicadores' && canRoleIndicators) return 'indicadores';
    if (canOperational) return 'operativo';
    if (canFinancial) return 'financiero';
    if (canRoleIndicators) return 'indicadores';
    return 'operativo';
  })();

  const setActiveTab = setUserSelectedTab;

  const [roleFilter, setRoleFilter] = useState<RoleCategoryFilter>('ALL');

  function handleDateChange(field: 'from' | 'to', value: string) {
    const nextFrom = field === 'from' ? value : dateFrom;
    const nextTo = field === 'to' ? value : dateTo;
    if (field === 'from') setDateFrom(value);
    else setDateTo(value);
    setRangeError(validateReportRange(nextFrom, nextTo));
  }

  const rangeValid = !rangeError && !!dateFrom && !!dateTo;

  const operationalParams = contextLoading || !context || !rangeValid || !canOperational
    ? null
    : { companyId: context.companyId, branchId: context.branchId, dateFrom, dateTo };

  const financialParams = contextLoading || !context || !rangeValid || !canFinancial
    ? null
    : { companyId: context.companyId, branchId: context.branchId, dateFrom, dateTo };

  const roleIndicatorsParams = contextLoading || !context || !rangeValid || !canRoleIndicators
    ? null
    : {
        companyId: context.companyId,
        branchId: context.branchId,
        dateFrom,
        dateTo,
        ...(roleFilter !== 'ALL' ? { role: roleFilter } : {}),
      };

  const operationalQuery = useOperationalKpis(operationalParams);
  const financialQuery = useFinancialKpis(financialParams);
  const roleIndicatorsQuery = useRoleIndicators(roleIndicatorsParams);
  const exportMutation = useExportReport();

  function handleExport() {
    if (!context || !rangeValid || exportMutation.isPending) return;
    exportMutation.mutate({
      companyId: context.companyId,
      branchId: context.branchId,
      dateFrom,
      dateTo,
      type: 'combined',
    });
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Reportes" />

      <div className={styles.content}>
        <div className={styles.pageHeader}>
          <div>
            <h2 className={styles.pageTitle}>Reportes</h2>
            {context && (
              <p className={styles.pageSubtitle}>
                {context.companyName} · {context.branchName}
              </p>
            )}
          </div>

          <div className={styles.headerActions}>
            <div className={styles.tabBar} role="tablist" aria-label="Tipo de reporte">
              <button
                type="button"
                id="tab-operativo"
                role="tab"
                aria-selected={activeTab === 'operativo'}
                aria-controls="panel-operativo"
                className={`${styles.tab} ${activeTab === 'operativo' ? styles.tabActive : ''}`}
                onClick={() => setActiveTab('operativo')}
              >
                Operativo
              </button>
              <button
                type="button"
                id="tab-financiero"
                role="tab"
                aria-selected={activeTab === 'financiero'}
                aria-controls="panel-financiero"
                className={`${styles.tab} ${activeTab === 'financiero' ? styles.tabActive : ''}`}
                onClick={() => setActiveTab('financiero')}
              >
                Financiero
              </button>
              {canRoleIndicators && (
                <button
                  type="button"
                  id="tab-indicadores"
                  role="tab"
                  aria-selected={activeTab === 'indicadores'}
                  aria-controls="panel-indicadores"
                  className={`${styles.tab} ${activeTab === 'indicadores' ? styles.tabActive : ''}`}
                  onClick={() => setActiveTab('indicadores')}
                >
                  Indicadores por rol
                </button>
              )}
              {canOperational && (
                <button
                  type="button"
                  id="tab-controles"
                  role="tab"
                  aria-selected={false}
                  className={styles.tab}
                  onClick={() => navigate('/reportes/controles')}
                >
                  Controles
                </button>
              )}
            </div>

            {canExport && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={styles.exportButton}
                onClick={handleExport}
                disabled={!rangeValid || exportMutation.isPending || !context}
                loading={exportMutation.isPending}
                aria-label="Exportar datos como CSV"
              >
                <Download size={13} className={styles.exportIcon} aria-hidden="true" />
                Exportar CSV
              </Button>
            )}
          </div>
        </div>

        {!contextLoading && !hasAnyPermission && (
          <div className={styles.accessDenied} role="alert" aria-live="polite">
            <p className={styles.accessDeniedTitle}>Acceso restringido</p>
            <p className={styles.accessDeniedBody}>
              No tienes permiso para consultar reportes. Contacta al administrador del sistema.
            </p>
          </div>
        )}

        {hasAnyPermission && (
          <>
            <div className={styles.dateFilters} role="group" aria-label="Rango de fechas">
              <div className={styles.dateField}>
                <label className={styles.dateLabel} htmlFor="rep-date-from">Desde</label>
                <input
                  id="rep-date-from"
                  type="date"
                  className={styles.dateInput}
                  value={dateFrom}
                  max={dateTo}
                  onChange={(e) => handleDateChange('from', e.target.value)}
                />
              </div>
              <div className={styles.dateField}>
                <label className={styles.dateLabel} htmlFor="rep-date-to">Hasta</label>
                <input
                  id="rep-date-to"
                  type="date"
                  className={styles.dateInput}
                  value={dateTo}
                  min={dateFrom}
                  max={todayStr()}
                  onChange={(e) => handleDateChange('to', e.target.value)}
                />
              </div>
            </div>

            {rangeError && (
              <p className={styles.dateError} role="alert">{rangeError}</p>
            )}

            {rangeValid && (
              <p className={styles.periodHint}>
                Período: {formatPeriodLabel(dateFrom, dateTo)} · ambos días incluidos (hora de Lima)
              </p>
            )}

            {exportMutation.isError && (
              <p className={styles.dateError} role="alert">
                {reportingDateErrorMessage(exportMutation.error) ?? 'No pudimos exportar el reporte. Inténtalo de nuevo.'}
              </p>
            )}

            <div id="panel-operativo" role="tabpanel" aria-labelledby="tab-operativo" hidden={activeTab !== 'operativo'}>
              <OperationalTabPanel
                canOperational={canOperational}
                isPending={operationalQuery.isPending}
                isError={operationalQuery.isError}
                errorMessage={reportingDateErrorMessage(operationalQuery.error)}
                opKpis={operationalQuery.data?.kpis}
              />
            </div>

            <div id="panel-financiero" role="tabpanel" aria-labelledby="tab-financiero" hidden={activeTab !== 'financiero'}>
              <FinancialTabPanel
                canFinancial={canFinancial}
                canReadExpenses={canReadExpenses}
                isPending={financialQuery.isPending}
                isError={financialQuery.isError}
                errorMessage={reportingDateErrorMessage(financialQuery.error)}
                finKpis={financialQuery.data?.kpis}
                byVehicle={financialQuery.data?.byVehicle}
                expenses={canReadExpenses ? financialQuery.data?.expenses : undefined}
              />
            </div>

            {canRoleIndicators && (
              <div id="panel-indicadores" role="tabpanel" aria-labelledby="tab-indicadores" hidden={activeTab !== 'indicadores'}>
                <RoleIndicatorsTabPanel
                  canReadOwn={canReadOwnIndicators}
                  canReadTeam={canReadTeamIndicators}
                  isPending={roleIndicatorsQuery.isPending}
                  isError={roleIndicatorsQuery.isError}
                  errorMessage={reportingDateErrorMessage(roleIndicatorsQuery.error)}
                  data={roleIndicatorsQuery.data}
                  roleFilter={roleFilter}
                  onRoleFilterChange={setRoleFilter}
                />
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
