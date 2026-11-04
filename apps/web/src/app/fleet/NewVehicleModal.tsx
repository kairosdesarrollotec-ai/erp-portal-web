import { useState, useRef, useEffect, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '../../design-system';
import type { VehicleFormData } from './useFleetList';
import type { FleetVehicle, VehicleStatus } from './fleet-client';
import { VehicleBasicInfoSection } from './VehicleBasicInfoSection';
import { VehiclePhotoSection } from './VehiclePhotoSection';
import { VehiclePricingSection } from './VehiclePricingSection';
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
}

const STATUSES: { value: VehicleStatus; label: string }[] = [
  { value: 'AVAILABLE', label: 'Disponible' },
  { value: 'RENTED', label: 'Alquilado' },
  { value: 'MAINTENANCE', label: 'Mantenimiento' },
  { value: 'OUT_OF_SERVICE', label: 'Fuera de Servicio' },
];

const PASSENGER_CAPACITY_REQUIRED_MESSAGE =
  'Indique cuántos pasajeros admite el vehículo (capacidad de pasajeros, de 1 a 60).';

const vehicleSchema = z.object({
  plate: z.string(),
  brand: z.string().min(1, 'La marca es obligatoria.'),
  model: z.string().min(1, 'El modelo es obligatorio.'),
  year: z.string().refine(
    (v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1950 && Number(v) <= 2100),
    { message: 'Ingrese un año válido entre 1950 y 2100.' },
  ),
  color: z.string(),
  category: z.string(),
  status: z.enum(['AVAILABLE', 'RENTED', 'MAINTENANCE', 'OUT_OF_SERVICE']),
  dailyRate: z.string().refine((v) => v === '' || (Number(v) > 0 && !isNaN(Number(v))), {
    message: 'La tarifa diaria debe ser mayor a 0.',
  }),
  depositMinimum: z.string().refine((v) => v === '' || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La garantía debe ser un monto mayor o igual a 0.',
  }),
  passengerCapacity: z.string().refine(
    (v) => v === '' || (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 60),
    { message: 'La capacidad de pasajeros debe ser un entero entre 1 y 60.' },
  ),
  fuelPrice: z.string().refine((v) => v === '' || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'El precio del combustible debe ser un monto mayor o igual a 0.',
  }),
  suitableForTrocha: z.boolean().optional(),
  rateNormal: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa Normal debe ser un monto mayor o igual a 0.',
  }),
  ratePlus: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa Plus debe ser un monto mayor o igual a 0.',
  }),
  rateLibre: z.string().optional().refine((v) => !v || (Number(v) >= 0 && !isNaN(Number(v))), {
    message: 'La tarifa Libre debe ser un monto mayor o igual a 0.',
  }),
  // Decisión de negocio 28-oct #1: el precio por línea de combustible es obligatorio al registrar un vehículo.
  // Obligatorio solo al REGISTRAR (se exige en el submit); en edición de vehículos antiguos puede quedar vacío.
  fuelPenaltyPerLine: z
    .string()
    .refine((v) => v.trim() === '' || (Number(v) > 0 && !isNaN(Number(v))), {
      message: 'La multa por línea faltante debe ser un monto mayor a 0.',
    }),
});

export type VehicleFormValues = z.infer<typeof vehicleSchema>;

