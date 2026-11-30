import { usePermissions } from '../usePermissions';

/** Control de responsables: columna «Registrado por», línea de tiempo y filtro exigen AUDIT.VIEW_ACTORS (el API lo valida igual). */
export function useCanViewActors(): boolean {
  const { can } = usePermissions();
  return can('AUDIT', 'VIEW_ACTORS');
}
