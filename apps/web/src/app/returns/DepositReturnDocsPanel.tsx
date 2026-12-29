import { useCallback, useEffect, useState } from 'react';
import {
  listRentalDocuments,
  recordRentalDocument,
  requestRentalDocumentUploadSession,
  uploadFileToGcs,
} from '../rentals/rentals-client';
import type { RentalDocumentType } from '../rentals/rentals-documents-client';
import type { ReturnResponse } from './returns-client';
import type { ReturnsWorkContext } from './useWorkContextForReturns';
import { useReturnPermissions } from './return-permissions';
import styles from './ReturnForms.module.css';

type DocType = Extract<RentalDocumentType, 'DEPOSIT_RETURN_ACT' | 'DEPOSIT_RETURN_VOUCHER' | 'DISCLAIMER_ACT'>;
type ContentType = 'image/jpeg' | 'image/webp' | 'image/png' | 'application/pdf';

const ACCEPTED: ContentType[] = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

const DOCS: Array<{ type: DocType; label: string; required: boolean; hint: string }> = [
  {
    type: 'DEPOSIT_RETURN_ACT',
    label: 'Acta de devolución de la garantía',
    required: false,
    hint: 'Escaneada, en un solo archivo (PDF o imagen).',
  },
  {
    type: 'DEPOSIT_RETURN_VOUCHER',
    label: 'Voucher de devolución firmado',
    required: true,
    hint: 'Obligatorio para liquidar la garantía. Escaneado, en un solo archivo.',
  },
  {
    type: 'DISCLAIMER_ACT',
    label: 'Acta de deslinde (opcional)',
    required: false,
    hint: 'Solo si el cliente no se hace cargo de una papeleta. No bloquea el cierre.',
  },
];

interface Props {
  ret: ReturnResponse;
  context: ReturnsWorkContext | null;
  getIdToken: () => Promise<string>;
}

/**
 * Devolución de la garantía (29-dic-2026): carga del acta escaneada, el voucher firmado y, si aplica, el acta de deslinde.
 * Usa el mecanismo de documentos del alquiler; el servidor exige el voucher al liquidar cuando la regla está activa.
 */
export function DepositReturnDocsPanel({ ret, context, getIdToken }: Props) {
  const { can } = useReturnPermissions();
  const [loaded, setLoaded] = useState<Partial<Record<DocType, boolean>>>({});
  const [busyType, setBusyType] = useState<DocType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canUpload = can('CLOSE_FINANCIAL');

  const refresh = useCallback(async () => {
    if (!context) return;
    try {
      const idToken = await getIdToken();
      const docs = await listRentalDocuments(idToken, ret.rentalId, context.companyId, context.branchId);
      const next: Partial<Record<DocType, boolean>> = {};
      for (const doc of docs) {
        if (DOCS.some((d) => d.type === doc.documentType)) next[doc.documentType as DocType] = true;
      }
      setLoaded(next);
    } catch {
      setError('No pudimos consultar los documentos cargados. Recarga la pantalla.');
    }
  }, [context, getIdToken, ret.rentalId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleFile(type: DocType, file: File | undefined) {
    if (!file || !context) return;
    setError(null);
    if (!ACCEPTED.includes(file.type as ContentType)) {
      setError('El archivo debe ser un PDF o una imagen (JPG, PNG o WebP).');
      return;
    }
    setBusyType(type);
    try {
      const idToken = await getIdToken();
      const session = await requestRentalDocumentUploadSession(
        idToken, ret.rentalId, context.companyId, context.branchId, type, file.type as ContentType, file.size,
      );
      await uploadFileToGcs(session.uploadUrl, file);
      await recordRentalDocument(idToken, ret.rentalId, context.companyId, context.branchId, type, session.objectUrl);
      setLoaded((prev) => ({ ...prev, [type]: true }));
    } catch {
      setError('No pudimos subir el documento. Revisa el archivo e intenta de nuevo.');
    } finally {
      setBusyType(null);
    }
  }

  return (
    <section className={styles.reviewSection} aria-label="Documentos de la devolución de la garantía">
      <h2 className={styles.reviewSectionTitle}>Documentos de la devolución de la garantía</h2>
      {error && (
        <p className={`${styles.banner} ${styles.banner_error}`} role="alert">
          {error}
        </p>
      )}
      {DOCS.map((doc) => {
        const done = loaded[doc.type] === true;
        return (
          <div key={doc.type} className={styles.summaryLine} data-testid={`return-doc-${doc.type}`}>
            <strong>{doc.label}</strong>:{' '}
            <span data-testid={`return-doc-status-${doc.type}`}>{done ? 'Cargado' : doc.required ? 'Pendiente (obligatorio)' : 'Sin cargar'}</span>
            <div className={styles.fieldHint}>{doc.hint}</div>
            {canUpload && (
              <label className={styles.fieldLabel}>
                {done ? 'Reemplazar archivo' : 'Subir archivo'}
                <input
                  type="file"
                  accept={ACCEPTED.join(',')}
                  disabled={busyType !== null}
                  aria-label={`${done ? 'Reemplazar' : 'Subir'} ${doc.label}`}
                  onChange={(e) => {
                    void handleFile(doc.type, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
            {busyType === doc.type && <span role="status"> Subiendo…</span>}
          </div>
        );
      })}
    </section>
  );
}
