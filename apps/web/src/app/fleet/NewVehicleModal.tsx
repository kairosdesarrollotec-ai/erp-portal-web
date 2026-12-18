import { useState, useRef, useEffect, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '../../design-system';
import type { VehicleFormData } from './useFleetList';
import type { FleetVehicle, VehicleStatus } from './fleet-client';
import { VehicleBasicInfoSection } from './VehicleBasicInfoSection';
import { VehiclePhotoSection } from './VehiclePhotoSection';
import { VehiclePricingSection } from './VehiclePricingSection';
import { VehicleTemplateDataSection } from './VehicleTemplateDataSection';
import styles from './NewVehicleModal.module.css';

const MAX_PHOTO_BYTES = 12 * 1024 * 1024; // 12 MB — SDD-00 §16.5

interface NewVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: VehicleFormData) => Promise<boolean>;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  /**
   * Cuando se pasa, el modal opera en modo edición sobre este vehículo:
   * la placa se muestra pero no es editable (es el identificador natural
   * del vehículo) y el estado no se ofrece aquí (se cambia desde el
   * selector rápido o la acción "Dar de baja" en la lista).
   */
  vehicle?: FleetVehicle | null;
  /**
   * DEC-ALQ-THIRDPATH-001: la marca «elegible para tercera vía» solo la edita Gerencia (permiso FLEET.MANAGE_THIRD_PATH).
   * Solo se ofrece en modo edición.
   */
  canManageThirdPath?: boolean;
  /** Punto 10 (10-dic-2026): monto de reserva vigente (S/) para mostrar aviso preventivo sin bloquear el guardado. */
  reservationDepositAmount?: number | null;
  /** A3: acción para abrir el diálogo de corrección de placa cuando el usuario tiene FLEET.CORRECT_PLATE. */
  onCorrectPlate?: (vehicle: FleetVehicle) => void;
}

const STATUSES: { value: VehicleStatus; label: string }[] = [
  { value: 'AVAILABLE', label: 'Disponible' },
  { value: 'RENTED', label: 'Alquilado' },
  { value: 'MAINTENANCE', label: 'Mantenimiento' },
  { value: 'OUT_OF_SERVICE', label: 'Fuera de Servicio' },
];

const TRANSMISSION_REQUIRED_MESSAGE = 'Indique si el vehículo es mecánico o automático (transmisión).';
const SEAT_COUNT_BELOW_CAPACITY_MESSAGE =
  'Los asientos no pueden ser menos que la capacidad de pasajeros.';
const PASSENGER_CAPACITY_REQUIRED_MESSAGE =
  'Indique cuántos pasajeros admite el vehículo (capacidad de pasajeros, de 1 a 60).';

import { vehicleSchema, type VehicleFormValues } from './vehicle-form-schema';
export type { VehicleFormValues };

