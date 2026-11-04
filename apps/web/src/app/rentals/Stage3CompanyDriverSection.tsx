import { useNavigate } from 'react-router-dom';
import { formatPen } from './guarantee-breakdown';
import type { CompanyDriverChargeResponse } from './rentals-client';
import { Button } from '../../design-system';
import styles from './RentalStageForms.module.css';

interface Stage3CompanyDriverSectionProps {
  id: string;
  context: { companyId: string; branchId: string } | null;
  showDriverRate: boolean;
  canSetDriverRate: boolean;
  rateBusy: boolean;
  rateClosed: boolean;
  rateError: string | null;
  rateSaved: boolean;
  rateDefined: boolean;
  contractIsCompanyDriver: boolean;
  driverCharge: CompanyDriverChargeResponse | null;
  driverRate: string;
  driverRateValid: boolean;
  driverRateTrim: string;
  setDriverRate: (val: string) => void;
  setRateSaved: (val: boolean) => void;
  onSaveRate: () => void;
}

export function Stage3CompanyDriverSection({
  id,
  context,
  showDriverRate,
  canSetDriverRate,
  rateBusy,
  rateClosed,
  rateError,
  rateSaved,
  rateDefined,
  contractIsCompanyDriver,
  driverCharge,
  driverRate,
  driverRateValid,
  driverRateTrim,
  setDriverRate,
  setRateSaved,
  onSaveRate,
}: Stage3CompanyDriverSectionProps) {
  const navigate = useNavigate();

  if (!showDriverRate) return null;

  return (
    <fieldset className={styles.fieldset} data-testid="company-driver-rate">
      <legend>Servicio de conductor de la empresa</legend>
      <p className={styles.summaryLine}>Servicio de conductor: tarifa diaria × días (sin garantía).</p>
      <label className={styles.fieldLabel} htmlFor="company-driver-daily-rate">
        Tarifa diaria del conductor (S/)
      </label>
      <input
        id="company-driver-daily-rate"
        className={styles.input}
        type="number"
        min="0.01"
        step="0.01"
        inputMode="decimal"
        value={driverRate}
        onChange={(e) => {
          setDriverRate(e.target.value);
          setRateSaved(false);
        }}
        disabled={!canSetDriverRate || rateBusy || rateClosed}
        required
        aria-invalid={!driverRateValid}
        aria-describedby="company-driver-rate-hint"
      />
      <span id="company-driver-rate-hint" className={styles.fieldHint}>
        Obligatoria. Monto mayor que 0 con máximo 2 decimales; se digita a mano en cada alquiler y solo se puede cambiar hasta
        completar la entrega.
      </span>
      {rateClosed && (
        <p className={styles.blockedNotice} role="status" data-testid="driver-rate-closed">
          La tarifa diaria ya no se puede cambiar: el proceso de alquiler terminó (la entrega ya se completó).
        </p>
      )}
      {!driverRateValid && (
        <span className={styles.evidenceError} role="alert">
          La tarifa diaria debe ser mayor que 0 y tener como máximo 2 decimales.
        </span>
      )}
      {!canSetDriverRate && (
        <p className={styles.blockedNotice}>No tienes permiso para digitar la tarifa diaria del conductor.</p>
      )}
      {contractIsCompanyDriver && !rateDefined && (
        <p className={styles.blockedNotice} role="status" data-testid="driver-rate-not-defined">
          Tarifa diaria no definida: digítala y pulsa «Guardar tarifa»; sin ella no se puede continuar a la entrega ni terminar el alquiler.
        </p>
      )}
      {contractIsCompanyDriver && driverCharge?.source === 'ENV' && (
        <p className={styles.fieldHint} role="status" data-testid="driver-rate-env">
          Referencia del sistema: {formatPen(parseFloat(driverCharge.dailyRate))} por día. No sustituye a la tarifa digitada: debes
          digitar la tarifa de este alquiler.
        </p>
      )}
      {contractIsCompanyDriver && driverCharge?.source === 'MANUAL' && (
        <p className={styles.summaryLine} role="status" data-testid="driver-rate-manual">
          Tarifa digitada en este alquiler: {formatPen(parseFloat(driverCharge.dailyRate))} por día × {driverCharge.days} día(s) ={' '}
          {formatPen(parseFloat(driverCharge.total))}.
        </p>
      )}
      {!contractIsCompanyDriver && !driverRateTrim && (
        <p className={styles.fieldHint} role="status" data-testid="driver-rate-pending">
          Falta digitar la tarifa diaria del conductor: es obligatoria para formalizar el contrato y terminar el alquiler.
        </p>
      )}
      {!contractIsCompanyDriver && driverRateTrim && driverRateValid && (
        <p className={styles.fieldHint} role="status">
          La tarifa se guardará al formalizar el contrato.
        </p>
      )}
      {contractIsCompanyDriver && canSetDriverRate && !rateClosed && (
        <div className={styles.modalActions}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className={styles.retryButton}
            onClick={onSaveRate}
            disabled={rateBusy || !driverRateTrim || !driverRateValid}
          >
            Guardar tarifa
          </Button>
          {rateSaved && (
            <span role="status" className={styles.fieldHint}>
              Tarifa guardada.
            </span>
          )}
        </div>
      )}
      {rateError && (
        <p className={styles.blockedNotice} role="alert">
          {rateError}
        </p>
      )}
      {contractIsCompanyDriver && (
        <Button
          type="button"
          variant="secondary"
          className={styles.secondaryButton}
          disabled={!rateDefined && !rateClosed}
          onClick={() => navigate(`/alquileres/${id}/entrega-04`, { state: context })}
        >
          Continuar a la entrega
        </Button>
      )}
    </fieldset>
  );
}
