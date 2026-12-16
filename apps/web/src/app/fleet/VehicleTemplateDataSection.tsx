import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { NumericInput } from '../../design-system';
import styles from './NewVehicleModal.module.css';
import type { VehicleFormValues } from './vehicle-form-schema';

interface VehicleTemplateDataSectionProps {
  register: UseFormRegister<VehicleFormValues>;
  errors: FieldErrors<VehicleFormValues>;
  isSubmitting: boolean;
  /** Solo Gerencia (FLEET.MANAGE_THIRD_PATH) edita estos datos; para el resto se muestran bloqueados. */
  canEdit: boolean;
}

/**
 * Backlog #64/#79 (16-dic-2026): datos del vehículo que pide la plantilla del contrato.
 * Todos son opcionales; cada cambio queda en la auditoría del vehículo.
 */
export function VehicleTemplateDataSection({ register, errors, isSubmitting, canEdit }: VehicleTemplateDataSectionProps) {
  const disabled = isSubmitting || !canEdit;
  const error = (name: keyof VehicleFormValues) =>
    errors[name]?.message ? (
      <span role="alert" className={styles.errorText}>
        {String(errors[name]?.message)}
      </span>
    ) : null;

  return (
    <fieldset data-testid="vehicle-template-data" style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className={styles.fieldHint} style={{ fontWeight: 600 }}>
        Datos para el contrato (plantilla)
      </legend>
      {!canEdit && (
        <span className={styles.fieldHint} role="note">
          Solo Gerencia puede registrar o cambiar estos datos.
        </span>
      )}

      <div className={styles.gridTwo}>
        <label className={styles.field}>
          Serie / chasis (opcional)
          <input className={styles.input} {...register('chassisSerial')} placeholder="Ej. JTFHX02P100123456" disabled={disabled} maxLength={40} />
          {error('chassisSerial')}
        </label>
        <label className={styles.field}>
          Número de motor (opcional)
          <input className={styles.input} {...register('engineNumber')} placeholder="Ej. 1KD1234567" disabled={disabled} maxLength={40} />
          {error('engineNumber')}
        </label>
        <label className={styles.field}>
          Carrocería (opcional)
          <input className={styles.input} {...register('bodyType')} placeholder="Ej. Camioneta pickup" disabled={disabled} maxLength={60} />
          {error('bodyType')}
        </label>
        <label className={styles.field}>
          Código interno del vehículo (opcional)
          <input className={styles.input} {...register('internalCode')} placeholder="Ej. V3" disabled={disabled} maxLength={20} />
          <span className={styles.fieldHint}>Es el «V3» de la codificación VR-GA-CT-PN-V3-VS.13 de los documentos.</span>
          {error('internalCode')}
        </label>
        <label className={styles.field}>
          Kilometraje inicial (km) (opcional)
          <NumericInput min={0} className={styles.input} {...register('initialOdometerKm')} placeholder="Ej. 15250" disabled={disabled} />
          {error('initialOdometerKm')}
        </label>
        <label className={styles.field}>
          Lavado (S/) (opcional)
          <NumericInput decimal min={0} className={styles.input} {...register('washPrice')} placeholder="Ej. 25.00" disabled={disabled} />
          {error('washPrice')}
        </label>
        <label className={styles.field}>
          Ampliación de 1 a 3 horas (S/) (opcional)
          <NumericInput decimal min={0} className={styles.input} {...register('extensionRate1To3Hours')} placeholder="Ej. 40.00" disabled={disabled} />
          {error('extensionRate1To3Hours')}
        </label>
        <label className={styles.field}>
          Ampliación de 4 a 5 horas (S/) (opcional)
          <NumericInput decimal min={0} className={styles.input} {...register('extensionRate4To5Hours')} placeholder="Ej. 80.00" disabled={disabled} />
          {error('extensionRate4To5Hours')}
        </label>
        <label className={styles.field}>
          Km por día (opcional)
          <NumericInput min={0} className={styles.input} {...register('kmPerDay')} placeholder="Ej. 200" disabled={disabled} />
          {error('kmPerDay')}
        </label>
        <label className={styles.field}>
          Penalidad por km excedido (S/) (opcional)
          <NumericInput decimal min={0} className={styles.input} {...register('kmPenaltyPerKm')} placeholder="Ej. 1.50" disabled={disabled} />
          {error('kmPenaltyPerKm')}
        </label>
      </div>
    </fieldset>
  );
}
