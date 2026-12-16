import { humanizeChecklistCodes } from '../../shared/vehicle-checklist-items';
import { useState, useEffect, useCallback, useRef } from 'react';
import { PlusCircle, AlertTriangle } from 'lucide-react';
import { getFirebaseAuth } from '../../providers/firebase';
import { listVehicleOperationalRecords, listVehicleOperationalReminders } from '../fleet-client';
import {
  OPERATIONAL_FORMAT_LABELS,
  type OperationalRecordItem,
  type OperationalReminderItem,
} from './operational-format-types';
import { VehicleOperationalModal } from './VehicleOperationalModal';
import { SubsanateObservationModal } from './SubsanateObservationModal';
import { OperationalRecordDetailModal } from './OperationalRecordDetailModal';
import { formatLimaDate, formatLimaDateTime } from '../../shared/lima-time';
import { ActorLabel } from '../../shared/actors/ActorLabel';
import { formatActorInline } from '../../shared/actors/actor-display';
import styles from './OperationalFormats.module.css';

interface VehicleDigitalFileSectionProps {
  vehicleId: string;
  vehiclePlate: string;
  companyId: string;
  branchId: string;
  idToken?: string;
  canRegister: boolean;
  canSubsanate?: boolean;
  /** Máximo de líneas del medidor de combustible del vehículo (Flota); el historial lo muestra como «x/máx». */
  fuelMaxLines?: number | null;
  /** Se invoca tras registrar o subsanar un formato (p. ej. para refrescar el motivo de bloqueo del vehiculo). */
  onRecordsChanged?: () => void | Promise<void>;
}

function dataText(data: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = data?.[key];
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  return null;
}

function dataMoney(data: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = data?.[key];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? `S/ ${value.toFixed(2)}` : null;
}

/** Detalle visible del registro: usa `data` del API para RLV y Mantenimiento en lugar de mostrar '-'. */
function recordDetail(r: OperationalRecordItem): string {
  const base = humanizeChecklistCodes(r.observations) || dataText(r.data, 'descripcion') || dataText(r.data, 'motivoIngreso');
  if (base) return base;
  if (r.formatType === 'FORMATO_07_RLV') {
    const parts = [dataText(r.data, 'tipoLimpieza'), dataText(r.data, 'observaciones'), dataMoney(r.data, 'costo')];
    const text = parts.filter(Boolean).join(' · ');
    return text || '-';
  }
  if (r.formatType === 'FORMATO_09_MANTENIMIENTO') {
    const parts = [
      dataText(r.data, 'tipoMantenimiento'),
      dataText(r.data, 'nombreTaller'),
      dataMoney(r.data, 'costoTotal'),
    ];
    const text = parts.filter(Boolean).join(' · ');
    return text || '-';
  }
  return '-';
}