export function NewVehicleModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  errorMessage,
  onClearError,
  vehicle = null,
  canManageThirdPath = false,
  reservationDepositAmount = null,
  onCorrectPlate,
}: NewVehicleModalProps) {
  const isEditMode = vehicle !== null;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    watch,
    formState: { errors },
  } = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      plate: '',
      brand: '',
      model: '',
      year: undefined,
      color: '',
      transmission: '',
      category: 'SEDAN',
      status: 'AVAILABLE',
      dailyRate: undefined,
      depositMinimum: undefined,
      passengerCapacity: undefined,
      seatCount: '',
      chassisSerial: '',
      engineNumber: '',
      bodyType: '',
      internalCode: '',
      initialOdometerKm: '',
      kmPerDay: '',
      washPrice: '',
      extensionRate1To3Hours: '',
      extensionRate4To5Hours: '',
      kmPenaltyPerKm: '',
      suitableForTrocha: false,
      rateNormal: '',
      ratePlus: '',
      rateLibre: '',
      fuelPenaltyPerLine: '',
      fuelMaxLines: '',
    },
  });

  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [existingPhotoUrl, setExistingPhotoUrl] = useState('');
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [thirdPathEligible, setThirdPathEligible] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      reset({
        plate: '',
        brand: '',
        model: '',
        year: undefined,
        color: '',
        transmission: '',
        category: 'SEDAN',
        status: 'AVAILABLE',
        dailyRate: undefined,
        depositMinimum: undefined,
        passengerCapacity: undefined,
        seatCount: '',
        chassisSerial: '',
        engineNumber: '',
        bodyType: '',
        internalCode: '',
        initialOdometerKm: '',
        kmPerDay: '',
        washPrice: '',
        extensionRate1To3Hours: '',
        extensionRate4To5Hours: '',
        kmPenaltyPerKm: '',
        suitableForTrocha: false,
        rateNormal: '',
        ratePlus: '',
        rateLibre: '',
        fuelPenaltyPerLine: '',
        fuelMaxLines: '',
      });
      // Las siguientes llamadas setState se batchean en una sola re-render (React 18).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPendingPhotoFile(null);
      setPhotoPreviewUrl((prev) => {
        if (prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return '';
      });
      setExistingPhotoUrl('');
      setPhotoError(null);
      onClearError();
      return;
    }

    if (vehicle) {
      reset({
        plate: vehicle.plate,
        brand: vehicle.brand,
        model: vehicle.model,
        year: vehicle.year != null ? String(vehicle.year) : '',
        color: vehicle.color ?? '',
        transmission: vehicle.transmission ?? '',
        category: vehicle.category ?? 'SEDAN',
        status: vehicle.status,
        dailyRate: vehicle.dailyRate != null ? String(vehicle.dailyRate) : '',
        depositMinimum: vehicle.depositMinimum != null ? String(vehicle.depositMinimum) : '',
        passengerCapacity: vehicle.passengerCapacity != null ? String(vehicle.passengerCapacity) : '',
        seatCount: vehicle.seatCount != null ? String(vehicle.seatCount) : '',
        chassisSerial: vehicle.chassisSerial != null ? String(vehicle.chassisSerial) : '',
        engineNumber: vehicle.engineNumber != null ? String(vehicle.engineNumber) : '',
        bodyType: vehicle.bodyType != null ? String(vehicle.bodyType) : '',
        internalCode: vehicle.internalCode != null ? String(vehicle.internalCode) : '',
        initialOdometerKm: vehicle.initialOdometerKm != null ? String(vehicle.initialOdometerKm) : '',
        kmPerDay: vehicle.kmPerDay != null ? String(vehicle.kmPerDay) : '',
        washPrice: vehicle.washPrice != null ? String(vehicle.washPrice) : '',
        extensionRate1To3Hours: vehicle.extensionRate1To3Hours != null ? String(vehicle.extensionRate1To3Hours) : '',
        extensionRate4To5Hours: vehicle.extensionRate4To5Hours != null ? String(vehicle.extensionRate4To5Hours) : '',
        kmPenaltyPerKm: vehicle.kmPenaltyPerKm != null ? String(vehicle.kmPenaltyPerKm) : '',
        suitableForTrocha: vehicle.suitableForTrocha ?? false,
        rateNormal: vehicle.rateNormal != null ? String(vehicle.rateNormal) : '',
        ratePlus: vehicle.ratePlus != null ? String(vehicle.ratePlus) : '',
        rateLibre: vehicle.rateLibre != null ? String(vehicle.rateLibre) : '',
        fuelPenaltyPerLine: vehicle.fuelPenaltyPerLine != null ? String(vehicle.fuelPenaltyPerLine) : '',
        fuelMaxLines: vehicle.fuelMaxLines != null ? String(vehicle.fuelMaxLines) : '',
      });
      setPendingPhotoFile(null);
      setPhotoPreviewUrl('');
      setExistingPhotoUrl(vehicle.photoUrl ?? '');
      setThirdPathEligible(vehicle.thirdPathEligible === true);
    }
  }, [isOpen, vehicle, reset, onClearError]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isOpen && !isSubmitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen) return null;

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'image/jpeg' && file.type !== 'image/webp') {
      setPhotoError('Solo se admiten imágenes JPEG o WebP.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('El archivo supera el tamaño máximo de 12 MB.');
      e.target.value = '';
      return;
    }

    if (photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }

    const blobUrl = URL.createObjectURL(file);
    setPendingPhotoFile(file);
    setPhotoPreviewUrl(blobUrl);
    setExistingPhotoUrl('');
    setPhotoError(null);
    e.target.value = '';
  }

  function clearPhoto() {
    if (photoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(photoPreviewUrl);
    }
    setPendingPhotoFile(null);
    setPhotoPreviewUrl('');
    setExistingPhotoUrl('');
  }

  const onFormSubmit = handleSubmit((values) => {
    if (!isEditMode && !values.plate.trim()) {
      setError('plate', { message: 'La placa es obligatoria.' });
      return;
    }

    // Pedido de Fiorella (18-dic-2026): la transmisión es obligatoria al registrar; al editar vehículos antiguos es opcional.
    if (!isEditMode && !values.transmission) {
      setError('transmission', { message: TRANSMISSION_REQUIRED_MESSAGE });
      return;
    }

    const parsedYear = values.year ? parseInt(values.year, 10) : undefined;
    const parsedRate = values.dailyRate ? parseFloat(values.dailyRate) : undefined;
    // DEC-FLT-CAP-001 / Respuestas 2026-10-20 #3-#4: todo vehículo tiene capacidad > 0 (máx. 60), al registrar y al editar
    // (el botón Editar sirve para completarla en vehículos antiguos). Garantía y combustible son opcionales: si faltan,
    // la reserva/alquiler avisará para completarlos.
    const parsedSeatCountEarly = values.seatCount ? parseInt(values.seatCount, 10) : undefined;
    const parsedCapacityEarly = values.passengerCapacity ? parseInt(values.passengerCapacity, 10) : undefined;
    if (!(values.passengerCapacity ?? '').trim()) {
      setError('passengerCapacity', { message: PASSENGER_CAPACITY_REQUIRED_MESSAGE });
      return;
    }

    if (parsedSeatCountEarly != null && parsedCapacityEarly != null && parsedSeatCountEarly < parsedCapacityEarly) {
      setError('seatCount', { message: SEAT_COUNT_BELOW_CAPACITY_MESSAGE });
      return;
    }

    if (!(values.fuelPenaltyPerLine ?? '').trim()) {
      setError('fuelPenaltyPerLine', { message: 'El precio por línea de combustible es obligatorio.' });
      return;
    }

    // Decisión 04-dic-2026: el máximo de líneas del medidor es obligatorio (también al completar vehículos antiguos).
    const fuelMaxLinesRaw = (values.fuelMaxLines ?? '').trim();
    if (!/^\d+$/.test(fuelMaxLinesRaw) || Number(fuelMaxLinesRaw) < 1 || Number(fuelMaxLinesRaw) > 64) {
      setError('fuelMaxLines', { message: 'El máximo de líneas debe ser un entero entre 1 y 64.' });
      return;
    }

    // "0" es válido (garantía/combustible >= 0): solo el vacío se omite.
    const parsedDepositMinimum = values.depositMinimum ? parseFloat(values.depositMinimum) : undefined;
    const parsedCapacity = values.passengerCapacity ? parseInt(values.passengerCapacity, 10) : undefined;
    const parsedSeatCount = values.seatCount ? parseInt(values.seatCount, 10) : undefined;
    const parsedRateNormal = values.rateNormal ? parseFloat(values.rateNormal) : undefined;
    const parsedRatePlus = values.ratePlus ? parseFloat(values.ratePlus) : undefined;
    const parsedRateLibre = values.rateLibre ? parseFloat(values.rateLibre) : undefined;
    const parsedFuelPenaltyPerLine = parseFloat(values.fuelPenaltyPerLine);

    // #64/#79: los datos de plantilla solo los guarda Gerencia; para el resto no se envían (el back responde 403 si cambian).
    const templateData = canManageThirdPath
      ? {
          chassisSerial: (values.chassisSerial ?? '').trim(),
          engineNumber: (values.engineNumber ?? '').trim(),
          bodyType: (values.bodyType ?? '').trim(),
          internalCode: (values.internalCode ?? '').trim(),
          ...(values.initialOdometerKm ? { initialOdometerKm: parseInt(values.initialOdometerKm, 10) } : {}),
          ...(values.washPrice ? { washPrice: parseFloat(values.washPrice) } : {}),
          ...(values.extensionRate1To3Hours ? { extensionRate1To3Hours: parseFloat(values.extensionRate1To3Hours) } : {}),
          ...(values.extensionRate4To5Hours ? { extensionRate4To5Hours: parseFloat(values.extensionRate4To5Hours) } : {}),
          ...(values.kmPerDay ? { kmPerDay: parseInt(values.kmPerDay, 10) } : {}),
          ...(values.kmPenaltyPerKm ? { kmPenaltyPerKm: parseFloat(values.kmPenaltyPerKm) } : {}),
        }
      : undefined;

    void onSubmit({
      plate: values.plate.trim().toUpperCase(),
      // 16-dic-2026 (reunion Fiorella): marca, modelo y color se guardan en MAYÚSCULAS.
      brand: values.brand.trim().toUpperCase(),
      model: values.model.trim().toUpperCase(),
      year: parsedYear,
      color: values.color?.trim().toUpperCase() || undefined,
      category: values.category,
      ...(values.transmission ? { transmission: values.transmission } : {}),
      status: values.status as VehicleStatus,
      dailyRate: parsedRate,
      depositMinimum: parsedDepositMinimum,
      passengerCapacity: parsedCapacity,
      seatCount: parsedSeatCount,
      templateData,
      suitableForTrocha: values.suitableForTrocha ?? false,
      rateNormal: parsedRateNormal,
      ratePlus: parsedRatePlus,
      rateLibre: parsedRateLibre,
      fuelPenaltyPerLine: parsedFuelPenaltyPerLine,
      fuelMaxLines: Number(fuelMaxLinesRaw),
      ...(isEditMode && canManageThirdPath ? { thirdPathEligible } : {}),
      photoFile: pendingPhotoFile ?? undefined,
      photoUrl: pendingPhotoFile ? undefined : (existingPhotoUrl.trim() || undefined),
    }).then((success) => {
      if (success) onClose();
    });
  });

  const firstFieldError =
    errors.plate?.message ??
    errors.brand?.message ??
    errors.model?.message ??
    errors.year?.message ??
    errors.transmission?.message ??
    errors.dailyRate?.message ??
    errors.depositMinimum?.message ??
    errors.passengerCapacity?.message ??
    errors.seatCount?.message ??
    errors.chassisSerial?.message ??
    errors.engineNumber?.message ??
    errors.bodyType?.message ??
    errors.internalCode?.message ??
    errors.initialOdometerKm?.message ??
    errors.washPrice?.message ??
    errors.extensionRate1To3Hours?.message ??
    errors.extensionRate4To5Hours?.message ??
    errors.kmPerDay?.message ??
    errors.kmPenaltyPerKm?.message;

  const activeError = photoError ?? firstFieldError ?? errorMessage;
  const watchedDepositMinimum = watch('depositMinimum');

  return (
    <div className={styles.overlay}>
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-vehicle-title"
      >
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          disabled={isSubmitting}
          aria-label="Cerrar modal"
        >
          ✕
        </button>

        <h2 id="new-vehicle-title" className={styles.title}>
          {isEditMode ? 'Editar Vehículo' : 'Registrar Vehículo'}
        </h2>
        <p className={styles.description}>
          {isEditMode
            ? 'Actualice los datos del vehículo. La placa y el estado no se editan desde aquí.'
            : 'Ingrese los datos del nuevo vehículo para agregarlo al catálogo de la sede actual.'}
        </p>

        {activeError && <div className={styles.errorText}>{activeError}</div>}

        <form onSubmit={onFormSubmit} className={styles.form} noValidate>
          <VehicleBasicInfoSection
            register={register}
            errors={errors}
            isSubmitting={isSubmitting}
            isEditMode={isEditMode}
            plateAction={
              isEditMode && vehicle && onCorrectPlate ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => onCorrectPlate(vehicle)}
                  disabled={isSubmitting}
                  data-testid="btn-correct-plate-in-edit"
                >
                  Corregir placa
                </Button>
              ) : undefined
            }
          />

          <VehiclePricingSection
            register={register}
            errors={errors}
            isSubmitting={isSubmitting}
            isEditMode={isEditMode}
            vehicle={vehicle}
            depositMinimumValue={watchedDepositMinimum}
            reservationDepositAmount={reservationDepositAmount}
          />

          <VehicleTemplateDataSection
            register={register}
            errors={errors}
            isSubmitting={isSubmitting}
            canEdit={canManageThirdPath}
          />

          {isEditMode && canManageThirdPath && (
            <label className={styles.field}>
              <span>
                <input
                  type="checkbox"
                  checked={thirdPathEligible}
                  onChange={(e) => setThirdPathEligible(e.target.checked)}
                  disabled={isSubmitting}
                />{' '}
                Elegible para tercera vía notarial
              </span>
              <span className={styles.fieldHint}>
                Marca de vehículo «de menor costo relativo» (BR-ALQ-004). Solo Gerencia puede cambiarla; aplica junto con la
                verificación biométrica del cliente.
              </span>
            </label>
          )}

          {!isEditMode && (
            <label className={styles.field}>
              Estado Inicial
              <select
                className={styles.select}
                {...register('status')}
                disabled={isSubmitting}
              >
                {STATUSES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <VehiclePhotoSection
            photoPreviewUrl={photoPreviewUrl}
            existingPhotoUrl={existingPhotoUrl}
            isSubmitting={isSubmitting}
            fileInputRef={fileInputRef}
            onFileChange={handleFileChange}
            onClearPhoto={clearPhoto}
          />

          <div className={styles.actions}>
            <Button
              type="button"
              variant="secondary"
              className={styles.cancelButton}
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              className={styles.submitButton}
              disabled={isSubmitting}
            >
              {isSubmitting
                ? pendingPhotoFile
                  ? 'Subiendo foto...'
                  : isEditMode
                    ? 'Guardando...'
                    : 'Registrando...'
                : isEditMode
                  ? 'Guardar Cambios'
                  : 'Registrar Vehículo'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
