import { type UseFormRegister, type FieldErrors } from 'react-hook-form';
import type { VehicleFormValues } from './NewVehicleModal';
import styles from './NewVehicleModal.module.css';

const CATEGORIES = [
  { value: 'SEDAN', label: 'Sedán' },
  { value: 'SUV', label: 'SUV' },
  { value: 'PICKUP', label: 'Pick-up' },
  { value: 'HATCHBACK', label: 'Hatchback' },
  { value: 'VAN', label: 'Van' },
  { value: 'COMPACTO', label: 'Compacto' },
];

interface VehicleBasicInfoSectionProps {
  register: UseFormRegister<VehicleFormValues>;
  errors: FieldErrors<VehicleFormValues>;
  isSubmitting: boolean;
  isEditMode: boolean;
}

export function VehicleBasicInfoSection({
  register,
  errors,
  isSubmitting,
  isEditMode,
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
        </label>

        <label className={styles.field}>
          Categoría
          <select
            className={styles.select}
            {...register('category')}
            disabled={isSubmitting}
          >
            {CATEGORIES.map((cat) => (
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

      <div className={styles.gridThree}>
        <label className={styles.field}>
          Año
          <input
            type="number"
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
          <input
            type="number"
            step="0.01"
            min="1"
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
