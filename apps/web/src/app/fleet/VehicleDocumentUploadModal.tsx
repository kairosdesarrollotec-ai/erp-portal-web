import { useState, type FormEvent } from 'react';
import { Button } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { GcsUploadError, uploadPhotoToGcs } from './fleet-client';
import {
  documentRequiresExpiry,
  requestVehicleDocumentUploadSession,
  saveVehicleDocument,
  validateVehicleDocumentFile,
  VEHICLE_DOCUMENT_FORMAT_HINT,
  VEHICLE_DOCUMENT_LABELS,
  type VehicleDocumentType,
} from './vehicle-documents-client';
import styles from './VehicleDocumentUploadModal.module.css';

interface Props {
  vehicleId: string;
  companyId: string;
  branchId: string;
  type: VehicleDocumentType;
  /** `true` si ya hay un archivo cargado (el botón dice «Reemplazar»). */
  replacing: boolean;
  onClose: () => void;
  /** Se llama tras registrar el documento; la sección recarga la lista. */
  onSaved: () => void | Promise<void>;
}

/** Modal de subida/reemplazo de un documento del vehículo (archivo + fecha de vencimiento). */
export function VehicleDocumentUploadModal({ vehicleId, companyId, branchId, type, replacing, onClose, onSaved }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [expiresAt, setExpiresAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const label = VEHICLE_DOCUMENT_LABELS[type];
  const needsExpiry = documentRequiresExpiry(type);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setErrorMessage('Selecciona el archivo del documento.');
      return;
    }
    const invalid = validateVehicleDocumentFile(file);
    if (invalid) {
      setErrorMessage(invalid);
      return;
    }
    if (needsExpiry && !expiresAt) {
      setErrorMessage('La fecha de vencimiento es obligatoria para este documento.');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible. Por favor inicie sesión nuevamente.');
      const idToken = await user.getIdToken();
      const session = await requestVehicleDocumentUploadSession(idToken, vehicleId, {
        companyId,
        branchId,
        type,
        contentType: file.type,
        sizeBytes: file.size,
      });
      try {
        await uploadPhotoToGcs(session.uploadUrl, file);
      } catch (err) {
        if (err instanceof GcsUploadError) throw new Error('No se pudo subir el archivo. Inténtalo de nuevo.', { cause: err });
        throw err;
      }
      await saveVehicleDocument(idToken, vehicleId, type, {
        companyId,
        branchId,
        objectUrl: session.objectUrl,
        contentType: file.type,
        fileName: file.name,
        ...(expiresAt ? { expiresAt } : {}),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error && err.message ? err.message : 'No se pudo guardar el documento.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.overlay}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="vehicle-doc-modal-title">
        <h2 id="vehicle-doc-modal-title" className={styles.title}>
          {replacing ? 'Reemplazar' : 'Subir'} {label}
        </h2>
        {errorMessage && (
          <p className={styles.error} role="alert" data-testid="vehicle-doc-error">
            {errorMessage}
          </p>
        )}
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <label className={styles.field}>
            Archivo *
            <input
              type="file"
              className={styles.input}
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              disabled={submitting}
              data-testid="vehicle-doc-file"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setErrorMessage(null);
              }}
            />
            <span className={styles.hint}>{VEHICLE_DOCUMENT_FORMAT_HINT}</span>
          </label>
          <label className={styles.field}>
            Fecha de vencimiento{needsExpiry ? ' *' : ' (opcional)'}
            <input
              type="date"
              className={styles.input}
              value={expiresAt}
              max="2100-12-31"
              disabled={submitting}
              data-testid="vehicle-doc-expires"
              onChange={(e) => {
                setExpiresAt(e.target.value);
                setErrorMessage(null);
              }}
            />
          </label>
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={submitting} data-testid="vehicle-doc-submit">
              {submitting ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
