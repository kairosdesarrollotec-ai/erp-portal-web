import { useState, type FormEvent } from 'react';
import { Button, NumericInput } from '../../design-system';
import { DestinationSelector } from './DestinationSelector';
import { completeQuickInquiry, InquiryCommandError } from './inquiries-client';
import { getFirebaseAuth } from '../providers/firebase';
import styles from './QuickInquiryModal.module.css';

interface CompleteQuickInquiryModalProps {
  idToken?: string;
  getIdToken?: () => Promise<string>;
  inquiryId: string;
  version: number;
  companyId: string;
  branchId: string;
  initialPhone?: string | null;
  initialName?: string | null;
  onClose: () => void;
  onSuccess: () => void;
}

export function CompleteQuickInquiryModal({
  idToken,
  getIdToken,
  inquiryId,
  version,
  companyId,
  branchId,
  initialPhone,
  initialName,
  onClose,
  onSuccess,
}: CompleteQuickInquiryModalProps) {
  const [destination, setDestination] = useState('');
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const [estimatedDays, setEstimatedDays] = useState('3');
  const [touristUse, setTouristUse] = useState(true);
  // N16: sin uso turístico la consulta se cierra; se pide confirmación explícita.
  const [confirmedClose, setConfirmedClose] = useState(false);
  const [isDirtRoad, setIsDirtRoad] = useState(false);
  const [requestedTransmission, setRequestedTransmission] = useState<'' | 'MANUAL' | 'AUTOMATIC'>('');

  // Datos del cliente
  const [fullName, setFullName] = useState(initialName ?? '');
  const [documentType, setDocumentType] = useState('DNI');
  const [documentNumber, setDocumentNumber] = useState('');
  const [nationality, setNationality] = useState<'PERUANO' | 'EXTRANJERO'>('PERUANO');

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);

    if (!destination.trim()) {
      setErrorMessage('El destino del viaje es obligatorio.');
      return;
    }

    const parsedDays = Number(estimatedDays);
    if (!estimatedDays.trim() || !Number.isInteger(parsedDays) || parsedDays <= 0) {
      setErrorMessage('Los días estimados deben ser mayores a cero.');
      return;
    }

    if (!fullName.trim() || !documentNumber.trim()) {
      setErrorMessage('El nombre completo y número de documento del cliente son obligatorios.');
      return;
    }

    if (!touristUse && !confirmedClose) {
      setConfirmedClose(true);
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
            setSaving(false);
            return;
          }
          token = await user.getIdToken();
        }
      }

      if (!token || !token.trim()) {
        setErrorMessage('No se pudo obtener el token de autenticación. Inicie sesión nuevamente.');
        setSaving(false);
        return;
      }

      await completeQuickInquiry(token, inquiryId, version, {
        companyId,
        branchId,
        destination: destination.trim(),
        ...(destinationId ? { destinationId } : {}),
        estimatedDays: parsedDays,
        touristUse,
        isDirtRoad,
        ...(requestedTransmission ? { requestedTransmission } : {}),
        prospect: {
          fullName: fullName.trim(),
          documentType,
          documentNumber: documentNumber.trim(),
          nationality,
        },
      });
      onSuccess();
    } catch (err: unknown) {
      if (err instanceof InquiryCommandError) {
        if (err.problem?.code === 'CUSTOMER_BLOCKED') {
          setErrorMessage('El cliente se encuentra bloqueado (Semáforo ROJO).');
        } else {
          setErrorMessage(err.message);
        }
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Ocurrió un error inesperado al completar la consulta.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="complete-inquiry-title">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h2 id="complete-inquiry-title" className={styles.modalTitle}>
            Completar Consulta («Solo precio» → Registrada)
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

            {initialPhone && (
              <p style={{ fontSize: 13, color: 'var(--color-ink-muted)', margin: 0 }}>
                Teléfono registrado: <strong>{initialPhone}</strong>
              </p>
            )}

            {/* Orden fijo (Fiorella, 18-dic-2026): cliente, días, destino, transmisión (este modal no pide personas ni fecha). */}
            <div className={styles.field}>
              <label htmlFor="comp-name" className={styles.label}>
                Nombre completo del cliente *
              </label>
              <input
                id="comp-name"
                type="text"
                className={styles.input}
                placeholder="Ej. Juan Pérez García"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={saving}
                required
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '0.75rem' }}>
              <div className={styles.field}>
                <label htmlFor="comp-doc-type" className={styles.label}>
                  Tipo doc. *
                </label>
                <select
                  id="comp-doc-type"
                  className={styles.select}
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value)}
                  disabled={saving}
                >
                  <option value="DNI">DNI</option>
                  <option value="CE">Carné Ext.</option>
                  <option value="PASAPORTE">Pasaporte</option>
                  <option value="RUC">RUC</option>
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="comp-doc-num" className={styles.label}>
                  Número documento *
                </label>
                <input
                  id="comp-doc-num"
                  type="text"
                  className={styles.input}
                  placeholder="Número de documento"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  disabled={saving}
                  required
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="comp-nationality" className={styles.label}>
                Nacionalidad *
              </label>
              <select
                id="comp-nationality"
                className={styles.select}
                value={nationality}
                onChange={(e) => setNationality(e.target.value as 'PERUANO' | 'EXTRANJERO')}
                disabled={saving}
              >
                <option value="PERUANO">Peruano</option>
                <option value="EXTRANJERO">Extranjero</option>
              </select>
            </div>

            <div className={styles.field}>
              <label htmlFor="comp-days" className={styles.label}>
                Días estimados de alquiler *
              </label>
              <NumericInput
                id="comp-days"
                min={1}
                className={styles.input}
                value={estimatedDays}
                onValueChange={setEstimatedDays}
                disabled={saving}
                required
              />
            </div>

            <DestinationSelector
              id="comp-destination"
              label="Destino del viaje *"
              companyId={companyId}
              branchId={branchId}
              idToken={idToken}
              getIdToken={getIdToken}
              value={destination}
              destinationId={destinationId}
              onChange={(sel) => {
                setDestination(sel.destination);
                setDestinationId(sel.destinationId);
                if (sel.isDirtRoad !== undefined) setIsDirtRoad(sel.isDirtRoad);
              }}
              placeholder="Ej. Huanta, Cusco, Valle del Mantaro"
              disabled={saving}
              required
              fieldClassName={styles.field}
              labelClassName={styles.label}
              inputClassName={styles.input}
              selectClassName={styles.select}
            />

            <div className={styles.field}>
              <label htmlFor="comp-transmission" className={styles.label}>
                ¿Transmisión? (Mecánica o Automática)
              </label>
              <select
                id="comp-transmission"
                className={styles.select}
                value={requestedTransmission}
                onChange={(e) => setRequestedTransmission(e.target.value as '' | 'MANUAL' | 'AUTOMATIC')}
                disabled={saving}
              >
                <option value="">Sin preferencia</option>
                <option value="MANUAL">Mecánica</option>
                <option value="AUTOMATIC">Automática</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: '1.5rem', marginTop: '0.5rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={touristUse}
                  onChange={(e) => { setTouristUse(e.target.checked); setConfirmedClose(false); }}
                  disabled={saving}
                />
                Uso turístico
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isDirtRoad}
                  onChange={(e) => setIsDirtRoad(e.target.checked)}
                  disabled={saving}
                />
                Ruta incluye trocha
              </label>
            </div>
            {!touristUse && (
              <p role="alert" data-testid="tourist-close-warning" style={{ color: '#b45309', fontSize: 13, margin: '0.5rem 0 0' }}>
                Sin uso turístico la consulta se cierra sin cotización comercial (política de seguros y flota). Al guardar te pediremos confirmarlo.
              </p>
            )}
          </div>

          <div className={styles.modalFooter}>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {confirmedClose && !touristUse ? 'Confirmar y cerrar consulta' : 'Completar y pasar a Registrada'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
