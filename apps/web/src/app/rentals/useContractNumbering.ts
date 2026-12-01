import { useCallback, useEffect, useState } from 'react';
import { RentalCommandError } from './rentals-client';
import { describeRentalError } from './rental-errors';
import {
  listBranchContractSequences,
  printRentalContract,
  voidContractNumber,
  type IssuedContractSummary,
  type PrintContractResult,
} from './rentals-contract-client';

export interface ContractNumberingParams {
  rentalId: string;
  context: { companyId: string; branchId: string } | null;
  getIdToken: () => Promise<string>;
  /** false = no consulta (p. ej. el alquiler aun no tiene contrato). */
  enabled?: boolean;
}

export type ContractNumberingLoad = 'LOADING' | 'READY' | 'ERROR';

/**
 * REQ-VR-23: correlativo del contrato de un alquiler. El API no incluye el numero en el alquiler ni en el
 * expediente: se obtiene de la lista de la sede (contract-sequences) y se actualiza tras imprimir o anular.
 */
export function useContractNumbering({ rentalId, context, getIdToken, enabled = true }: ContractNumberingParams) {
  const [entry, setEntry] = useState<IssuedContractSummary | null>(null);
  const [load, setLoad] = useState<ContractNumberingLoad>('LOADING');
  const [lastPrint, setLastPrint] = useState<PrintContractResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const companyId = context?.companyId;
  const branchId = context?.branchId;

  useEffect(() => {
    if (!enabled || !companyId || !branchId) return;
    let cancelled = false;
    void (async () => {
      try {
        const idToken = await getIdToken();
        const res = await listBranchContractSequences(idToken, companyId, branchId);
        if (cancelled) return;
        setEntry(res.issuedContracts.find((c) => c.rentalId === rentalId) ?? null);
        setLoad('READY');
      } catch {
        if (!cancelled) setLoad('ERROR');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, companyId, branchId, rentalId, getIdToken, reloadSeq]);

  const reload = useCallback(() => setReloadSeq((s) => s + 1), []);

  /** preview=true: Borrador (no asigna numero). preview=false: impresion definitiva / reimpresion. */
  const print = useCallback(
    async (preview: boolean): Promise<PrintContractResult | null> => {
      if (!companyId || !branchId) return null;
      setBusy(true);
      setError(null);
      try {
        const idToken = await getIdToken();
        const res = await printRentalContract(idToken, rentalId, companyId, branchId, preview);
        setLastPrint(res);
        if (!preview) reload();
        return res;
      } catch (err) {
        setError(describeRentalError(err, 'No pudimos imprimir el contrato. Intenta de nuevo.'));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [companyId, branchId, getIdToken, rentalId, reload],
  );

  /** Anula el numero asignado. Devuelve true si el API lo anulo. */
  const voidNumber = useCallback(
    async (reason: string): Promise<boolean> => {
      if (!companyId || !branchId) return false;
      setBusy(true);
      setError(null);
      try {
        const idToken = await getIdToken();
        await voidContractNumber(idToken, rentalId, companyId, branchId, reason);
        setLastPrint(null);
        reload();
        return true;
      } catch (err) {
        setError(
          err instanceof RentalCommandError
            ? describeRentalError(err, 'No pudimos anular el número. Intenta de nuevo.')
            : 'No pudimos anular el número. Intenta de nuevo.',
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [companyId, branchId, getIdToken, rentalId, reload],
  );

  return { entry, load, lastPrint, busy, error, print, voidNumber, reload };
}

export type ContractNumbering = ReturnType<typeof useContractNumbering>;
