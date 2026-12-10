import { useEffect, useState } from 'react';
import { getRentalFile } from './rentals-client';
import type { RentalChargeBreakdownLine } from './rental-charge-breakdown';

interface Args {
  rentalId: string;
  companyId: string | undefined;
  branchId: string | undefined;
  getIdToken: () => Promise<string>;
}

/**
 * Datos de apoyo del paso 3 (Ola 2 + Punto 12): monto base de alquiler del expediente (días × tarifa),
 * cantidad de días, desglose del API si existe, y si Gerencia reabrió el contrato.
 */
export function useStage3Collections({ rentalId, companyId, branchId, getIdToken }: Args) {
  const [suggestedRent, setSuggestedRent] = useState<number | null>(null);
  const [rentalDays, setRentalDays] = useState<number | null>(null);
  const [apiBreakdownLines, setApiBreakdownLines] = useState<RentalChargeBreakdownLine[] | null>(null);
  const [apiBreakdownSummary, setApiBreakdownSummary] = useState<string | null>(null);
  const [contractRevalidation, setContractRevalidation] = useState(false);

  useEffect(() => {
    if (!companyId || !branchId) return;
    let cancelled = false;
    async function load() {
      const idToken = await getIdToken();
      const file = await getRentalFile(idToken, rentalId, companyId as string, branchId as string);
      if (cancelled) return;
      const costs = file.costs as
        | {
            rentalTotal?: number;
            daysCount?: number;
            chargeBreakdown?: RentalChargeBreakdownLine[];
            chargeBreakdownSummary?: string | null;
          }
        | undefined;
      const total = costs?.rentalTotal;
      setContractRevalidation(file.revalidationRequired?.contract === true);
      setSuggestedRent(typeof total === 'number' && total > 0 ? total : null);
      setRentalDays(typeof costs?.daysCount === 'number' && costs.daysCount > 0 ? costs.daysCount : null);
      setApiBreakdownLines(Array.isArray(costs?.chargeBreakdown) ? costs.chargeBreakdown : null);
      setApiBreakdownSummary(typeof costs?.chargeBreakdownSummary === 'string' ? costs.chargeBreakdownSummary : null);
    }
    void load().catch(() => {
      // Sin sugerencia del expediente, el personal puede digitar el monto igualmente.
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rentalId, companyId, branchId]);

  return { suggestedRent, rentalDays, apiBreakdownLines, apiBreakdownSummary, contractRevalidation };
}
