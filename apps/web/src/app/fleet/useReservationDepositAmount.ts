import { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../api/auth-fetch';
import { getFirebaseAuth } from '../providers/firebase';
import { getReservationDepositPolicy } from '../admin/parameters-client';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

/** Monto de reserva de respaldo cuando el endpoint no está disponible (S/ 300). */
export const DEFAULT_RESERVATION_DEPOSIT_AMOUNT = 300;

/**
 * C4 Ronda 4 (11-dic-2026): lee el monto de reserva vigente desde GET /fleet/reservation-deposit-policy
 * (permiso FLEET.READ, sin exigir MANAGE_PARAMETERS) con respaldo en el endpoint de admin y 300.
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
        const qs = new URLSearchParams({ companyId: context.companyId, branchId: context.branchId });
        try {
          const res = await authenticatedFetch(`${API_BASE_URL}/fleet/reservation-deposit-policy?${qs.toString()}`, {
            method: 'GET',
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (res.ok) {
            const payload = (await res.json()) as { amount?: number | string };
            const parsed = Number(payload?.amount);
            if (!cancelled && Number.isFinite(parsed) && parsed > 0) {
              setAmount(parsed);
              return;
            }
          }
        } catch {
          // Respaldo al endpoint de parámetros si el de Flota aún no está disponible
        }
        const policy = await getReservationDepositPolicy(idToken, context.companyId, context.branchId);
        const parsed = Number(policy?.current?.amount);
        if (!cancelled && Number.isFinite(parsed) && parsed > 0) {
          setAmount(parsed);
        }
      } catch {
        // Fallo transitorio: conserva el respaldo vigente (S/ 300).
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [context?.companyId, context?.branchId]);

  return amount;
}