export function VehicleDigitalFileSection({
  vehicleId,
  vehiclePlate,
  companyId,
  branchId,
  idToken: initialIdToken,
  canRegister,
  canSubsanate = false,
  fuelMaxLines = null,
  onRecordsChanged,
}: VehicleDigitalFileSectionProps) {
  const [records, setRecords] = useState<OperationalRecordItem[]>([]);
  const [reminders, setReminders] = useState<OperationalReminderItem[]>([]);
  const [formatFilter, setFormatFilter] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resolvedToken, setResolvedToken] = useState<string>(initialIdToken || '');

  const [modalOpen, setModalOpen] = useState(false);
  const [targetFormat, setTargetFormat] = useState<string>('FORMATO_05_RIO');
  const [selectedRecordForSubsanacion, setSelectedRecordForSubsanacion] = useState<OperationalRecordItem | null>(null);
  const [selectedRecordForDetail, setSelectedRecordForDetail] = useState<OperationalRecordItem | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadData = useCallback(async () => {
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

      const [recsRes, remsRes] = await Promise.all([
        listVehicleOperationalRecords(token, vehicleId, { companyId, branchId }),
        listVehicleOperationalReminders(token, { companyId, branchId }),
      ]);

      if (!isMountedRef.current) return;
      setRecords(recsRes.items as unknown as OperationalRecordItem[]);
      setReminders((remsRes.items as unknown as OperationalReminderItem[]).filter((reminder) => reminder.vehicleId === vehicleId));
      setIsLoading(false);
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      setIsLoading(false);
      setErrorMessage(err instanceof Error ? err.message : 'Error al cargar la ficha digital operativa.');
    }
  }, [initialIdToken, resolvedToken, vehicleId, companyId, branchId]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!cancelled && isMountedRef.current) {
        await loadData();
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const activeReminders = reminders.filter(
    (r) => r.status === 'PENDING' || r.status === 'OVERDUE',
  );

  const filteredRecords = formatFilter === 'ALL'
    ? records
    : records.filter((r) => r.formatType === formatFilter);

  function handleOpenModalFor(formatType: string) {
    setTargetFormat(formatType);
    setModalOpen(true);
  }

  return (
    <section className={styles.sectionCard} aria-label="Ficha Digital Operativa del Vehículo">
      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.sectionTitle}>
            Ficha Digital y Formatos Operativos — {vehiclePlate}
          </h2>
          <p className={styles.sectionSubtitle}>
            Historial de inspecciones, mantenimiento, incidencias (RIO), limpieza (RLV) y kits
          </p>
        </div>
        {canRegister && (
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => handleOpenModalFor('FORMATO_05_RIO')}
            data-testid="btn-register-operational-format"
          >
            <PlusCircle size={15} />
            Registrar Formato
          </button>
        )}
      </div>

      {/* Recordatorios Activos / Vencidos in-app para esta unidad */}
      {activeReminders.length > 0 && (
        <div className={styles.reminderAlertBox} role="alert" data-testid="vehicle-active-reminders">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={18} color="#b45309" />
            <div>
              <p className={styles.reminderAlertText}>
                <strong>Recordatorios de Inspección Pendientes:</strong> Esta unidad tiene {activeReminders.length} inspección(es) pendiente(s) o vencida(s).
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                {activeReminders.map((rem) => (
                  <span key={rem.id} style={{ fontSize: '12px', color: '#92400e' }}>
                    • {OPERATIONAL_FORMAT_LABELS[rem.formatType] ?? rem.formatType} (Vence: {formatLimaDate(rem.dueDate)})
                    {' '}
                    <span className={`${styles.badge} ${rem.status === 'OVERDUE' ? styles.badgeOverdue : styles.badgePending}`}>
                      {rem.status === 'OVERDUE' ? 'VENCIDO' : 'PENDIENTE'}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
          {canRegister && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => handleOpenModalFor(activeReminders[0].formatType)}
              data-testid="btn-resolve-reminder"
            >
              Completar Inspección
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <div className={styles.errorBanner} role="alert">
          {errorMessage}
        </div>
      )}

      {/* Filtros de la lista */}
      <div className={styles.filterRow}>
        <label htmlFor="filter-format-select" style={{ fontSize: '13px', fontWeight: 600, color: '#4b5563' }}>
          Filtrar por Formato:
        </label>
        <select
          id="filter-format-select"
          className={styles.filterSelect}
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value)}
          data-testid="filter-format-select"
        >
          <option value="ALL">Todos los formatos</option>
          <option value="FORMATO_01_FIVI">Formato 01: FIVI (Interdiaria)</option>
          <option value="FORMATO_02_FIV">Formato 02: FIV (Inspección Vehicular)</option>
          <option value="FORMATO_03_FITVM">Formato 03: FITVM (Mensual)</option>
          <option value="FORMATO_04_FIVUN">Formato 04: FIVUN (Unidad Nueva)</option>
          <option value="FORMATO_05_RIO">Formato 05: RIO (Incidencias)</option>
          <option value="FORMATO_06_RNC">Formato 06: RNC (Combustible)</option>
          <option value="FORMATO_07_RLV">Formato 07: RLV (Limpieza)</option>
          <option value="FORMATO_08_FCKE">Formato 08: FCKE (Kit Emergencia)</option>
          <option value="FORMATO_09_MANTENIMIENTO">Formato 09: Mantenimiento</option>
        </select>
        <span style={{ fontSize: '12px', color: '#6b7280', marginLeft: 'auto' }}>
          Total registros: {filteredRecords.length}
        </span>
      </div>

      {/* Tabla de registros */}
      {isLoading ? (
        <div className={styles.emptyState}>Cargando registros operativos...</div>
      ) : filteredRecords.length === 0 ? (
        <div className={styles.emptyState} data-testid="empty-operational-records">
          No hay registros operativos cargados para este vehículo.
        </div>
      ) : (
        <div className={styles.tableWrapper}>
          <table className={styles.table} data-testid="operational-records-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Formato</th>
                <th>Responsable</th>
                <th>Odómetro</th>
                <th>Combustible</th>
                <th>Proceso</th>
                <th>Observaciones / Detalle</th>
                <th>Subsanación</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.map((r) => (
                <tr key={r.id} data-testid={`operational-record-row-${r.id}`}>
                  <td>{r.performedAt ? formatLimaDate(r.performedAt) : '-'}</td>
                  <td>
                    <span className={styles.badgeFormat}>
                      {OPERATIONAL_FORMAT_LABELS[r.formatType] ?? r.formatType}
                    </span>
                  </td>
                  <td>
                    <ActorLabel
                      email={r.performedByEmail}
                      name={r.performedByName}
                      fallback={r.performedBy}
                      emptyLabel="-"
                    />
                  </td>
                  <td>{r.odometerKm != null ? `${r.odometerKm} km` : '-'}</td>
                  <td>{r.fuelLevelLines != null ? `${r.fuelLevelLines}${fuelMaxLines != null ? `/${fuelMaxLines}` : ''} líneas` : '-'}</td>
                  <td>
                    {r.processType ? (
                      <span className={styles.badge} style={{ background: '#f3f4f6', color: '#374151' }}>
                        {r.processType}
                      </span>
                    ) : (
                      'RUTINA'
                    )}
                  </td>
                  <td>{recordDetail(r)}</td>
                  <td>
                    {r.formatType === 'FORMATO_05_RIO' ? (
                      r.observationStatus === 'PENDIENTE' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span
                            className={styles.badge}
                            style={{ background: '#fef2f2', color: '#991b1b', fontWeight: 600 }}
                            data-testid={`observation-status-badge-${r.id}`}
                          >
                            PENDIENTE
                          </span>
                          {canSubsanate && (
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              style={{ padding: '2px 8px', fontSize: '12px' }}
                              onClick={() => setSelectedRecordForSubsanacion(r)}
                              data-testid={`subsanate-btn-${r.id}`}
                            >
                              Subsanar
                            </button>
                          )}
                        </div>
                      ) : r.observationStatus === 'SUBSANADA' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span
                            className={styles.badge}
                            style={{ background: '#f0fdf4', color: '#166534', fontWeight: 600 }}
                            data-testid={`observation-status-badge-${r.id}`}
                          >
                            SUBSANADA
                          </span>
                          {r.subsanacionAction && (
                            <span
                              style={{ fontSize: '11px', color: '#4b5563' }}
                              title={`Acción: ${r.subsanacionAction}${
                                r.subsanatedByEmail || r.subsanatedByName || r.subsanatedBy
                                  ? ` | Subsanado por: ${formatActorInline(
                                      { email: r.subsanatedByEmail, name: r.subsanatedByName },
                                      'Usuario no identificado',
                                    )}`
                                  : ''
                              }`}
                            >
                              {r.subsanacionAction.length > 25 ? `${r.subsanacionAction.slice(0, 25)}…` : r.subsanacionAction}
                            </span>
                          )}
                          {(r.subsanatedByEmail || r.subsanatedByName || r.subsanatedBy) && (
                            <span style={{ fontSize: '10px', color: '#6b7280' }} data-testid={`subsanated-by-${r.id}`}>
                              Por:{' '}
                              <ActorLabel
                                email={r.subsanatedByEmail}
                                name={r.subsanatedByName}
                                emptyLabel="Usuario no identificado"
                              />
                              {r.subsanatedAt ? ` · ${formatLimaDateTime(r.subsanatedAt)}` : ''}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: '#9ca3af' }}>-</span>
                      )
                    ) : (
                      <span style={{ color: '#9ca3af' }}>-</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      style={{ padding: '2px 8px', fontSize: '12px' }}
                      onClick={() => setSelectedRecordForDetail(r)}
                      data-testid={`view-detail-btn-${r.id}`}
                    >
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal para registrar nuevo formato */}
      <VehicleOperationalModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={async () => {
          await loadData();
          await onRecordsChanged?.();
        }}
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken={initialIdToken || resolvedToken}
        defaultFormat={targetFormat}
      />

      {/* Detalle de solo lectura de cualquier formato (bug 2.25) */}
      <OperationalRecordDetailModal
        record={selectedRecordForDetail}
        vehiclePlate={vehiclePlate}
        fuelMaxLines={fuelMaxLines}
        onClose={() => setSelectedRecordForDetail(null)}
      />

      {/* Modal para subsanar observación Formato 05 RIO */}
      <SubsanateObservationModal
        isOpen={Boolean(selectedRecordForSubsanacion)}
        onClose={() => setSelectedRecordForSubsanacion(null)}
        onSuccess={() => {
          void loadData();
          onRecordsChanged?.();
        }}
        record={selectedRecordForSubsanacion}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken={initialIdToken || resolvedToken}
      />
    </section>
  );
}
