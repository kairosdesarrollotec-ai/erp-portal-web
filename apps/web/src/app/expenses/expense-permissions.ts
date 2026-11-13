import { can, usePermissions } from '../shared/usePermissions';

/**
 * Permisos de Gastos por PERMISO (módulo EXPENSE del catálogo ADM-02), no por rol (expenses.yaml 0.2.1).
 * Nacen denegados para todo rol salvo PLATFORM_ADMIN hasta sembrar la matriz o guardarla.
 *  - READ: bandeja, detalle, comprobante, pestaña del vehículo, categorías (lectura).
 *  - CREATE: registrar, subir comprobante y corregir datos menores.
 *  - VOID: anular.  - MANAGE_CATEGORIES: alta, renombrar y activar/desactivar categorías.
 */
export type ExpenseAction = 'READ' | 'CREATE' | 'VOID' | 'MANAGE_CATEGORIES';

export function canExpenseAction(granted: ReadonlySet<string>, action: ExpenseAction): boolean {
  return can(granted, 'EXPENSE', action);
}

export function useExpensePermissions() {
  const { can: canPermission } = usePermissions();
  return {
    canRead: canPermission('EXPENSE', 'READ'),
    canCreate: canPermission('EXPENSE', 'CREATE'),
    canVoid: canPermission('EXPENSE', 'VOID'),
    canManageCategories: canPermission('EXPENSE', 'MANAGE_CATEGORIES'),
  };
}
