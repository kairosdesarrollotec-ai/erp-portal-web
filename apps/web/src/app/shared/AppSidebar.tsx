import { Link, useLocation } from 'react-router-dom';
import { ArrowLeftRight, FileX2, ListTodo, LogOut, MapPinCheck, RefreshCw, X } from 'lucide-react';
import { MODULE_ITEMS } from '../modules/module-definitions';
import { isModuleVisible } from '../modules/module-visibility';
import { useWorkSession } from './useWorkSession';
import { usePermissions } from './usePermissions';
import { useSignOut } from './useSignOut';
import { canSuperviseSync } from '../sync/useSyncCenter';
import styles from './AppSidebar.module.css';

function isModuleActive(modulePath: string | null, currentPath: string): boolean {
  if (!modulePath) return false;
  const section = `/${modulePath.split('/')[1]}`;
  return currentPath === section || currentPath.startsWith(`${section}/`);
}

export function AppSidebar() {
  const location = useLocation();
  const { sidebarOpen, setSidebarOpen } = useWorkSession();
  const { can, status: permissionsStatus } = usePermissions();
  const handleSignOut = useSignOut();

  const visibleItems = MODULE_ITEMS.filter((m) => isModuleVisible(m, can));

  return (
    <>
      {sidebarOpen && (
        <div
          className={styles.overlay}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <nav
        className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ''}`}
        aria-label="Módulos del sistema"
        // Estado de carga de los permisos: lo usan los e2e para saber cuando es seguro afirmar que algo NO se muestra.
        data-permissions-status={permissionsStatus}
      >
        <div className={styles.sidebarHeader}>
          <span className={styles.sidebarTitle}>Módulos</span>
          <button
            type="button"
            className={styles.closeButton}
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>
        </div>

        <ul className={styles.navList} role="list">
          {visibleItems.map((item) => {
            const active = isModuleActive(item.path, location.pathname);
            const disabled = !item.path;

            if (disabled) {
              return (
                <li key={item.id}>
                  <span className={`${styles.navItem} ${styles.navItemDisabled}`}>
                    <span className={styles.navIcon}>{item.icon}</span>
                    <span className={styles.navLabel}>{item.label}</span>
                    <span className={styles.comingSoon}>Próximamente</span>
                  </span>
                </li>
              );
            }

            return (
              <li key={item.id}>
                <Link
                  to={item.path!}
                  state={location.state}
                  className={`${styles.navItem} ${active ? styles.navItemActive : ''}`}
                  onClick={() => setSidebarOpen(false)}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className={styles.navIcon}>{item.icon}</span>
                  <span className={styles.navLabel}>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className={styles.sidebarFooter}>
          {/* TR-08: fuera del menú de 12 módulos; solo supervisores (Administración y Gerencia). */}
          {canSuperviseSync(can) && (
            <Link
              to="/sincronizacion"
              state={location.state}
              className={styles.footerLink}
              onClick={() => setSidebarOpen(false)}
              title="Ver los conflictos de sincronización pendientes"
            >
              <RefreshCw size={16} />
              <span>Sincronización</span>
            </Link>
          )}
          {/* Asistencia propia con foto y ubicación (hr-administration 0.10.0, 22-oct #9). */}
          {can('HR_ADMINISTRATION', 'LOG_OWN_ATTENDANCE') && (
            <Link
              to="/mi-asistencia"
              state={location.state}
              className={styles.footerLink}
              onClick={() => setSidebarOpen(false)}
              title="Marcar mi entrada y mi salida"
            >
              <MapPinCheck size={16} />
              <span>Mi asistencia</span>
            </Link>
          )}
          {/* Pendientes propios con checklist (ADP — H-1). */}
          {can('HR_ADMINISTRATION', 'VIEW_OWN_TASKS') && (
            <Link
              to="/personal/mis-pendientes"
              state={location.state}
              className={styles.footerLink}
              onClick={() => setSidebarOpen(false)}
              title="Consultar, crear y marcar mis pendientes"
            >
              <ListTodo size={16} />
              <span>Mis pendientes</span>
            </Link>
          )}
          {/* Doble aprobación para eliminar evidencia (evidence.yaml 1.0.0): quien solicita o aprueba. */}
          {(can('EVIDENCE', 'REQUEST_DELETION') || can('EVIDENCE', 'APPROVE_DELETION')) && (
            <Link
              to="/evidencia/solicitudes"
              state={location.state}
              className={styles.footerLink}
              onClick={() => setSidebarOpen(false)}
              title="Solicitudes de eliminación de evidencia (doble aprobación)"
            >
              <FileX2 size={16} />
              <span>Eliminación de evidencia</span>
            </Link>
          )}
          <Link
            to="/seleccion-empresa-sede"
            className={styles.footerLink}
            onClick={() => setSidebarOpen(false)}
            title="Cambiar empresa o sede de trabajo"
          >
            <ArrowLeftRight size={16} />
            <span>Cambiar sede</span>
          </Link>
          <button
            type="button"
            className={styles.signOutButton}
            onClick={() => void handleSignOut()}
            aria-label="Cerrar sesión"
          >
            <LogOut size={16} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </nav>
    </>
  );
}
