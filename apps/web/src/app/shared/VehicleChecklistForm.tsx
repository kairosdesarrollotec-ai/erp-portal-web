import { Fragment } from 'react';
import { FIV_ITEMS, FCKE_ITEMS, type ChecklistItemStatus } from './vehicle-checklist-items';
import {
  MAL_RIO_WARNING_TEXT,
  MIN_MAL_OBSERVATION_LENGTH,
  itemObservationKey,
  zoneForCategory,
  zoneObservationKey,
} from './checklist-observations';
import styles from './VehicleChecklistForm.module.css';

export interface VehicleChecklistValues {
  [key: string]: unknown;
}

interface VehicleChecklistFormProps {
  values: VehicleChecklistValues;
  onChange: (key: string, value: string | number | boolean) => void;
  disabled?: boolean;
  /** Muestra el campo de observación opcional por implemento (FCKE) y por zona (FIV). Solo la entrega lo usa. */
  showObservations?: boolean;
}

export function VehicleChecklistForm({ values, onChange, disabled = false, showObservations = false }: VehicleChecklistFormProps) {
  // H-06 (28-oct): el nivel NO se asume; hasta que la persona lo elige queda "sin registrar" y se exige para continuar.
  const fuelLines: number | null = typeof values['rnc_nivel_combustible_lineas'] === 'number' ? Number(values['rnc_nivel_combustible_lineas']) : null;
  const odometerVal = typeof values['odometerKm'] === 'number' ? values['odometerKm'] : values['rnc_kilometraje'];
  const odometer = typeof odometerVal === 'number' ? Number(odometerVal) : '';

  function observationValue(key: string): string {
    return typeof values[key] === 'string' ? (values[key] as string) : '';
  }

  function setStatus(key: string, status: ChecklistItemStatus) {
    if (disabled) return;
    onChange(key, status);
  }

  return (
    <div className={styles.container}>
      {/* RNC - Registro de Nivel de Combustible (Formato 06) */}
      <fieldset className={styles.section}>
        <legend className={styles.legend}>Registro de Combustible y Kilometraje (RNC - Formato 06)</legend>
        <p className={styles.hint}>
          Registra el nivel de combustible en líneas enteras y el kilometraje exacto del odómetro (Formato 06 RNC).
        </p>
        <div className={styles.rncGrid}>
          <div className={styles.field}>
            <label htmlFor="rnc-fuel-lines" className={styles.label}>
              Nivel de combustible (Líneas): <strong>{fuelLines === null ? 'Sin registrar' : `${fuelLines} líneas`}</strong>
            </label>
            <div className={styles.fuelInputGroup}>
              <input
                id="rnc-fuel-lines"
                type="number"
                min="0"
                max="32"
                step="1"
                value={fuelLines ?? ''}
                disabled={disabled}
                placeholder="Número de líneas"
                className={styles.textInput}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!isNaN(val)) onChange('rnc_nivel_combustible_lineas', Math.max(0, val));
                }}
              />
              <div className={styles.fuelQuickBtns} role="group" aria-label="Nivel rápido de combustible">
                <button
                  type="button"
                  disabled={disabled}
                  className={fuelLines === 0 ? `${styles.fuelBtn} ${styles.fuelBtnActive}` : styles.fuelBtn}
                  onClick={() => onChange('rnc_nivel_combustible_lineas', 0)}
                >
                  Vacío (0)
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  className={fuelLines === 4 ? `${styles.fuelBtn} ${styles.fuelBtnActive}` : styles.fuelBtn}
                  onClick={() => onChange('rnc_nivel_combustible_lineas', 4)}
                >
                  1/4 (4)
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  className={fuelLines === 8 ? `${styles.fuelBtn} ${styles.fuelBtnActive}` : styles.fuelBtn}
                  onClick={() => onChange('rnc_nivel_combustible_lineas', 8)}
                >
                  1/2 (8)
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  className={fuelLines === 12 ? `${styles.fuelBtn} ${styles.fuelBtnActive}` : styles.fuelBtn}
                  onClick={() => onChange('rnc_nivel_combustible_lineas', 12)}
                >
                  3/4 (12)
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  className={fuelLines === 16 ? `${styles.fuelBtn} ${styles.fuelBtnActive}` : styles.fuelBtn}
                  onClick={() => onChange('rnc_nivel_combustible_lineas', 16)}
                >
                  Lleno (16)
                </button>
              </div>
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="rnc-odometer" className={styles.label}>
              Kilometraje actual (km)
            </label>
            <input
              id="rnc-odometer"
              type="number"
              min="0"
              value={odometer}
              disabled={disabled}
              placeholder="Ej. 45210"
              className={styles.textInput}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChange('odometerKm', val);
                onChange('rnc_kilometraje', val);
              }}
            />
          </div>

          <div className={styles.field} style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="rnc-sugerencia" className={styles.label}>
              Sugerencia / Observación de combustible (RNC)
            </label>
            <input
              id="rnc-sugerencia"
              type="text"
              value={typeof values['rnc_sugerencia'] === 'string' ? (values['rnc_sugerencia'] as string) : ''}
              disabled={disabled}
              placeholder="Ej. Tanque lleno confirmado en grifo autorizado"
              className={styles.textInput}
              onChange={(e) => onChange('rnc_sugerencia', e.target.value)}
            />
          </div>
        </div>
      </fieldset>

      {/* FCKE - Control de Kit de Emergencia (Formato 08 - BR-INS-005) */}
      <fieldset className={styles.section}>
        <legend className={styles.legend}>Control de Kit de Emergencia (FCKE - Formato 08: presencia, estado y vigencia)</legend>
        <p className={styles.hint}>
          Verifica la presencia, estado físico y fechas de vigencia (extintor y botiquín) de cada implemento.
        </p>
        <div className={styles.itemList}>
          {FCKE_ITEMS.map((item) => {
            const currentStatus = (values[item.key] as ChecklistItemStatus) || 'B';
            const obsKey = itemObservationKey(item.key);
            return (
              <Fragment key={item.key}>
              <div className={styles.itemRow}>
                <span className={styles.itemLabel}>{item.label}</span>
                <div className={styles.btnGroup} role="radiogroup" aria-label={item.label}>
                  <button
                    type="button"
                    disabled={disabled}
                    className={currentStatus === 'B' ? styles.btnBActive : styles.btn}
                    onClick={() => setStatus(item.key, 'B')}
                    title="Buen Estado"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    className={currentStatus === 'M' ? styles.btnMActive : styles.btn}
                    onClick={() => setStatus(item.key, 'M')}
                    title="Mal Estado"
                  >
                    M
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    className={currentStatus === 'NA' ? styles.btnNaActive : styles.btn}
                    onClick={() => setStatus(item.key, 'NA')}
                    title="No Aplica"
                  >
                    N/A
                  </button>
                </div>
              </div>
              {showObservations && (
                <>
                  <input
                    type="text"
                    aria-label={`Observación: ${item.label}`}
                    aria-required={currentStatus === 'M' || undefined}
                    placeholder={
                      currentStatus === 'M'
                        ? `Observación obligatoria (mínimo ${MIN_MAL_OBSERVATION_LENGTH} caracteres)`
                        : 'Observación (opcional)'
                    }
                    value={observationValue(obsKey)}
                    disabled={disabled}
                    className={styles.obsInput}
                    onChange={(e) => onChange(obsKey, e.target.value)}
                  />
                  {currentStatus === 'M' && (
                    <p className={styles.hint} data-testid={`mal-rio-warning-${item.key}`}>
                      {MAL_RIO_WARNING_TEXT}
                    </p>
                  )}
                </>
              )}
              </Fragment>
            );
          })}
        </div>
      </fieldset>

      {/* FIV - Formato de Inspección Vehicular (Formato 02) */}
      <fieldset className={styles.section}>
        <legend className={styles.legend}>Inspección Vehicular Completa (FIV - Formato 02)</legend>
        <p className={styles.hint}>
          Evalúa cada sistema del vehículo (B: Buen Estado, M: Mal Estado, N/A: No Aplica).
        </p>
        <div className={styles.itemList}>
          {FIV_ITEMS.map((item, index) => {
            const currentStatus = (values[item.key] as ChecklistItemStatus) || 'B';
            const isLastOfZone = FIV_ITEMS[index + 1]?.category !== item.category;
            const zone = isLastOfZone ? zoneForCategory(item.category) : undefined;
            return (
              <Fragment key={item.key}>
              <div className={styles.itemRow}>
                <div className={styles.itemMeta}>
                  <span className={styles.itemCategory}>{item.category}</span>
                  <span className={styles.itemLabel}>{item.label}</span>
                </div>
                <div className={styles.btnGroup} role="radiogroup" aria-label={item.label}>
                  <button
                    type="button"
                    disabled={disabled}
                    className={currentStatus === 'B' ? styles.btnBActive : styles.btn}
                    onClick={() => setStatus(item.key, 'B')}
                    title="Buen Estado"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    className={currentStatus === 'M' ? styles.btnMActive : styles.btn}
                    onClick={() => setStatus(item.key, 'M')}
                    title="Mal Estado"
                  >
                    M
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    className={currentStatus === 'NA' ? styles.btnNaActive : styles.btn}
                    onClick={() => setStatus(item.key, 'NA')}
                    title="No Aplica"
                  >
                    N/A
                  </button>
                </div>
              </div>
              {showObservations && zone && (() => {
                const zoneHasMal = FIV_ITEMS.some((i) => i.category === zone.category && values[i.key] === 'M');
                return (
                  <>
                    <input
                      type="text"
                      aria-label={`Observación de la zona ${zone.label}`}
                      aria-required={zoneHasMal || undefined}
                      placeholder={
                        zoneHasMal
                          ? `Observación obligatoria de ${zone.label} (mínimo ${MIN_MAL_OBSERVATION_LENGTH} caracteres)`
                          : `Observación de ${zone.label} (opcional)`
                      }
                      value={observationValue(zoneObservationKey(zone.code))}
                      disabled={disabled}
                      className={styles.obsInput}
                      onChange={(e) => onChange(zoneObservationKey(zone.code), e.target.value)}
                    />
                    {zoneHasMal && (
                      <p className={styles.hint} data-testid={`mal-rio-warning-${zone.code}`}>
                        {MAL_RIO_WARNING_TEXT}
                      </p>
                    )}
                  </>
                );
              })()}
              </Fragment>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
