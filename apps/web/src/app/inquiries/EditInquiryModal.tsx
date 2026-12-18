import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, NumericInput } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { limaToday } from '../shared/lima-time';
import { DestinationSelector } from './DestinationSelector';
import type { InquirySummary } from './inquiries-client';
import { INQUIRY_CHANNEL_LABELS } from './inquiry-status';
import { buildInquiryChanges, describeInquiryEditError, updateInquiry } from './inquiries-edit-client';
import styles from './QuickInquiryModal.module.css';

interface EditInquiryModalProps {
  inquiry: InquirySummary;
  companyId: string;
  branchId: string;
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * T11 - Editar consulta (PATCH /inquiries/:id con If-Match). Solo los estados abiertos (SOLO_PRECIO, REGISTRADA,
 * COTIZADA) la ofrecen. No toca «Registro rápido» ni «Completar consulta». El cambio de cliente no se expone aquí.
 */
export function EditInquiryModal({ inquiry, companyId, branchId, onClose, onSuccess }: EditInquiryModalProps) {
  // F9: Escape cierra el modal (salvo mientras guarda) y el foco vuelve al elemento que lo abrio.
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  useEffect(() => {
    savingRef.current = saving;
  }, [saving]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !savingRef.current) {
        event.stopPropagation();
        onClose();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [channel, setChannel] = useState(inquiry.channel ?? '');
  const [destination, setDestination] = useState(inquiry.destination ?? '');
  const [destinationId, setDestinationId] = useState<string | null>(inquiry.destinationId ?? null);
  const [estimatedDays, setEstimatedDays] = useState(inquiry.estimatedDays != null ? String(inquiry.estimatedDays) : '');
  const [travelStartDate, setTravelStartDate] = useState((inquiry.travelStartDate ?? '').slice(0, 10));
  const [partySize, setPartySize] = useState(inquiry.partySize != null ? String(inquiry.partySize) : '');
  const [touristUse, setTouristUse] = useState(inquiry.touristUse);
  // N16: desmarcar «Uso turístico» cierra la consulta; se pide una confirmación explícita antes de guardar.
  const [confirmedClose, setConfirmedClose] = useState(false);
  const [isDirtRoad, setIsDirtRoad] = useState(Boolean(inquiry.isDirtRoad));
  const [requestedTransmission, setRequestedTransmission] = useState<string>(inquiry.requestedTransmission ?? '');
  const [contactName, setContactName] = useState(inquiry.contactName ?? '');
  const [contactPhone, setContactPhone] = useState(inquiry.contactPhone ?? '');
  const [inquiryDetails, setInquiryDetails] = useState(inquiry.inquiryDetails ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function validate(): string | null {
    if (!destination.trim()) return 'El destino del viaje es obligatorio.';
    if (estimatedDays.trim() !== '' && (!Number.isInteger(Number(estimatedDays)) || Number(estimatedDays) < 1)) {
      return 'Los días estimados deben ser un entero mayor o igual a 1.';
    }
    if (partySize.trim() !== '' && (!Number.isInteger(Number(partySize)) || Number(partySize) < 1)) {
      return 'El número de personas debe ser un entero mayor o igual a 1.';
    }
    if (travelStartDate && travelStartDate !== (inquiry.travelStartDate ?? '').slice(0, 10) && travelStartDate < limaToday()) {
      return 'La fecha del viaje no puede ser una fecha pasada.';
    }
    return null;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const invalid = validate();
    if (invalid) {
      setErrorMessage(invalid);
      return;
    }
    if (!touristUse && inquiry.touristUse && !confirmedClose) {
      setConfirmedClose(true);
      return;
    }
    const changes = buildInquiryChanges(inquiry, {
      channel, destination, destinationId, estimatedDays, travelStartDate, partySize, touristUse, isDirtRoad, requestedTransmission,
      contactName, contactPhone, inquiryDetails,
    });
    if (Object.keys(changes).length === 0) {
      setErrorMessage('No hay cambios para guardar.');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) {
        setErrorMessage('Sesión no disponible. Por favor inicie sesión nuevamente.');
        return;
      }
      const token = await user.getIdToken();
      await updateInquiry(token, inquiry.id, inquiry.version, companyId, branchId, changes);
      onSuccess();
    } catch (err: unknown) {
      setErrorMessage(describeInquiryEditError(err, 'No se pudo guardar la consulta. Intenta de nuevo.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="edit-inquiry-title">
      <div className={styles.modalCard}>
        <div className={styles.modalHeader}>
          <h2 id="edit-inquiry-title" className={styles.modalTitle}>Editar consulta</h2>
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={saving} aria-label="Cerrar">
            ✕
          </Button>
        </div>
        <form onSubmit={handleSubmit} noValidate>
          <div className={styles.modalBody}>
            {errorMessage && (
              <div className={styles.errorBanner} role="alert">
                {errorMessage}
              </div>
            )}
            <div className={styles.field}>
              <label htmlFor="edit-inq-channel" className={styles.label}>Canal de contacto</label>
              <select id="edit-inq-channel" className={styles.select} value={channel} onChange={(e) => setChannel(e.target.value)} disabled={saving}>
                {!channel && <option value="">Sin canal</option>}
                {Object.entries(INQUIRY_CHANNEL_LABELS)
                  .filter(([value]) => value !== 'REDES' || inquiry.channel === 'REDES' || channel === 'REDES')
                  .map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
              </select>
            </div>
            <div className={styles.field}>
              <label htmlFor="edit-inq-contact-name" className={styles.label}>Nombre de contacto</label>
              <input id="edit-inq-contact-name" type="text" className={styles.input} value={contactName} onChange={(e) => setContactName(e.target.value)} disabled={saving} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className={styles.field}>
                <label htmlFor="edit-inq-days" className={styles.label}>Días estimados</label>
                <NumericInput id="edit-inq-days" min={1} className={styles.input} value={estimatedDays} onValueChange={setEstimatedDays} disabled={saving} />
              </div>
              <div className={styles.field}>
                <label htmlFor="edit-inq-party" className={styles.label}>Personas</label>
                <NumericInput id="edit-inq-party" min={1} className={styles.input} value={partySize} onValueChange={setPartySize} disabled={saving} />
              </div>
            </div>
            <DestinationSelector
              id="edit-inq-destination"
              label="Destino del viaje *"
              companyId={companyId}
              branchId={branchId}
              value={destination}
              destinationId={destinationId}
              onChange={(sel) => {
                setDestination(sel.destination);
                setDestinationId(sel.destinationId);
                if (sel.isDirtRoad !== undefined) setIsDirtRoad(sel.isDirtRoad);
              }}
              disabled={saving}
              fieldClassName={styles.field}
              labelClassName={styles.label}
              inputClassName={styles.input}
              selectClassName={styles.select}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className={styles.field}>
                <label htmlFor="edit-inq-date" className={styles.label}>Fecha de viaje</label>
                <input id="edit-inq-date" type="date" className={styles.input} value={travelStartDate} onChange={(e) => setTravelStartDate(e.target.value)} disabled={saving} />
              </div>
              <div className={styles.field}>
                <label htmlFor="edit-inq-transmission" className={styles.label}>¿Transmisión? (Mecánica o Automática)</label>
                <select id="edit-inq-transmission" className={styles.select} value={requestedTransmission} onChange={(e) => setRequestedTransmission(e.target.value)} disabled={saving}>
                  <option value="">Sin preferencia</option>
                  <option value="MANUAL">Mecánica</option>
                  <option value="AUTOMATIC">Automática</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1.5rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={touristUse} onChange={(e) => { setTouristUse(e.target.checked); setConfirmedClose(false); }} disabled={saving} />
                Uso turístico
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: 13, cursor: 'pointer' }}>
                <input type="checkbox" checked={isDirtRoad} onChange={(e) => setIsDirtRoad(e.target.checked)} disabled={saving} />
                Ruta incluye trocha
              </label>
            </div>
            {!touristUse && (
              <p role="alert" data-testid="tourist-close-warning" style={{ color: '#b45309', fontSize: 13, margin: '0.5rem 0 0' }}>
                Sin uso turístico la consulta se cierra sin cotización comercial (política de seguros y flota). Al guardar te pediremos confirmarlo.
              </p>
            )}
            <div className={styles.field}>
              <label htmlFor="edit-inq-contact-phone" className={styles.label}>Teléfono de contacto</label>
              <input id="edit-inq-contact-phone" type="tel" className={styles.input} value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} disabled={saving} />
            </div>
            <div className={styles.field}>
              <label htmlFor="edit-inq-details" className={styles.label}>Detalle de la consulta</label>
              <textarea id="edit-inq-details" className={styles.textarea} value={inquiryDetails} onChange={(e) => setInquiryDetails(e.target.value)} disabled={saving} />
            </div>
          </div>
          <div className={styles.modalFooter}>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button type="submit" variant="primary" loading={saving}>
              {confirmedClose && !touristUse ? 'Confirmar y cerrar consulta' : 'Guardar cambios'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
