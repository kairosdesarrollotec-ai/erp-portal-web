import type { ReactNode } from 'react';
import { AppHeader } from '../shared/AppHeader';
import { Button } from '../../design-system';
import styles from './RentalWizardShell.module.css';

export interface RentalWizardShellProps {
  stage: 1 | 2 | 3 | 4 | 5;
  title: string;
  children: ReactNode;
  /** Texto del boton fijo de avance. Por defecto "Continuar". */
  continueLabel?: string;
  onContinue?: () => void;
  continueDisabled?: boolean;
  continueBusy?: boolean;
  /** Explicación de los requisitos faltantes cuando el botón de continuar está deshabilitado. */
  continueHint?: string | null;
  errorMessage?: string | null;
  /** Callback para reintentar la acción que falló al guardar. Si no se pasa, usa onContinue. */
  onRetry?: () => void;
  /** Accion secundaria (p. ej. cancelar alquiler, DEC-ALQ-CANCEL-001) junto al boton de avance. */
  cancelControl?: ReactNode;
}

const STAGE_LABELS = ['Cliente y documentos', 'Validaciones', 'Garantía y contrato', 'Checklist', 'Confirmación'];

/**
 * Cascaron comun de las 5 etapas del asistente de Entrega
 * (PANTALLAS-V3-B-ALQUILER.md ENTREGA-01..05): indicador de avance fijo
 * de 5 pasos + boton "Continuar" fijo (desktop: abajo a la derecha;
 * movil: abajo, ancho completo).
 */
export function RentalWizardShell({
  stage,
  title,
  children,
  continueLabel = 'Continuar',
  onContinue,
  continueDisabled,
  continueBusy,
  continueHint,
  errorMessage,
  onRetry,
  cancelControl,
}: RentalWizardShellProps) {
  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle={`Alquiler · ${title}`} />

      <ol className={styles.progress} aria-label="Avance del asistente de entrega">
        {STAGE_LABELS.map((label, index) => {
          const stepNumber = (index + 1) as 1 | 2 | 3 | 4 | 5;
          const status = stepNumber < stage ? 'done' : stepNumber === stage ? 'active' : 'pending';
          return (
            <li key={label} className={`${styles.step} ${styles[`step_${status}`]}`}>
              <span className={styles.stepNumber}>{stepNumber}</span>
              <span className={styles.stepLabel}>{label}</span>
            </li>
          );
        })}
      </ol>

      <div className={styles.content}>{children}</div>

      {errorMessage && (
        <div className={styles.errorBar} role="alert" data-testid="error-alert">
          <span>{errorMessage}</span>
          {(onRetry || onContinue) && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry ?? onContinue}
              disabled={continueBusy}
              data-testid="retry-btn"
            >
              Reintentar
            </Button>
          )}
        </div>
      )}

      {cancelControl && <div className={styles.cancelBar}>{cancelControl}</div>}

      {onContinue && (
        <div className={styles.continueBar}>
          {continueDisabled && continueHint && (
            <p className={styles.continueHint} data-testid="continue-hint">
              {continueHint}
            </p>
          )}
          <Button
            type="button"
            variant="accent"
            size="md"
            className={styles.continueButton}
            onClick={onContinue}
            disabled={continueDisabled || continueBusy}
            loading={continueBusy}
          >
            {continueLabel}
          </Button>
        </div>
      )}
    </main>
  );
}
