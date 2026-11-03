import { useState } from 'react';
import styles from './ReturnForms.module.css';

interface LegalModalProps {
  isOpen: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (reason: string, caseNumber: string) => Promise<void>;
}

export function LegalEscalationModal({ isOpen, busy, onClose, onSubmit }: LegalModalProps) {
  const [legalReason, setLegalReason] = useState('');
  const [legalCaseNumber, setLegalCaseNumber] = useState('');

  if (!isOpen) return null;

  async function handleConfirm() {
    if (!legalReason.trim()) return;
    await onSubmit(legalReason.trim(), legalCaseNumber.trim());
    setLegalReason('');
    setLegalCaseNumber('');
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="legal-modal-title">
      <div className={styles.modalCard}>
        <p id="legal-modal-title" className={styles.modalTitle}>
          Anotar escalación legal
        </p>
        <p className={styles.summaryLine}>
          Registra el motivo del pase a legal y el número de caso judicial/policial si aplica.
        </p>
        <label className={styles.fieldLabel}>
          Motivo de escalación *
          <textarea
            className={styles.textarea}
            rows={3}
            value={legalReason}
            onChange={(e) => setLegalReason(e.target.value)}
            placeholder="Ej. Negativa de pago por daños mecánicos graves / apropiación ilícita..."
            data-testid="legal-reason-input"
          />
        </label>
        <label className={styles.fieldLabel}>
          Número de caso / expediente legal (opcional)
          <input
            className={styles.input}
            value={legalCaseNumber}
            onChange={(e) => setLegalCaseNumber(e.target.value)}
            placeholder="Ej. CASO-2026-0042"
            data-testid="legal-case-number-input"
          />
        </label>
        <div className={styles.modalActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.dangerButton}
            onClick={() => void handleConfirm()}
            disabled={busy || !legalReason.trim()}
            data-testid="submit-legal-escalation-btn"
          >
            Guardar escalación legal
          </button>
        </div>
      </div>
    </div>
  );
}

interface NotificationModalProps {
  isOpen: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (channel: string, notifiedBy: string, observations?: string) => Promise<void>;
}

export function HolderNotificationModal({ isOpen, busy, onClose, onSubmit }: NotificationModalProps) {
  const [notifyChannel, setNotifyChannel] = useState('WHATSAPP');
  const [notifiedBy, setNotifiedBy] = useState('');
  const [notifyObs, setNotifyObs] = useState('');

  if (!isOpen) return null;

  async function handleConfirm() {
    if (!notifiedBy.trim()) return;
    await onSubmit(notifyChannel, notifiedBy.trim(), notifyObs.trim() || undefined);
    setNotifiedBy('');
    setNotifyObs('');
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="notify-modal-title">
      <div className={styles.modalCard}>
        <p id="notify-modal-title" className={styles.modalTitle}>
          Registrar notificación formal al titular ausente
        </p>
        <p className={styles.summaryLine}>
          (SC-DEV-004.01, EX-DEV-001) El vehículo fue recibido por un tercero. Registra los datos de la comunicación formal realizada al titular.
        </p>
        <label className={styles.fieldLabel}>
          Canal de comunicación *
          <select
            className={styles.select}
            value={notifyChannel}
            onChange={(e) => setNotifyChannel(e.target.value)}
            data-testid="notify-channel-select"
          >
            <option value="WHATSAPP">WhatsApp</option>
            <option value="CORREO">Correo electrónico</option>
            <option value="TELEFONO">Llamada telefónica</option>
            <option value="CARTA_NOTARIAL">Carta notarial</option>
            <option value="PRESENCIAL">Presencial</option>
          </select>
        </label>
        <label className={styles.fieldLabel}>
          Persona que notificó (nombre o cargo) *
          <input
            className={styles.input}
            value={notifiedBy}
            onChange={(e) => setNotifiedBy(e.target.value)}
            placeholder="Ej. Asesor Front Office Juan Pérez"
            data-testid="notified-by-input"
          />
        </label>
        <label className={styles.fieldLabel}>
          Observaciones / detalle de la notificación (opcional)
          <textarea
            className={styles.textarea}
            rows={3}
            value={notifyObs}
            onChange={(e) => setNotifyObs(e.target.value)}
            placeholder="Ej. Se envió copia del acta de inspección, se confirmó recepción..."
            data-testid="notify-obs-input"
          />
        </label>
        <div className={styles.modalActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => void handleConfirm()}
            disabled={busy || !notifiedBy.trim()}
            data-testid="submit-holder-notification-btn"
          >
            Guardar notificación
          </button>
        </div>
      </div>
    </div>
  );
}
