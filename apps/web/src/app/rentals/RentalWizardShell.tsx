import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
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
  /** «Volver» al paso anterior sin perder lo cargado (T9). Solo en pasos que el API deja re-guardar. */
  onBack?: () => void;
  /** Abre un paso ya completado desde el indicador de avance. Si falta, el indicador no es navegable. */
  onStepSelect?: (step: 1 | 2 | 3 | 4 | 5) => void;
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
  onBack,
  onStepSelect,
}: RentalWizardShellProps) {
  const location = useLocation();
  const redirectNotice = (location.state as { stageRedirectNotice?: string } | null)?.stageRedirectNotice ?? null;

  return (
    <main className={styles.wrapper}>
      <AppHeader pageTitle={`Alquiler · ${title}`} />

      {redirectNotice && (
        <div className={styles.errorBar} role="status" data-testid="stage-redirect-notice">
          <span>{redirectNotice}</span>
        </div>
      )}

      <ol className={styles.progress} aria-label="Avance del asistente de entrega">
        {STAGE_LABELS.map((label, index) => {
          const stepNumber = (index + 1) as 1 | 2 | 3 | 4 | 5;
          const status = stepNumber < stage ? 'done' : stepNumber === stage ? 'active' : 'pending';
          return (
            <li key={label} className={`${styles.step} ${styles[`step_${status}`]}`}>
              {status === 'done' && onStepSelect ? (
                <button
                  type="button"
                  className={styles.stepButton}
                  onClick={() => onStepSelect(stepNumber)}
                  aria-label={`Volver al paso ${stepNumber}: ${label}`}
                  data-testid={`step-link-${stepNumber}`}
                >
                  <span className={styles.stepNumber}>{stepNumber}</span>
                  <span className={styles.stepLabel}>{label}</span>
                </button>
              ) : (
                <>
                  <span className={styles.stepNumber}>{stepNumber}</span>
                  <span className={styles.stepLabel}>{label}</span>
                </>
              )}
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

      {(onContinue || onBack) && (
        <div className={styles.continueBar}>
          {onBack && (
            <Button type="button" variant="secondary" size="md" className={styles.backButton} onClick={onBack} disabled={continueBusy} data-testid="back-btn">
              Volver
            </Button>
          )}
          {continueDisabled && continueHint && (
            <p className={styles.continueHint} data-testid="continue-hint">
              {continueHint}
            </p>
          )}
          {onContinue && (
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
          )}
        </div>
      )}
    </main>
  );
}
