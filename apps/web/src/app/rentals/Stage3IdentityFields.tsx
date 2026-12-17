import {
  IDENTITY_MODE_LABELS,
  RENIEC_EXCEPTION_MIN_REASON,
  RENIEC_RESULT_LABELS,
  RENIEC_VERIFIER_NAME_MAX,
  isReniecOk,
  type IdentityDraft,
  type IdentityMode,
  type ReniecResult,
} from './stage3-reniec';
import styles from './RentalStageForms.module.css';

interface Props {
  identity: IdentityDraft;
  onChange: (next: IdentityDraft) => void;
  disabled: boolean;
  /** Hilux, Colorado, Verna o Yaris: la modalidad sin notaría no está disponible. */
  reniecBlocked: boolean;
  canApproveNotaryException: boolean;
  /** La constancia RENIEC ya está adjunta: el aviso rojo de adjuntarla deja de mostrarse. */
  reniecRecordAttached?: boolean;
}

/** Modalidad de identidad del paso 3 (con notaría / sin notaría con RENIEC) y sus datos. */
export function Stage3IdentityFields({ identity, onChange, disabled, reniecBlocked, canApproveNotaryException, reniecRecordAttached = false }: Props) {
  const { reniec, extras } = identity;
  const mode: IdentityMode = reniecBlocked ? 'NOTARY' : identity.mode;
  const setMode = (next: IdentityMode) => onChange({ ...identity, mode: next });

  return (
    <fieldset className={styles.fieldset} data-testid="identity-mode-fieldset">
      <legend>Modalidad de verificación de identidad</legend>
      <div className={styles.radioRow} role="radiogroup" aria-label="Modalidad de verificación de identidad">
        {(['NOTARY', 'RENIEC'] as const).map((value) => (
          <label key={value} className={styles.radioOption}>
            <input
              type="radio"
              name="identity-mode"
              value={value}
              checked={mode === value}
              disabled={disabled || (value === 'RENIEC' && reniecBlocked)}
              onChange={() => setMode(value)}
            />
            {IDENTITY_MODE_LABELS[value]}
          </label>
        ))}
      </div>
      {reniecBlocked && (
        <p className={styles.fieldHint} data-testid="reniec-mode-unavailable">
          Con este vehículo (Hilux, Colorado, Verna o Yaris) la verificación sin notaría no está disponible: la notaría es obligatoria.
        </p>
      )}

      {mode === 'NOTARY' && (
        <>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={identity.biometricVerified}
              disabled={disabled}
              onChange={(e) => onChange({ ...identity, biometricVerified: e.target.checked })}
            />{' '}
            <span className={styles.keyText}>Verificación biométrica favorable</span>
          </label>
          <span className={`${styles.fieldHint} ${styles.keyText}`} data-testid="notary-biometric-warning">
            Marca solo si verificaste la biometría del cliente; queda registrada con tu usuario. Debes marcar la biometría y adjuntar la hoja del biométrico antes de evaluar.
          </span>
        </>
      )}

      {mode === 'RENIEC' && (
        <>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={reniec.confirmed}
              disabled={disabled}
              onChange={(e) => onChange({ ...identity, reniec: { ...reniec, confirmed: e.target.checked } })}
            />{' '}
            <span className={styles.keyText}>Consulta aplicación RENIEC verificada (datos del DNI)</span>
          </label>
          {canApproveNotaryException && !reniec.confirmed && (
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={reniec.exception}
                disabled={disabled}
                onChange={(e) => onChange({ ...identity, reniec: { ...reniec, exception: e.target.checked } })}
              />{' '}
              Excepción de Gerencia (solo RENIEC)
            </label>
          )}
          {canApproveNotaryException && !reniec.confirmed && reniec.exception && (
            <label className={styles.fieldLabel}>
              Motivo de la excepción (mín. {RENIEC_EXCEPTION_MIN_REASON} caracteres)
              <input
                className={styles.input}
                value={reniec.reason}
                onChange={(e) => onChange({ ...identity, reniec: { ...reniec, reason: e.target.value } })}
              />
            </label>
          )}
          <label className={styles.fieldLabel}>
            Nombre de quien verificó en RENIEC (opcional)
            <input
              className={styles.input}
              value={extras.verifierName}
              maxLength={RENIEC_VERIFIER_NAME_MAX}
              disabled={disabled}
              onChange={(e) => onChange({ ...identity, extras: { ...extras, verifierName: e.target.value } })}
            />
          </label>
          <label className={styles.fieldLabel}>
            Resultado de la verificación (opcional)
            <select
              className={styles.input}
              value={extras.result}
              disabled={disabled}
              onChange={(e) => onChange({ ...identity, extras: { ...extras, result: e.target.value as ReniecResult | '' } })}
            >
              <option value="">Sin indicar</option>
              {(Object.keys(RENIEC_RESULT_LABELS) as ReniecResult[]).map((value) => (
                <option key={value} value={value}>
                  {RENIEC_RESULT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.checkboxRow}>
            <input
              type="checkbox"
              checked={extras.backgroundCheckReviewed}
              disabled={disabled}
              onChange={(e) => onChange({ ...identity, extras: { ...extras, backgroundCheckReviewed: e.target.checked } })}
            />{' '}
            Se revisaron los antecedentes del cliente (opcional)
          </label>
          {!(isReniecOk(reniec, canApproveNotaryException) && reniecRecordAttached) && (
            <span className={styles.alertRed} role="alert" data-testid="reniec-record-warning">
              {isReniecOk(reniec, canApproveNotaryException)
                ? 'Adjunta la constancia RENIEC (captura de la app): es obligatoria también con excepción de Gerencia.'
                : 'Confirma RENIEC (o la excepción de Gerencia) y adjunta la constancia RENIEC antes de evaluar.'}
            </span>
          )}
        </>
      )}
    </fieldset>
  );
}
