import type { ReactNode } from 'react';
import styles from './RolePermissionMatrixScreen.module.css';

const MODULE_LABELS: Record<string, string> = {
  INQUIRY: 'Consultas',
  RESERVATION: 'Reservas',
  RENTAL: 'Alquileres',
  RETURN: 'Devoluciones',
  FLEET: 'Flota',
  CUSTOMER: 'Clientes',
  PAYMENT: 'Pagos y garantías',
  EXPENSE: 'Gastos',
  INCIDENT: 'Incidencias',
  EVIDENCE: 'Evidencias',
  HR_ADMINISTRATION: 'Personal',
  RECRUITMENT: 'Reclutamiento',
  REPORT: 'Reportes',
  AUDIT: 'Auditoría',
  TEMPLATE: 'Plantillas',
  NOTIFICATIONS: 'Notificaciones',
  SYNC: 'Sincronización',
  ADMIN: 'Administración',
};

function moduleLabel(module: string): string {
  return MODULE_LABELS[module] ?? module;
}

interface Props {
  module: string;
  /** Cantidad de permisos marcados en el módulo (todos los roles), para el resumen del encabezado. */
  allowedCount: number;
  defaultOpen: boolean;
  children: ReactNode;
}

/** Grupo plegable de la matriz de permisos: un bloque por módulo, con su propio encabezado de acciones. */
export function PermissionModuleTable({ module, allowedCount, defaultOpen, children }: Props) {
  return (
    <details className={styles.moduleGroup} open={defaultOpen} data-testid={`permission-module-${module}`}>
      <summary className={styles.moduleSummary}>
        <span className={styles.moduleName}>{moduleLabel(module)}</span>
        <span className={styles.moduleCount}>{allowedCount} permisos marcados</span>
      </summary>
      <div className={styles.tableScroll}>{children}</div>
    </details>
  );
}