export function NewVehicleModal({
  isOpen,
  onClose,
  onSubmit,
  isSubmitting,
  errorMessage,
  onClearError,
  vehicle = null,
  canManageThirdPath = false,
}: NewVehicleModalProps) {
  const isEditMode = vehicle !== null;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      plate: '',
      brand: '',
      model: '',
      year: undefined,
      color: '',
      category: 'SEDAN',
      status: 'AVAILABLE',
      dailyRate: undefined,
      depositMinimum: undefined,
      passengerCapacity: undefined,
      fuelPrice: undefined,
      suitableForTrocha: false,
      rateNormal: '',
      ratePlus: '',
      rateLibre: '',
      fuelPenaltyPerLine: '',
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
        category: 'SEDAN',
        status: 'AVAILABLE',
        dailyRate: undefined,
        depositMinimum: undefined,
        passengerCapacity: undefined,
        fuelPrice: undefined,
        suitableForTrocha: false,
        rateNormal: '',
        ratePlus: '',
        rateLibre: '',
        fuelPenaltyPerLine: '',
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
        category: vehicle.category ?? 'SEDAN',
        status: vehicle.status,
        dailyRate: vehicle.dailyRate != null ? String(vehicle.dailyRate) : '',
        depositMinimum: vehicle.depositMinimum != null ? String(vehicle.depositMinimum) : '',
        passengerCapacity: vehicle.passengerCapacity != null ? String(vehicle.passengerCapacity) : '',
        fuelPrice: vehicle.fuelPrice != null ? String(vehicle.fuelPrice) : '',
        suitableForTrocha: vehicle.suitableForTrocha ?? false,
        rateNormal: vehicle.rateNormal != null ? String(vehicle.rateNormal) : '',
        ratePlus: vehicle.ratePlus != null ? String(vehicle.ratePlus) : '',
        rateLibre: vehicle.rateLibre != null ? String(vehicle.rateLibre) : '',
        fuelPenaltyPerLine: vehicle.fuelPenaltyPerLine != null ? String(vehicle.fuelPenaltyPerLine) : '',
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

    const parsedYear = values.year ? parseInt(values.year, 10) : undefined;
    const parsedRate = values.dailyRate ? parseFloat(values.dailyRate) : undefined;
    // DEC-FLT-CAP-001 / Respuestas 2026-10-20 #3-#4: todo vehículo tiene capacidad > 0 (máx. 60), al registrar y al editar
    // (el botón Editar sirve para completarla en vehículos antiguos). Garantía y combustible son opcionales: si faltan,
    // la reserva/alquiler avisará para completarlos.
    if (!(values.passengerCapacity ?? '').trim()) {
      setError('passengerCapacity', { message: PASSENGER_CAPACITY_REQUIRED_MESSAGE });
      return;
    }

    if (!isEditMode && !(values.fuelPenaltyPerLine ?? '').trim()) {
      setError('fuelPenaltyPerLine', { message: 'Indica la multa de combustible por línea faltante.' });
      return;
    }

    // "0" es válido (garantía/combustible >= 0): solo el vacío se omite.
    const parsedDepositMinimum = values.depositMinimum ? parseFloat(values.depositMinimum) : undefined;
    const parsedCapacity = values.passengerCapacity ? parseInt(values.passengerCapacity, 10) : undefined;
    const parsedFuelPrice = values.fuelPrice ? parseFloat(values.fuelPrice) : undefined;
    const parsedRateNormal = values.rateNormal ? parseFloat(values.rateNormal) : undefined;
    const parsedRatePlus = values.ratePlus ? parseFloat(values.ratePlus) : undefined;
    const parsedRateLibre = values.rateLibre ? parseFloat(values.rateLibre) : undefined;
    const parsedFuelPenaltyPerLine = values.fuelPenaltyPerLine ? parseFloat(values.fuelPenaltyPerLine) : undefined;

    void onSubmit({
      plate: values.plate.trim().toUpperCase(),
      brand: values.brand.trim(),
      model: values.model.trim(),
      year: parsedYear,
      color: values.color?.trim() || undefined,
      category: values.category,
      status: values.status as VehicleStatus,
      dailyRate: parsedRate,
      depositMinimum: parsedDepositMinimum,
      passengerCapacity: parsedCapacity,
      fuelPrice: parsedFuelPrice,
      suitableForTrocha: values.suitableForTrocha ?? false,
      rateNormal: parsedRateNormal,
      ratePlus: parsedRatePlus,
      rateLibre: parsedRateLibre,
      fuelPenaltyPerLine: parsedFuelPenaltyPerLine,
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
    errors.dailyRate?.message ??
    errors.depositMinimum?.message ??
    errors.passengerCapacity?.message ??
    errors.fuelPrice?.message;

  const activeError = photoError ?? firstFieldError ?? errorMessage;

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
          />

          <VehiclePricingSection
            register={register}
            errors={errors}
            isSubmitting={isSubmitting}
            isEditMode={isEditMode}
            vehicle={vehicle}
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
