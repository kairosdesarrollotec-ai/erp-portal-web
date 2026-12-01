import { useCallback, useEffect, useState } from 'react';
import {
  deleteRentalEvidence,
  listRentalEvidence,
  recordEvidence,
  requestEvidenceUploadSession,
  uploadEvidenceToGcs,
  RentalCommandError,
  type RentalEvidenceContentType,
  type RentalEvidenceResponse,
} from './rentals-client';
import { describeRentalError } from './rental-errors';
import { hasZoneEvidence, step3Evidence, validateStep3File, type Step3Zone } from './stage3-attachments';

interface Params {
  rentalId: string;
  companyId: string | undefined;
  branchId: string | undefined;
  getIdToken: () => Promise<string>;
}

export interface Stage3Attachments {
  /** Evidencias del paso 3 ya registradas en el servidor. */
  items: RentalEvidenceResponse[];
  loading: boolean;
  /** Si no se pudo consultar la lista no se bloquea la evaluación en el cliente: el API responde 422 con el motivo. */
  loadFailed: boolean;
  uploadingZone: Step3Zone | null;
  deletingId: string | null;
  error: string | null;
  has: (zone: Step3Zone) => boolean;
  /** true = falta el adjunto de la zona y la evaluación debe esperar. */
  isMissing: (zone: Step3Zone) => boolean;
  upload: (zone: Step3Zone, file: File) => Promise<void>;
  remove: (evidenceId: string) => Promise<void>;
}

/** Lista, sube (URL firmada -> GCS -> registro) y elimina los adjuntos obligatorios del paso 3 (siempre type PHOTO). */
export function useStage3Attachments({ rentalId, companyId, branchId, getIdToken }: Params): Stage3Attachments {
  const [items, setItems] = useState<RentalEvidenceResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [uploadingZone, setUploadingZone] = useState<Step3Zone | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Se vuelve a consultar el listado al cambiar el alquiler o tras subir/eliminar un adjunto.
  const [reloadSeq, setReloadSeq] = useState(0);
  const refresh = useCallback(() => setReloadSeq((n) => n + 1), []);

  useEffect(() => {
    if (!companyId || !branchId) return;
    let cancelled = false;
    async function load() {
      try {
        const idToken = await getIdToken();
        const all = await listRentalEvidence(idToken, rentalId, companyId as string, branchId as string);
        if (cancelled) return;
        setItems(step3Evidence(all));
        setLoadFailed(false);
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // getIdToken cambia de identidad en cada render del wizard; solo importan el alquiler, el contexto y el contador.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rentalId, companyId, branchId, reloadSeq]);

  const upload = useCallback(
    async (zone: Step3Zone, file: File) => {
      if (!companyId || !branchId) return;
      const invalid = validateStep3File(file);
      if (invalid) {
        setError(invalid);
        return;
      }
      setError(null);
      setUploadingZone(zone);
      try {
        const idToken = await getIdToken();
        const session = await requestEvidenceUploadSession(
          idToken, rentalId, companyId, branchId, 'PHOTO', zone, file.type as RentalEvidenceContentType, file.size,
        );
        await uploadEvidenceToGcs(session.uploadUrl, file);
        await recordEvidence(idToken, rentalId, companyId, branchId, 'PHOTO', zone, session.objectUrl);
        refresh();
      } catch (err) {
        setError(
          err instanceof RentalCommandError
            ? describeRentalError(err, 'No pudimos subir el adjunto. Intenta de nuevo.')
            : 'No pudimos subir el adjunto. Intenta de nuevo.',
        );
      } finally {
        setUploadingZone(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rentalId, companyId, branchId, refresh],
  );

  const remove = useCallback(
    async (evidenceId: string) => {
      if (!companyId || !branchId) return;
      setError(null);
      setDeletingId(evidenceId);
      try {
        const idToken = await getIdToken();
        await deleteRentalEvidence(idToken, rentalId, evidenceId, companyId, branchId);
        refresh();
      } catch {
        setError('No pudimos eliminar el adjunto. Verifica tu permiso e intenta de nuevo.');
      } finally {
        setDeletingId(null);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rentalId, companyId, branchId, refresh],
  );

  const has = useCallback((zone: Step3Zone) => hasZoneEvidence(items, zone), [items]);
  const isMissing = useCallback((zone: Step3Zone) => !hasZoneEvidence(items, zone) && !(loadFailed && !loading), [items, loadFailed, loading]);

  return { items, loading, loadFailed, uploadingZone, deletingId, error, has, isMissing, upload, remove };
}
