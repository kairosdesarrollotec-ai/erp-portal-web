import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../design-system';
import { getFirebaseAuth } from '../providers/firebase';
import { correctVehiclePlate, FleetCommandError, type FleetVehicle } from './fleet-client';
import { normalizePlatePreview } from './plate-preview';
import styles from './NewVehicleModal.module.css';

export interface CorrectPlateModalProps {
  isOpen: boolean;
  vehicle: FleetVehicle | null;
  companyId: string;
  branchId: string;
  onClose: () => void;
  onSuccess: (updated: FleetVehicle) => void | Promise<void>;
}

const PLATE_REGEX = /^[A-Z0-9]{3}-[0-9]{3}$/;
const MIN_REASON_LENGTH = 5;

export function CorrectPlateModal({
  isOpen,
  vehicle,
  companyId,
  branchId,
  onClose,
  onSuccess,
}: CorrectPlateModalProps) {
  const [plateInput, setPlateInput] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [prevKey, setPrevKey] = useState(`${isOpen}:${vehicle?.id ?? ''}`);
  const currentKey = `${isOpen}:${vehicle?.id ?? ''}`;
  if (currentKey !== prevKey) {
    setPrevKey(currentKey);
    if (!isOpen) {
      setPlateInput('');
      setReason('');
      setConfirmed(false);
      setSubmitting(false);
      setErrorMessage(null);
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen || !vehicle) return null;

  const normalizedPreview = normalizePlatePreview(plateInput);
  const currentNormalized = normalizePlatePreview(vehicle.plate);
  const hasLetterOInPrefix = normalizedPreview.slice(0, 3).includes('O');
  const plateValid = PLATE_REGEX.test(normalizedPreview);
  const plateChanged = normalizedPreview !== currentNormalized;
  const reasonTrimmed = reason.trim();
  const reasonValid = reasonTrimmed.length >= MIN_REASON_LENGTH;
  const canSubmit = plateValid && plateChanged && reasonValid && confirmed && !submitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!vehicle) return;

    if (!plateValid) {
      setErrorMessage('La nueva placa debe tener el formato XXX-000 (3 caracteres, guion y 3 números).');
      return;
    }
    if (!plateChanged) {
      setErrorMessage('La nueva placa debe ser distinta a la placa actual.');
      return;
    }
    if (!reasonValid) {
      setErrorMessage(`El motivo es obligatorio y debe tener al menos ${MIN_REASON_LENGTH} caracteres.`);
      return;
    }
    if (!confirmed) {
      setErrorMessage('Debes confirmar explícitamente la corrección de la placa.');
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('No hay sesión activa.');
      const idToken = await user.getIdToken();
      const updated = await correctVehiclePlate(idToken, vehicle.id, {
        companyId,
        branchId,
        plate: normalizedPreview,
        reason: reasonTrimmed,
      });
      await onSuccess(updated);
      onClose();
    } catch (err) {
      if (err instanceof FleetCommandError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error && err.message) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('No se pudo corregir la placa del vehículo.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.overlay}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="correct-plate-title"
      >
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          disabled={submitting}
          aria-label="Cerrar modal de corrección de placa"
        >
          ✕
        </button>

        <h2 id="correct-plate-title" className={styles.title}>
          Corregir placa
        </h2>
        <p className={styles.description}>
          Corrige un error de digitación en la placa del vehículo ({vehicle.brand} {vehicle.model}). Este cambio queda
          registrado en auditoría.
        </p>

        {errorMessage && (
          <div className={styles.errorText} role="alert" data-testid="correct-plate-error">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <div className={styles.field}>
            <span>Placa actual</span>
            <strong data-testid="correct-plate-current">{vehicle.plate}</strong>
          </div>

          <label className={styles.field}>
            Nueva placa *
            <input
              type="text"
              className={styles.input}
              value={plateInput}
              onChange={(e) => {
                setPlateInput(e.target.value.toUpperCase());
                setConfirmed(false);
                setErrorMessage(null);
              }}
              placeholder="Ej. ABC-123"
              maxLength={10}
              disabled={submitting}
              aria-invalid={plateInput.length > 0 && (!plateValid || !plateChanged)}
              data-testid="correct-plate-input"
            />
            {plateInput.trim().length > 0 && (
              <span className={styles.fieldHint} data-testid="correct-plate-preview">
                Vista previa normalizada (XXX-000): <strong>{normalizedPreview || '—'}</strong>
                {hasLetterOInPrefix && ' · Verifica si la «O» en el prefijo corresponde a letra O o número cero (0).'}
              </span>
            )}
            {plateInput.trim().length > 0 && !plateValid && (
              <span className={styles.fieldHint}>Formato requerido: XXX-000 (3 letras/dígitos, guion y 3 números).</span>
            )}
            {plateValid && !plateChanged && (
              <span className={styles.fieldHint}>La nueva placa coincide con la placa actual.</span>
            )}
          </label>

          <label className={styles.field}>
            Motivo de la corrección *
            <textarea
              className={styles.input}
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setErrorMessage(null);
              }}
              placeholder="Ej. Error de digitación al registrar el vehículo (0 por O)"
              disabled={submitting}
              aria-invalid={reason.length > 0 && !reasonValid}
              data-testid="correct-plate-reason"
            />
            <span className={styles.fieldHint}>
              Obligatorio, mínimo {MIN_REASON_LENGTH} caracteres ({reasonTrimmed.length}/{MIN_REASON_LENGTH}).
            </span>
          </label>

          <label className={styles.field}>
            <span>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => {
                  setConfirmed(e.target.checked);
                  setErrorMessage(null);
                }}
                disabled={submitting || !plateValid || !plateChanged}
                data-testid="correct-plate-confirm-checkbox"
              />{' '}
              Confirmo que deseo cambiar la placa de <strong>{vehicle.plate}</strong> a{' '}
              <strong>{plateValid ? normalizedPreview : 'la nueva placa'}</strong>.
            </span>
          </label>

          <div className={styles.actions}>
            <Button
              type="button"
              variant="secondary"
              className={styles.cancelButton}
              onClick={onClose}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              className={styles.submitButton}
              disabled={!canSubmit}
              data-testid="correct-plate-submit"
            >
              {submitting ? 'Corrigiendo…' : 'Confirmar corrección'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
