import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '../../design-system';
import { formatLimaDateTime } from '../shared/lima-time';
import {
  listRentalDocuments,
  recordRentalDocument,
  requestRentalDocumentUploadSession,
  uploadFileToGcs,
  type RentalDocumentContentType,
  type RentalDocumentRecord,
} from './rentals-documents-client';
import { describeRentalError } from './rental-errors';
import { validateStep3File, STEP3_ATTACHMENT_ACCEPT } from './stage3-attachments';
import styles from './RentalStageForms.module.css';

interface Props {
  rentalId: string;
  companyId?: string;
  branchId?: string;
  getIdToken: () => Promise<string>;
  /** false cuando el alquiler ya no admite adjuntos del paso 3. */
  canUpload: boolean;
}

/**
 * Documento de responsabilidad firmado (BR-ALQ-004): requerido en la tercera vía y en el alquiler sin notaría con doble garantía.
 * Se sube como documento del alquiler (documentType RESPONSIBILITY_DOCUMENT).
 */
export function Stage3ResponsibilityDocument({ rentalId, companyId, branchId, getIdToken, canUpload }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<RentalDocumentRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!companyId || !branchId) return;
    try {
      const all = await listRentalDocuments(await getIdToken(), rentalId, companyId, branchId);
      setDocs(all.filter((d) => d.documentType === 'RESPONSIBILITY_DOCUMENT'));
    } catch {
      /* el listado es informativo: si falla, el botón de subir sigue disponible */
    }
  }, [rentalId, companyId, branchId, getIdToken]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!companyId || !branchId) return;
      try {
        const all = await listRentalDocuments(await getIdToken(), rentalId, companyId, branchId);
        if (!cancelled) setDocs(all.filter((d) => d.documentType === 'RESPONSIBILITY_DOCUMENT'));
      } catch {
        /* informativo */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rentalId, companyId, branchId, getIdToken]);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !companyId || !branchId) return;
    const invalid = validateStep3File(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const session = await requestRentalDocumentUploadSession(
        idToken,
        rentalId,
        companyId,
        branchId,
        'RESPONSIBILITY_DOCUMENT',
        file.type as RentalDocumentContentType,
        file.size,
      );
      await uploadFileToGcs(session.uploadUrl, file);
      await recordRentalDocument(idToken, rentalId, companyId, branchId, 'RESPONSIBILITY_DOCUMENT', session.objectUrl);
      await refresh();
    } catch (err) {
      setError(describeRentalError(err, 'No pudimos subir el documento de responsabilidad. Intenta de nuevo.'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div data-testid="stage3-responsibility-document">
      <div className={styles.documentItem}>
        {docs.length > 0 ? <CheckCircle2 size={18} className={styles.checkDone} /> : <Circle size={18} className={styles.checkPending} />}
        <span className={styles.documentLabel}>Documento de responsabilidad firmado *</span>
        <span data-testid="stage3-responsibility-status">{docs.length > 0 ? `Adjunto (${docs.length})` : 'Pendiente'}</span>
        {canUpload && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={styles.retryButton}
            disabled={uploading}
            loading={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? 'Subiendo…' : docs.length > 0 ? 'Agregar otro archivo' : 'Subir archivo'}
          </Button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={STEP3_ATTACHMENT_ACCEPT}
          aria-label="Documento de responsabilidad firmado"
          data-testid="stage3-responsibility-input"
          style={{ display: 'none' }}
          onChange={(e) => void onChange(e)}
        />
      </div>
      <p className={styles.fieldHint}>
        Documento firmado por el cliente en el que asume la responsabilidad de la devolución (PDF o imagen, máx. 12 MB).
      </p>
      {docs.length > 0 && (
        <ul className={styles.evidenceList}>
          {docs.map((d) => (
            <li key={d.id} className={styles.evidenceListItem}>
              Archivo registrado el {formatLimaDateTime(d.createdAt)}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className={styles.evidenceError} role="alert" data-testid="stage3-responsibility-error">
          {error}
        </p>
      )}
    </div>
  );
}
