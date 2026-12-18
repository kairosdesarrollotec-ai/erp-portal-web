import { type ReactNode } from 'react';
import { type UseFormRegister, type FieldErrors } from 'react-hook-form';
import { NumericInput } from '../../design-system';
import type { VehicleFormValues } from './NewVehicleModal';
import { VEHICLE_CATEGORIES } from './vehicle-categories';
import styles from './NewVehicleModal.module.css';

interface VehicleBasicInfoSectionProps {
  register: UseFormRegister<VehicleFormValues>;
  errors: FieldErrors<VehicleFormValues>;
  isSubmitting: boolean;
  isEditMode: boolean;
  plateAction?: ReactNode;
}

export function VehicleBasicInfoSection({
  register,
  errors,
  isSubmitting,
  isEditMode,
  plateAction,
}: VehicleBasicInfoSectionProps) {
  return (
    <>
      <div className={styles.gridTwo}>
        <label className={styles.field}>
          Placa {isEditMode ? '' : '*'}
          <input
            type="text"
            className={styles.input}
            {...register('plate', {
              setValueAs: (v: string) => v.toUpperCase(),
            })}
            placeholder="ABC-123"
            maxLength={10}
            disabled={isSubmitting || isEditMode}
            readOnly={isEditMode}
            aria-invalid={!!errors.plate}
          />
          {plateAction}
        </label>

        <label className={styles.field}>
          Categoría
          <select
            className={styles.select}
            {...register('category')}
            disabled={isSubmitting}
          >
            {VEHICLE_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.gridTwo}>
        <label className={styles.field}>
          Marca *
          <input
            type="text"
            className={styles.input}
            {...register('brand')}
            placeholder="Toyota, Hyundai, Nissan..."
            disabled={isSubmitting}
            aria-invalid={!!errors.brand}
          />
        </label>

        <label className={styles.field}>
          Modelo *
          <input
            type="text"
            className={styles.input}
            {...register('model')}
            placeholder="Hilux, Tucson, Frontier..."
            disabled={isSubmitting}
            aria-invalid={!!errors.model}
          />
        </label>
      </div>

      <div className={styles.gridTwo}>
        <label className={styles.field}>
          Transmisión {isEditMode ? '' : '*'}
          <select
            className={styles.select}
            {...register('transmission')}
            disabled={isSubmitting}
            aria-invalid={!!errors.transmission}
            data-testid="vehicle-transmission-select"
          >
            <option value="">{isEditMode ? 'Sin registrar' : 'Seleccione…'}</option>
            <option value="MANUAL">Mecánica</option>
            <option value="AUTOMATIC">Automática</option>
          </select>
        </label>
      </div>

      <div className={styles.gridThree}>
        <label className={styles.field}>
          Año
          <NumericInput
            className={styles.input}
            {...register('year')}
            placeholder="2024"
            min={1950}
            max={2100}
            disabled={isSubmitting}
            aria-invalid={!!errors.year}
          />
        </label>

        <label className={styles.field}>
          Color
          <input
            type="text"
            className={styles.input}
            {...register('color')}
            placeholder="Blanco, Gris, Rojo..."
            disabled={isSubmitting}
          />
        </label>

        <label className={styles.field}>
          Tarifa diaria (S/)
          <NumericInput
            decimal
            min={1}
            className={styles.input}
            {...register('dailyRate')}
            placeholder="250.00"
            disabled={isSubmitting}
            aria-invalid={!!errors.dailyRate}
          />
        </label>
      </div>
    </>
  );
}
