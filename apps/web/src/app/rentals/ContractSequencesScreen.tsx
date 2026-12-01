import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppHeader } from '../shared/AppHeader';
import { getFirebaseAuth } from '../providers/firebase';
import { formatLimaDateTime } from '../shared/lima-time';
import { LoadingState } from '../../design-system';
import { describeGaps } from './contract-numbering';
import { useWorkContextForRentals } from './useWorkContextForRentals';
import { listBranchContractSequences, type BranchContractSequences } from './rentals-contract-client';
import styles from './ContractSequencesScreen.module.css';

/**
 * REQ-VR-23 - Correlativos de contrato emitidos en la sede (GET /rentals/branches/{branchId}/contract-sequences).
 * Muestra cada numero con sus impresiones, los anulados con su motivo y los saltos detectados en la secuencia.
 */
export function ContractSequencesScreen() {
  const { context, loading: contextLoading } = useWorkContextForRentals();
  const [data, setData] = useState<BranchContractSequences | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!context) return;
    let cancelled = false;
    void (async () => {
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) throw new Error('Sesión no disponible');
        const idToken = await user.getIdToken();
        const res = await listBranchContractSequences(idToken, context.companyId, context.branchId);
        if (!cancelled) setData(res);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [context]);

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle="Correlativos de contrato" />
      <div className={styles.content}>
        <p>
          <Link to="/alquileres" state={context ?? undefined} className={styles.link}>
            ← Volver a Alquileres
          </Link>
        </p>
        {(contextLoading || (loading && !!context)) && <LoadingState message="Cargando correlativos…" />}
        {!contextLoading && !context && (
          <p className={styles.statusText}>Selecciona una empresa y sede para ver sus correlativos.</p>
        )}
        {failed && (
          <p className={styles.statusText} role="alert">
            No pudimos cargar los correlativos de la sede. Intenta de nuevo en unos segundos.
          </p>
        )}
        {data && (
          <>
            <p className={styles.summary} data-testid="sequences-summary">
              Sede {data.branchName} · último número emitido: {data.lastSequenceNumber}
            </p>
            {data.detectedGaps.length > 0 && (
              <p className={styles.alert} role="status" data-testid="sequences-gaps">
                Hay saltos en la numeración: faltan los números {describeGaps(data.detectedGaps)}.
              </p>
            )}
            {data.issuedContracts.length === 0 ? (
              <p className={styles.statusText}>Todavía no se emitió ningún número de contrato en esta sede.</p>
            ) : (
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Número</th>
                      <th>Contrato</th>
                      <th>Impresiones</th>
                      <th>Impreso</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.issuedContracts.map((c) => (
                      <tr key={c.contractId} className={c.isVoided ? styles.voided : undefined} data-testid={`sequence-row-${c.sequenceNumber}`}>
                        <td>{c.correlativeNumber}</td>
                        <td>
                          <Link to={`/alquileres/${c.rentalId}/expediente`} state={context ?? undefined} className={styles.link}>
                            {c.internalReference}
                          </Link>
                        </td>
                        <td>{c.printCount}</td>
                        <td>{c.printedAt ? formatLimaDateTime(c.printedAt) : '—'}</td>
                        <td>{c.isVoided ? `Anulado${c.voidReason ? `: ${c.voidReason}` : ''}` : 'Vigente'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
