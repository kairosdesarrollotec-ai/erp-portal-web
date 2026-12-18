import { useState, type FormEvent } from 'react';
import { Button } from '../../design-system';
import { createQuickInquiry, InquiryCommandError } from './inquiries-client';
import { QUICK_INQUIRY_CHANNEL_OPTIONS, type QuickInquiryChannel } from './inquiry-status';
import { getFirebaseAuth } from '../providers/firebase';
import styles from './QuickInquiryModal.module.css';

interface QuickInquiryModalProps {
  idToken?: string;
  getIdToken?: () => Promise<string>;
  companyId: string;
  branchId: string;
  onClose: () => void;
  onSuccess: (inquiryId: string) => void;
}

export function QuickInquiryModal({
  idToken,
  getIdToken,
  companyId,
  branchId,
  onClose,
  onSuccess,
}: QuickInquiryModalProps) {
  const [channel, setChannel] = useState<QuickInquiryChannel>('WHATSAPP');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [inquiryDetails, setInquiryDetails] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    const cleanPhone = contactPhone.trim();
    if (!cleanPhone) {
      setErrorMessage('El teléfono de contacto es obligatorio.');
      return;
    }

    if (!inquiryDetails.trim()) {
      setErrorMessage('Debe indicar qué preguntó el cliente.');
      return;
    }

    setSaving(true);
    try {
      let token = idToken;
      if (!token || !token.trim()) {
        if (getIdToken) {
          token = await getIdToken();
        } else {
          const user = getFirebaseAuth().currentUser;
          if (!user) {
            setErrorMessage('Sesión no disponible. Por favor inicie sesión nuevamente.');
            return;
          }
          token = await user.getIdToken();
        }
      }

      if (!token || !token.trim()) {
        setErrorMessage('No se pudo obtener el token de autenticación. Inicie sesión nuevamente.');
        return;
      }

      const created = await createQuickInquiry(token, {
        companyId,
        branchId,
        channel,
        contactName: contactName.trim() || undefined,
        contactPhone: cleanPhone,
        inquiryDetails: inquiryDetails.trim(),
      });
      onSuccess(created.id);
    } catch (err: unknown) {
      if (err instanceof InquiryCommandError) {
        if (err.problem?.code === 'CUSTOMER_BLOCKED') {
          setErrorMessage('El cliente asociado a este teléfono se encuentra bloqueado (Semáforo ROJO).');
        } else {
          setErrorMessage(err.message);
        }
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Ocurrió un error inesperado al registrar la consulta rápida.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="quick-inquiry-title">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h2 id="quick-inquiry-title" className={styles.modalTitle}>
            Registro Rápido («Solo precio»)
          </h2>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={saving} aria-label="Cerrar">
            ✕
          </Button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={styles.modalBody}>
            {errorMessage && (
              <div className={styles.errorBanner} role="alert">
                {errorMessage}
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="quick-channel" className={styles.label}>
                Canal de contacto *
              </label>
              <select
                id="quick-channel"
                className={styles.select}
                value={channel}
                onChange={(e) => setChannel(e.target.value as QuickInquiryChannel)}
                disabled={saving}
              >
                {QUICK_INQUIRY_CHANNEL_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="quick-phone" className={styles.label}>
                Teléfono de contacto *
              </label>
              <input
                id="quick-phone"
                type="tel"
                className={styles.input}
                placeholder="Ej. 999888777 o +51999888777"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="quick-name" className={styles.label}>
                Nombre del prospecto (opcional)
              </label>
              <input
                id="quick-name"
                type="text"
                className={styles.input}
                placeholder="Ej. Carlos Mendoza"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                disabled={saving}
              />
            </div>

            <p className={styles.hint} data-testid="quick-date-auto">
              La fecha y la hora de la consulta se registran solas al guardar.
            </p>

            <div className={styles.field}>
              <label htmlFor="quick-details" className={styles.label}>
                ¿Qué preguntó? (Detalle de la consulta) *
              </label>
              <textarea
                id="quick-details"
                className={styles.textarea}
                placeholder="Ej. Preguntó por alquiler de camioneta Hilux por 4 días para viaje a Cusco..."
                value={inquiryDetails}
                onChange={(e) => setInquiryDetails(e.target.value)}
                disabled={saving}
                required
              />
            </div>
          </div>

          <div className={styles.modalFooter}>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Guardar consulta rápida
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
