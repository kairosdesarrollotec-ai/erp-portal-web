import { type UseFormRegister, type FieldErrors } from 'react-hook-form';
import type { FleetVehicle } from './fleet-client';
import type { VehicleFormValues } from './NewVehicleModal';
import styles from './NewVehicleModal.module.css';

interface VehiclePricingSectionProps {
  register: UseFormRegister<VehicleFormValues>;
  errors: FieldErrors<VehicleFormValues>;
  isSubmitting: boolean;
  isEditMode: boolean;
  vehicle?: FleetVehicle | null;
  /** Punto 10 (10-dic-2026): valor actual de depositMinimum en el formulario para aviso preventivo. */
  depositMinimumValue?: string | number | null;
  /** Punto 10 (10-dic-2026): monto de reserva vigente de la empresa (p. ej. S/ 300). */
  reservationDepositAmount?: number | null;
}

function formatShortPen(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export function VehiclePricingSection({
  register,
  errors,
  isSubmitting,
  isEditMode,
  vehicle,
  depositMinimumValue,
  reservationDepositAmount = null,
}: VehiclePricingSectionProps) {
  const rawDeposit =
    depositMinimumValue !== undefined && depositMinimumValue !== null && String(depositMinimumValue).trim() !== ''
      ? Number(depositMinimumValue)
      : null;
  const depositBelowReservation =
    reservationDepositAmount != null &&
    reservationDepositAmount > 0 &&
    rawDeposit != null &&
    Number.isFinite(rawDeposit) &&
    rawDeposit >= 0 &&
    rawDeposit < reservationDepositAmount;

  return (
    <>
      <div className={styles.gridThree}>
        <label className={styles.field}>
          Garantía (S/) (opcional)
          <input
            type="number"
            step="0.01"
            min="0"
            className={styles.input}
            {...register('depositMinimum')}
            placeholder="Ej. 500.00"
            disabled={isSubmitting}
            aria-invalid={!!errors.depositMinimum}
          />
          {depositBelowReservation && reservationDepositAmount != null && rawDeposit != null && (
            <span className={styles.fieldHint} role="status" data-testid="deposit-below-reservation-warning">
              La garantía (S/ {formatShortPen(rawDeposit)}) es menor que el monto de reserva vigente (S/{' '}
              {formatShortPen(reservationDepositAmount)}). Este vehículo no podrá reservarse.
            </span>
          )}
          {(!isEditMode || vehicle?.depositMinimum == null) && !depositBelowReservation && (
            <span className={styles.fieldHint}>Si no lo sabe, se le avisará al reservar o alquilar este vehículo.</span>
          )}
        </label>

        <label className={styles.field}>
          Capacidad de pasajeros *
          <input
            type="number"
            step="1"
            min="1"
            max="60"
            className={styles.input}
            {...register('passengerCapacity')}
            placeholder="Ej. 5"
            disabled={isSubmitting}
            required
            aria-invalid={!!errors.passengerCapacity}
          />
          {isEditMode && vehicle?.passengerCapacity == null && (
            <span className={styles.fieldHint} role="note">
              Falta registrar la capacidad de este vehículo. Indique cuántos pasajeros admite.
            </span>
          )}
        </label>

        <label className={styles.field}>
          Precio del combustible (S/ por unidad) (opcional)
          <input
            type="number"
            step="0.01"
            min="0"
            className={styles.input}
            {...register('fuelPrice')}
            placeholder="Ej. 4.50"
            disabled={isSubmitting}
            aria-invalid={!!errors.fuelPrice}
          />
          {(!isEditMode || vehicle?.fuelPrice == null) && (
            <span className={styles.fieldHint}>Si no lo sabe, se le avisará al reservar o alquilar este vehículo.</span>
          )}
        </label>
      </div>

      <div className={styles.gridThree}>
        <label className={styles.field}>
          Tarifa Plan Normal (S/) (opcional)
          <input
            type="number"
            step="0.01"
            min="0"
            className={styles.input}
            {...register('rateNormal')}
            placeholder="Ej. 250.00"
            disabled={isSubmitting}
            aria-invalid={!!errors.rateNormal}
          />
        </label>

        <label className={styles.field}>
          Tarifa Plan Plus (S/) (opcional)
          <input
            type="number"
            step="0.01"
            min="0"
            className={styles.input}
            {...register('ratePlus')}
            placeholder="Ej. 280.00"
            disabled={isSubmitting}
            aria-invalid={!!errors.ratePlus}
          />
        </label>

        <label className={styles.field}>
          Tarifa Plan Libre (S/) (opcional)
          <input
            type="number"
            step="0.01"
            min="0"
            className={styles.input}
            {...register('rateLibre')}
            placeholder="Ej. 320.00"
            disabled={isSubmitting}
            aria-invalid={!!errors.rateLibre}
          />
        </label>
      </div>

      <div className={styles.gridTwo}>
        <label className={styles.field}>
          Multa combustible por línea (S/) *
          <input
            type="number"
            step="0.01"
            min="0"
            className={styles.input}
            {...register('fuelPenaltyPerLine')}
            placeholder="Ej. 35.00"
            disabled={isSubmitting}
            aria-invalid={!!errors.fuelPenaltyPerLine}
          />
          <span className={styles.fieldHint}>
            Precio por cada línea de combustible faltante (líneas del RNC): la multa de devolución es líneas faltantes entre entrega y devolución × este precio.
          </span>
          {errors.fuelPenaltyPerLine?.message && (
            <span role="alert" className={styles.errorText}>
              {String(errors.fuelPenaltyPerLine.message)}
            </span>
          )}
        </label>

        <label className={styles.field}>
          Máximo de líneas del medidor de combustible *
          <input
            type="number"
            step="1"
            min="1"
            max="64"
            className={styles.input}
            {...register('fuelMaxLines')}
            placeholder="Ej. 16"
            disabled={isSubmitting}
            aria-invalid={!!errors.fuelMaxLines}
          />
          <span className={styles.fieldHint}>
            Líneas que tiene el tablero de este vehículo cuando está lleno. El RNC de entrega y devolución se registra de 0 a este máximo.
          </span>
          {errors.fuelMaxLines?.message && (
            <span role="alert" className={styles.errorText}>
              {String(errors.fuelMaxLines.message)}
            </span>
          )}
        </label>

        <label className={styles.field}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1.25rem' }}>
            <input
              type="checkbox"
              {...register('suitableForTrocha')}
              disabled={isSubmitting}
            />{' '}
            Apto para trocha / afirmado
          </span>
          <span className={styles.fieldHint}>Permite cotizar este vehículo en rutas con trocha (DEC-CON-TROCHA-001).</span>
        </label>
      </div>
    </>
  );
}
