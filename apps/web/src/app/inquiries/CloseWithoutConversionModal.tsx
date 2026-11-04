import { useEffect, useRef, type KeyboardEvent } from 'react';
import { Button } from '../../design-system';
import styles from './InquiryDetailScreen.module.css';

interface CloseWithoutConversionModalProps {
  reason: string;
  onReasonChange: (value: string) => void;
  saving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Modal "Cerrar sin conversión" (PROTO-CON-04-MODAL-CERRAR-SIN-CONVERSION):
 * foco inicial en el motivo, Esc cierra, Tab queda atrapado dentro del modal y
 * "Confirmar cierre" (#C22B2B) sigue deshabilitado hasta escribir el motivo.
 */
export function CloseWithoutConversionModal({
  reason,
  onReasonChange,
  saving,
  onCancel,
  onConfirm,
}: CloseWithoutConversionModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    reasonRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, [href]');
    if (!focusables || focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <div className={styles.modalOverlay}>
      <div
        ref={dialogRef}
        className={styles.modalCard}
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-inquiry-title"
        onKeyDown={onKeyDown}
      >
        <div className={styles.modalHeader}>
          <h2 id="close-inquiry-title" className={styles.modalTitle}>
            ¿Por qué cierras esta consulta sin conversión?
          </h2>
          <button type="button" className={styles.modalClose} aria-label="Cerrar ventana" onClick={onCancel}>
            ×
          </button>
        </div>
        <p className={styles.fieldHint}>
          Registra el motivo del cierre sin concretar alquiler ni reserva para fines de reporte y trazabilidad interna.
        </p>
        <label htmlFor="close-inquiry-reason" className={styles.fieldLabel}>
          Motivo de cierre
        </label>
        <textarea
          id="close-inquiry-reason"
          ref={reasonRef}
          className={styles.closeReason}
          placeholder="Motivo del cierre (obligatorio)"
          aria-describedby="close-inquiry-reason-hint"
          required
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
        />
        <p id="close-inquiry-reason-hint" className={styles.fieldHint}>
          Campo obligatorio para auditoría interna
        </p>
        <div className={styles.closeActions}>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="destructive"
            className={styles.dangerButton}
            disabled={saving || reason.trim().length === 0}
            loading={saving}
            onClick={onConfirm}
          >
            Confirmar cierre
          </Button>
        </div>
      </div>
    </div>
  );
}
