import { useEffect, useState } from 'react';
import { getFirebaseAuth } from '../providers/firebase';
import { getReservationDepositPolicy } from '../admin/parameters-client';

/** Monto de reserva de respaldo cuando el rol no tiene permiso para leer el parámetro versionado (S/ 300). */
export const DEFAULT_RESERVATION_DEPOSIT_AMOUNT = 300;

/**
 * Punto 10 (10-dic-2026): lee el monto de reserva vigente para avisar en Flota si la garantía
 * de un vehículo es menor que el monto de reserva (sin bloquear el guardado).
 */
export function useReservationDepositAmount(
  context: { companyId: string; branchId: string } | null | undefined,
): number {
  const [amount, setAmount] = useState<number>(DEFAULT_RESERVATION_DEPOSIT_AMOUNT);

  useEffect(() => {
    if (!context?.companyId || !context?.branchId) return;
    let cancelled = false;
    (async () => {
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) return;
        const idToken = await user.getIdToken();
        const policy = await getReservationDepositPolicy(idToken, context.companyId, context.branchId);
        const parsed = Number(policy?.current?.amount);
        if (!cancelled && Number.isFinite(parsed) && parsed > 0) {
          setAmount(parsed);
        }
      } catch {
        // Sin permiso ADM-03 o fallo transitorio: se conserva el respaldo vigente (S/ 300).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [context?.companyId, context?.branchId]);

  return amount;
}
