import { X } from 'lucide-react';
import { OPERATIONAL_FORMAT_LABELS, type OperationalRecordItem } from './operational-format-types';
import { formatLimaDateTime } from '../../shared/lima-time';
import { ActorLabel } from '../../shared/actors/ActorLabel';
import styles from './OperationalFormats.module.css';

interface OperationalRecordDetailModalProps {
  record: OperationalRecordItem | null;
  vehiclePlate: string;
  /** Máximo de líneas del medidor según la ficha del vehículo en Flota (para mostrar «x / máx»). */
  fuelMaxLines?: number | null;
  onClose: () => void;
}

/** «tipoLimpieza» / «tipo_limpieza» → «Tipo limpieza». */
export function humanizeKey(key: string): string {
  const spaced = key
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const STATE_LABELS: Record<string, string> = { B: 'Buen estado', M: 'Mal estado', NA: 'No aplica', 'N/A': 'No aplica' };

/** Texto legible de un valor del registro; null cuando no hay nada que mostrar. */
export function formatDetailValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (text.length === 0) return null;
    return STATE_LABELS[text] ?? text;
  }
  if (Array.isArray(value)) {
    const parts = value.map((item) => formatDetailValue(item)).filter((p): p is string => p !== null);
    return parts.length > 0 ? parts.join(', ') : null;
  }
  if (typeof value === 'object') {
    const parts = Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => {
        const text = formatDetailValue(v);
        return text === null ? null : `${humanizeKey(k)}: ${text}`;
      })
      .filter((p): p is string => p !== null);
    return parts.length > 0 ? parts.join(' · ') : null;
  }
  return String(value);
}

/**
 * Detalle de solo lectura de un registro de la ficha digital del vehículo (RIO, FIV, FIVI…).
 * Bug 2.25 (27-nov): el historial listaba los formatos pero no había forma de abrirlos.
 * Usa lo que ya devuelve el listado (`data`), sin endpoint nuevo.
 */
export function OperationalRecordDetailModal({ record, vehiclePlate, fuelMaxLines = null, onClose }: OperationalRecordDetailModalProps) {
  if (!record) return null;

  const entries = Object.entries(record.data ?? {})
    .map(([key, value]) => ({ key, text: formatDetailValue(value) }))
    .filter((entry): entry is { key: string; text: string } => entry.text !== null);

  return (
    <div className={styles.modalOverlay} role="dialog" aria-modal="true" aria-labelledby="record-detail-title">
      <div className={styles.modalContainer} style={{ maxWidth: '640px' }}>
        <div className={styles.modalHeader}>
          <h2 id="record-detail-title" className={styles.modalTitle} style={{ fontSize: '16px' }}>
            {OPERATIONAL_FORMAT_LABELS[record.formatType] ?? record.formatType} — {vehiclePlate}
          </h2>
          <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Cerrar detalle">
            <X size={18} />
          </button>
        </div>

        <div className={styles.modalBody} data-testid="operational-record-detail">
          <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px', fontSize: '13px', margin: 0 }}>
            <dt style={{ fontWeight: 600 }}>Fecha</dt>
            <dd style={{ margin: 0 }}>{record.performedAt ? formatLimaDateTime(record.performedAt) : '-'}</dd>
            <dt style={{ fontWeight: 600 }}>Responsable</dt>
            <dd style={{ margin: 0 }}>
              <ActorLabel
                email={record.performedByEmail}
                name={record.performedByName}
                fallback={record.performedBy}
                emptyLabel="-"
              />
            </dd>
            <dt style={{ fontWeight: 600 }}>Proceso</dt>
            <dd style={{ margin: 0 }}>{record.processType ?? 'RUTINA'}</dd>
            <dt style={{ fontWeight: 600 }}>Odómetro</dt>
            <dd style={{ margin: 0 }}>{record.odometerKm != null ? `${record.odometerKm} km` : '-'}</dd>
            <dt style={{ fontWeight: 600 }}>Combustible</dt>
            <dd style={{ margin: 0 }}>{record.fuelLevelLines != null ? `${record.fuelLevelLines}${fuelMaxLines != null ? `/${fuelMaxLines}` : ''} líneas` : '-'}</dd>
            <dt style={{ fontWeight: 600 }}>Observaciones</dt>
            <dd style={{ margin: 0 }}>{record.observations || '-'}</dd>
            {record.formatType === 'FORMATO_05_RIO' && (
              <>
                <dt style={{ fontWeight: 600 }}>Estado</dt>
                <dd style={{ margin: 0 }}>
                  {record.observationStatus === 'SUBSANADA'
                    ? `Subsanada${record.subsanacionAction ? `: ${record.subsanacionAction}` : ''}`
                    : record.observationStatus === 'PENDIENTE'
                      ? 'Pendiente'
                      : '-'}
                </dd>
              </>
            )}
          </dl>

          <h3 style={{ fontSize: '13px', fontWeight: 700, margin: '16px 0 8px' }}>Datos del formato</h3>
          {entries.length === 0 ? (
            <p style={{ fontSize: '13px', color: '#6b7280', margin: 0 }} data-testid="operational-record-detail-empty">
              Este registro no tiene más datos.
            </p>
          ) : (
            <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 16px', fontSize: '13px', margin: 0 }}>
              {entries.map((entry) => (
                <div key={entry.key} style={{ display: 'contents' }}>
                  <dt style={{ fontWeight: 600 }}>{humanizeKey(entry.key)}</dt>
                  <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{entry.text}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className={styles.modalFooter}>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
