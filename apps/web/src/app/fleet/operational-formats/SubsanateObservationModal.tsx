import { useState } from 'react';
import { X, CheckCircle, AlertTriangle } from 'lucide-react';
import { getFirebaseAuth } from '../../providers/firebase';
import { ActorLabel } from '../../shared/actors/ActorLabel';
import { subsanateOperationalObservation } from '../fleet-client';
import type { OperationalRecordItem } from './operational-format-types';
import styles from './OperationalFormats.module.css';

interface SubsanateObservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  record: OperationalRecordItem | null;
  vehiclePlate: string;
  companyId: string;
  branchId: string;
  idToken?: string;
}

export function SubsanateObservationModal({
  isOpen,
  onClose,
  onSuccess,
  record,
  vehiclePlate,
  companyId,
  branchId,
  idToken: initialIdToken,
}: SubsanateObservationModalProps) {
  const [subsanacionAction, setSubsanacionAction] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !record) return null;

  const currentUser = getFirebaseAuth().currentUser;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subsanacionAction.trim()) {
      setErrorMessage('Debe especificar la acción de subsanación realizada.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      let token = initialIdToken;
      if (!token && currentUser) {
        token = await currentUser.getIdToken();
      }

      await subsanateOperationalObservation(token || '', record!.id, {
        companyId,
        branchId,
        subsanacionAction: subsanacionAction.trim(),
      });

      setSubsanacionAction('');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error al subsanar la observación operativa.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="subsanate-title">
      <div className={styles.modalContainer} style={{ maxWidth: '520px' }}>
        <div className={styles.modalHeader}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle size={20} color="#16a34a" />
            <h2 id="subsanate-title" className={styles.modalTitle} style={{ fontSize: '16px' }}>
              Subsanar Observación — Formato 05 (RIO)
            </h2>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Cerrar modal"
            disabled={isSubmitting}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modalBody}>
          {errorMessage && (
            <div className={styles.alertBanner} role="alert" style={{ background: '#fef2f2', borderColor: '#fca5a5' }}>
              <AlertTriangle size={16} color="#dc2626" />
              <span style={{ color: '#991b1b', fontSize: '13px' }}>{errorMessage}</span>
            </div>
          )}

          <div style={{ background: '#f9fafb', padding: '12px', borderRadius: '6px', marginBottom: '16px', border: '1px solid #e5e7eb' }}>
            <div style={{ fontSize: '13px', color: '#374151', marginBottom: '4px' }}>
              <strong>Vehículo:</strong> {vehiclePlate}
            </div>
            <div style={{ fontSize: '13px', color: '#374151', marginBottom: '4px' }}>
              <strong>Fecha de registro:</strong> {new Date(record.performedAt).toLocaleDateString('es-PE')}
            </div>
            <div style={{ fontSize: '13px', color: '#374151', marginBottom: '4px' }}>
              <strong>Observación reportada:</strong> {record.observations || '-'}
            </div>
            <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '6px' }}>
              Subsanado por:{' '}
              <ActorLabel
                email={currentUser?.email}
                name={currentUser?.displayName}
                emptyLabel="Usuario actual"
                strong
              />{' '}
              (Gerencia / Plataforma)
            </div>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="subsanacionAction" className={styles.label} style={{ fontSize: '13px', fontWeight: 600 }}>
              Acción correctiva realizada <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <textarea
              id="subsanacionAction"
              className={styles.textarea}
              rows={4}
              placeholder="Describa el trabajo realizado, taller o reemplazo de partes..."
              value={subsanacionAction}
              onChange={(e) => setSubsanacionAction(e.target.value)}
              disabled={isSubmitting}
              required
              data-testid="subsanacion-action-input"
            />
          </div>

          <div className={styles.modalFooter} style={{ marginTop: '20px' }}>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={isSubmitting || !subsanacionAction.trim()}
              data-testid="confirm-subsanate-btn"
            >
              {isSubmitting ? 'Guardando...' : 'Confirmar Subsanación'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
