import { useRef, type ChangeEvent } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { Button } from '../../design-system';
import { formatLimaDateTime } from '../shared/lima-time';
import { UploadHint } from '../shared/UploadHint';
import { STEP3_ATTACHMENT_ACCEPT, STEP3_ZONE_LABELS, type Step3Zone } from './stage3-attachments';
import type { Stage3Attachments } from './useStage3Attachments';
import styles from './RentalStageForms.module.css';

interface Props {
  zone: Step3Zone;
  attachments: Stage3Attachments;
  /** false cuando el alquiler ya no está en NOTARY_EVALUATION ni CONTRACTING. */
  canUpload: boolean;
}

/** Adjunto obligatorio del paso 3 (hoja del biométrico o constancia RENIEC): subir, ver que ya existe y borrar el error. */
export function Stage3AttachmentSection({ zone, attachments, canUpload }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const meta = STEP3_ZONE_LABELS[zone];
  const existing = attachments.items.filter((item) => item.zone === zone);
  const uploading = attachments.uploadingZone === zone;

  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void attachments.upload(zone, file);
  }

  return (
    <div data-testid={`stage3-attachment-${zone}`}>
      <div className={styles.documentItem}>
        {existing.length > 0 ? (
          <CheckCircle2 size={18} className={styles.checkDone} />
        ) : (
          <Circle size={18} className={styles.checkPending} />
        )}
        <span className={styles.documentLabel}>
          {meta.label} (obligatoria) *
        </span>
        <span data-testid={`stage3-attachment-status-${zone}`}>
          {existing.length > 0 ? `Adjunta (${existing.length})` : 'Pendiente'}
        </span>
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
            {uploading
              ? `Subiendo…${attachments.uploadProgress != null ? ` (${attachments.uploadProgress}%)` : ''}`
              : existing.length > 0
                ? 'Agregar otro archivo'
                : 'Subir archivo'}
          </Button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={STEP3_ATTACHMENT_ACCEPT}
          aria-label={meta.label}
          data-testid={`stage3-attachment-input-${zone}`}
          style={{ display: 'none' }}
          onChange={onChange}
        />
      </div>
      {uploading && (
        <div role="status" aria-live="polite" data-testid={`stage3-attachment-progress-${zone}`} style={{ marginTop: '0.35rem' }}>
          <progress value={attachments.uploadProgress ?? 15} max={100} aria-label={`Progreso de subida de ${meta.label}`} style={{ width: '100%' }} />
          <span className={styles.fieldHint}>
            Subiendo {meta.label.toLowerCase()}… {attachments.uploadProgress ?? 15}%
          </span>
        </div>
      )}
      <p className={styles.fieldHint}>
        {meta.guide} <UploadHint category="STEP3_ATTACHMENT" />
      </p>
      {existing.length > 0 && (
        <ul className={styles.evidenceList}>
          {existing.map((item) => (
            <li key={item.id} className={styles.evidenceListItem}>
              <span>
                Archivo registrado el {formatLimaDateTime(item.uploadedAt)}
              </span>
              {canUpload && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={attachments.deletingId === item.id}
                  onClick={() => void attachments.remove(item.id)}
                  aria-label={`Eliminar archivo de ${meta.label} subido por error`}
                >
                  {attachments.deletingId === item.id ? 'Eliminando…' : 'Eliminar'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!canUpload && existing.length === 0 && (
        <p className={styles.fieldHint}>Ya no se pueden subir adjuntos del paso 3 en esta etapa del alquiler.</p>
      )}
      {attachments.error && (
        <p className={styles.evidenceError} role="alert" data-testid="stage3-attachment-error">
          {attachments.error}
        </p>
      )}
    </div>
  );
}
