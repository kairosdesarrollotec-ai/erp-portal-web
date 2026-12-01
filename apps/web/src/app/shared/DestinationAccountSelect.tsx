import type { CompanyBankAccount } from '../rentals/rentals-client';
import styles from './PaymentProofForm.module.css';

export interface DestinationAccountSelectProps {
  /** Texto de la etiqueta (p. ej. «Cuenta destino de la garantía»); distingue los dos cobros del paso 3. */
  label: string;
  accounts: CompanyBankAccount[];
  loading?: boolean;
  /** La lista de cuentas no se pudo cargar (distinto de «la empresa no tiene cuentas»). */
  loadFailed?: boolean;
  value: string;
  onChange: (accountId: string) => void;
  error?: string;
  disabled?: boolean;
}

/** Selector de la cuenta bancaria de la empresa a la que entra el pago (obligatoria con transferencia o depósito). */
export function DestinationAccountSelect({
  label,
  accounts,
  loading = false,
  loadFailed = false,
  value,
  onChange,
  error,
  disabled = false,
}: DestinationAccountSelectProps) {
  return (
    <label className={styles.label}>
      {label}
      <select
        className={styles.select}
        value={value}
        disabled={disabled || loading}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
      >
        <option value="">{loading ? 'Cargando cuentas…' : 'Selecciona una cuenta'}</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.bankName} · {a.accountNumber}
          </option>
        ))}
      </select>
      {!loading && loadFailed && (
        <span className={styles.error}>No pudimos cargar las cuentas bancarias. Recarga la página.</span>
      )}
      {!loading && !loadFailed && accounts.length === 0 && (
        <span className={styles.hint}>La empresa no tiene cuentas bancarias activas. Pide a Administración que las registre.</span>
      )}
      {error && <span className={styles.error}>{error}</span>}
    </label>
  );
}
