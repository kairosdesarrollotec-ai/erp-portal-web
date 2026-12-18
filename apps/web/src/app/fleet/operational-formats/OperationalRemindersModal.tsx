import { useState, useEffect, useCallback, useRef } from 'react';
import { X, CheckCircle } from 'lucide-react';
import { getFirebaseAuth } from '../../providers/firebase';
import { listVehicleOperationalReminders } from '../fleet-client';
import {
  OPERATIONAL_FORMAT_LABELS,
  type OperationalReminderItem,
} from './operational-format-types';
import { VehicleOperationalModal } from './VehicleOperationalModal';
import { formatLimaDateTime } from '../../shared/lima-time';
import styles from './OperationalFormats.module.css';

interface OperationalRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  branchId: string;
  idToken?: string;
  canRegister: boolean;
}

export function OperationalRemindersModal({
  isOpen,
  onClose,
  companyId,
  branchId,
  idToken: initialIdToken,
  canRegister,
}: OperationalRemindersModalProps) {
  const [reminders, setReminders] = useState<OperationalReminderItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resolvedToken, setResolvedToken] = useState<string>(initialIdToken || '');

  // Modal para resolver el recordatorio
  const [selectedReminder, setSelectedReminder] = useState<OperationalReminderItem | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadReminders = useCallback(async () => {
    if (!isMountedRef.current) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      let token = initialIdToken || resolvedToken;
      if (!token) {
        const user = getFirebaseAuth().currentUser;
        if (user) {
          token = await user.getIdToken();
          if (!isMountedRef.current) return;
          setResolvedToken(token);
        }
      }
      const res = await listVehicleOperationalReminders(token, { companyId, branchId });
      if (!isMountedRef.current) return;
      const items = res.items as unknown as OperationalReminderItem[];
      // Filtramos solo los pendientes y vencidos
      const pendingAndOverdue = items.filter(
        (r: OperationalReminderItem) => r.status === 'PENDING' || r.status === 'OVERDUE',
      );
      setReminders(pendingAndOverdue);
      setIsLoading(false);
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      setIsLoading(false);
      setErrorMessage(err instanceof Error ? err.message : 'Error al cargar recordatorios operativos.');
    }
  }, [initialIdToken, resolvedToken, companyId, branchId]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    async function init() {
      if (!cancelled && isMountedRef.current) {
        await loadReminders();
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [isOpen, loadReminders]);

  if (!isOpen) return null;

  function handleOpenResolution(rem: OperationalReminderItem) {
    setSelectedReminder(rem);
  }

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="reminders-modal-title">
      <div className={styles.modalContent} style={{ maxWidth: '850px' }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="reminders-modal-title" className={styles.sectionTitle}>
              Recordatorios de Inspección Técnica (FIVI y FITVM)
            </h2>
            <p className={styles.sectionSubtitle}>
              Inspecciones interdiarias (FIVI) y mensuales (FITVM) pendientes o vencidas por unidad. El FIVI se hace
              lunes, miércoles y viernes y vale hasta las 16:00 (hora de Lima) del siguiente día de FIVI; si no se renueva, el
              vehículo no se podrá alquilar después de ese corte.
            </p>
          </div>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
            aria-label="Cerrar modal de recordatorios"
          >
            <X size={16} />
          </button>
        </div>

        <div className={styles.modalBody}>
          {errorMessage && (
            <div className={styles.errorBanner} role="alert">
              {errorMessage}
            </div>
          )}

          {isLoading ? (
            <div className={styles.emptyState}>Cargando recordatorios...</div>
          ) : reminders.length === 0 ? (
            <div className={styles.emptyState} data-testid="empty-reminders-state">
              <CheckCircle size={32} color="#10b981" style={{ marginBottom: '0.5rem' }} />
              <p>¡Excelente! No hay recordatorios de inspección pendientes ni vencidos en la flota.</p>
            </div>
          ) : (
            <div className={styles.tableWrapper}>
              <table className={styles.table} data-testid="reminders-table">
                <thead>
                  <tr>
                    <th>Estado</th>
                    <th>Formato Requerido</th>
                    <th>Vehículo ID</th>
                    <th>Fecha y hora límite</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {reminders.map((rem) => (
                    <tr key={rem.id} data-testid={`reminder-row-${rem.id}`}>
                      <td>
                        <span
                          className={`${styles.badge} ${
                            rem.status === 'OVERDUE' ? styles.badgeOverdue : styles.badgePending
                          }`}
                        >
                          {rem.status === 'OVERDUE' ? 'VENCIDO' : 'PENDIENTE'}
                        </span>
                      </td>
                      <td>
                        <strong>{OPERATIONAL_FORMAT_LABELS[rem.formatType] ?? rem.formatType}</strong>
                      </td>
                      <td>{rem.plate || rem.vehicleId}</td>
                      <td>{rem.dueDate ? formatLimaDateTime(rem.dueDate) : '-'}</td>
                      <td>
                        {canRegister && (
                          <button
                            type="button"
                            className={styles.primaryButton}
                            style={{ padding: '0.35rem 0.75rem', fontSize: '12px' }}
                            onClick={() => handleOpenResolution(rem)}
                            data-testid={`btn-resolve-reminder-${rem.id}`}
                          >
                            Registrar Formato
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>

      {/* Modal para registrar el formato del recordatorio seleccionado */}
      {selectedReminder && (
        <VehicleOperationalModal
          isOpen={Boolean(selectedReminder)}
          onClose={() => setSelectedReminder(null)}
          onSuccess={async () => {
            await loadReminders();
            setSelectedReminder(null);
          }}
          vehicleId={selectedReminder.vehicleId}
          vehiclePlate={selectedReminder.plate || selectedReminder.vehicleId}
          companyId={companyId}
          branchId={branchId}
          idToken={initialIdToken || resolvedToken}
          defaultFormat={selectedReminder.formatType}
        />
      )}
    </div>
  );
}
