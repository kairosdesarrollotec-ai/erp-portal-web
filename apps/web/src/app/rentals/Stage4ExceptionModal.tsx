import { Button } from "../../design-system";
import styles from "./RentalStageForms.module.css";

interface Stage4ExceptionModalProps {
  open: boolean;
  exceptionReason: string;
  onReasonChange: (reason: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export function Stage4ExceptionModal({
  open,
  exceptionReason,
  onReasonChange,
  onClose,
  onConfirm,
}: Stage4ExceptionModalProps) {
  if (!open) return null;

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true">
      <div className={styles.modalCard}>
        <p className={styles.modalTitle}>Tiempo por debajo del mínimo</p>
        <p className={styles.summaryLine}>
          Indica el motivo por el que la inspección tomó menos del tiempo mínimo requerido.
        </p>
        <textarea
          className={styles.textarea}
          rows={3}
          value={exceptionReason}
          onChange={(e) => onReasonChange(e.target.value)}
        />
        <div className={styles.modalActions}>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={!exceptionReason.trim()}
            onClick={onConfirm}
          >
            Continuar con excepción
          </Button>
        </div>
      </div>
    </div>
  );
}
