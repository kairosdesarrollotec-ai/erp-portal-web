import { useEffect, useState } from 'react';
import { getRentalFile } from './rentals-client';

interface Args {
  rentalId: string;
  companyId: string | undefined;
  branchId: string | undefined;
  getIdToken: () => Promise<string>;
}

/**
 * Datos de apoyo del paso 3 (Ola 2): el monto de alquiler del expediente (días × tarifa), que solo se usa como
 * sugerencia, y si Gerencia reabrió el contrato. Si la carga falla el paso sigue funcionando y el personal digita el monto.
 */
export function useStage3Collections({ rentalId, companyId, branchId, getIdToken }: Args) {
  const [suggestedRent, setSuggestedRent] = useState<number | null>(null);
  const [contractRevalidation, setContractRevalidation] = useState(false);

  useEffect(() => {
    if (!companyId || !branchId) return;
    let cancelled = false;
    async function load() {
      const idToken = await getIdToken();
      const file = await getRentalFile(idToken, rentalId, companyId as string, branchId as string);
      if (cancelled) return;
      const total = file.costs?.rentalTotal;
      setContractRevalidation(file.revalidationRequired?.contract === true);
      setSuggestedRent(typeof total === 'number' && total > 0 ? total : null);
    }
    void load().catch(() => {
      // Sin sugerencia del expediente, el personal puede digitar el monto igualmente.
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rentalId, companyId, branchId]);

  return { suggestedRent, contractRevalidation };
}
