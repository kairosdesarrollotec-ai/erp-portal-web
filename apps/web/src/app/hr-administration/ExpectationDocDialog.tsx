import { useState } from 'react';
import { getFirebaseAuth } from '../providers/firebase';
import { isHttpUrl } from '../shared/identity-validation';
import { Spinner } from '../../design-system';
import { HrDialog } from './HrDialog';
import { describeHrError } from './hr-errors';
import { recordExpectationDocument, type ExpectationDocument } from './hr-client';
import dialogStyles from './HrDialog.module.css';

interface Props {
  employeeId: string;
  onSaved: (doc: ExpectationDocument) => void;
  onClose: () => void;
}

export function ExpectationDocDialog({ employeeId, onSaved, onClose }: Props) {
  const [docUrl, setDocUrl] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRecordDoc() {
    if (!employeeId || !docUrl.trim()) return;
    if (!isHttpUrl(docUrl.trim())) {
      setError('Indica un enlace válido que empiece con http:// o https://');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible');
      const idToken = await user.getIdToken();
      const updated = await recordExpectationDocument(idToken, employeeId, {
        fileUrl: docUrl.trim(),
        notes: docNotes.trim() || undefined,
      });
      onSaved(updated);
    } catch (err) {
      setError(describeHrError(err, 'No pudimos registrar el documento de expectativas.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <HrDialog
      titleId="expectation-doc-modal-title"
      title="Adjuntar documento de expectativas firmado"
      onClose={() => {
        if (!submitting) onClose();
      }}
    >
      <p className={dialogStyles.consequence}>
        (REC-P13 / BDD-05) Registra la URL del documento de expectativas firmado por el colaborador a los 2 días de ingreso.
      </p>
      {error && (
        <p className={dialogStyles.error} role="alert">
          {error}
        </p>
      )}
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '0.75rem' }}>
        <span>URL del archivo firmado *</span>
        <input
          type="url"
          value={docUrl}
          onChange={(e) => setDocUrl(e.target.value)}
          placeholder="https://storage.kairos.pe/expectations/doc.pdf"
          data-testid="expectation-file-url-input"
          style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }}
        />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginBottom: '1rem' }}>
        <span>Observaciones (opcional)</span>
        <textarea
          rows={2}
          value={docNotes}
          onChange={(e) => setDocNotes(e.target.value)}
          placeholder="Notas adicionales..."
          data-testid="expectation-notes-input"
          style={{ padding: '0.5rem', borderRadius: '4px', border: '1px solid #ccc' }}
        />
      </label>
      <div className={dialogStyles.actions}>
        <button
          type="button"
          className={dialogStyles.secondaryButton}
          onClick={onClose}
          disabled={submitting}
        >
          Cancelar
        </button>
        <button
          type="button"
          className={dialogStyles.primarySolid}
          onClick={handleRecordDoc}
          disabled={submitting || !docUrl.trim()}
          data-testid="submit-expectation-doc-btn"
        >
          {submitting && <Spinner size="sm" aria-hidden="true" />}
          {submitting ? 'Guardando…' : 'Guardar documento'}
        </button>
      </div>
    </HrDialog>
  );
}
