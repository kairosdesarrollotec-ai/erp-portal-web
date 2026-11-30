import { useEffect, useState } from 'react';
import { getRentalFile, listCompanyBankAccounts, type CompanyBankAccount } from './rentals-client';

interface Args {
  rentalId: string;
  companyId: string | undefined;
  branchId: string | undefined;
  getIdToken: () => Promise<string>;
}

/**
 * Datos de apoyo de los dos cobros del paso 3 (Ola 2): cuentas bancarias destino de la empresa y el monto de alquiler
 * del expediente (días × tarifa), que solo se usa como sugerencia. Si alguna carga falla el paso sigue funcionando:
 * sin cuentas no se puede elegir destino (el aviso lo da el selector) y sin sugerencia el personal digita el monto.
 */
export function useStage3Collections({ rentalId, companyId, branchId, getIdToken }: Args) {
  const [accounts, setAccounts] = useState<CompanyBankAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsFailed, setAccountsFailed] = useState(false);
  const [suggestedRent, setSuggestedRent] = useState<number | null>(null);
  const [contractRevalidation, setContractRevalidation] = useState(false);

  useEffect(() => {
    if (!companyId || !branchId) return;
    let cancelled = false;
    async function load() {
      const idToken = await getIdToken();
      const [accountsResult, fileResult] = await Promise.allSettled([
        listCompanyBankAccounts(idToken, companyId as string),
        getRentalFile(idToken, rentalId, companyId as string, branchId as string),
      ]);
      if (cancelled) return;
      if (accountsResult.status === 'fulfilled') {
        setAccounts(accountsResult.value);
        setAccountsFailed(false);
      } else {
        setAccounts([]);
        setAccountsFailed(true);
      }
      setAccountsLoading(false);
      const total = fileResult.status === 'fulfilled' ? fileResult.value.costs?.rentalTotal : undefined;
      setContractRevalidation(fileResult.status === 'fulfilled' && fileResult.value.revalidationRequired?.contract === true);
      setSuggestedRent(typeof total === 'number' && total > 0 ? total : null);
    }
    void load().catch(() => {
      if (cancelled) return;
      setAccountsFailed(true);
      setAccountsLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rentalId, companyId, branchId]);

  return { accounts, accountsLoading, accountsFailed, suggestedRent, contractRevalidation };
}
