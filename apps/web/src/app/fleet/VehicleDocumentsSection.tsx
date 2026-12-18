import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../design-system';
import { formatLimaDate } from '../shared/lima-time';
import { VehicleDocumentUploadModal } from './VehicleDocumentUploadModal';
import { useVehicleDocuments, vehicleDocumentsKey } from './useVehicleDocuments';
import {
  VEHICLE_DOCUMENT_LABELS,
  VEHICLE_DOCUMENT_TYPES,
  type VehicleDocumentItem,
  type VehicleDocumentStatus,
  type VehicleDocumentType,
} from './vehicle-documents-client';
import styles from './VehicleDocumentsSection.module.css';

interface Props {
  vehicleId: string;
  companyId: string;
  branchId: string;
  /** Mismo permiso que la sección de datos de plantilla (Gerencia): solo ellos suben o reemplazan. */
  canEdit: boolean;
}

const STATUS_LABELS: Record<VehicleDocumentStatus, string> = {
  VENCIDO: 'Vencido',
  POR_VENCER: 'Por vencer',
  VIGENTE: 'Vigente',
  FALTANTE: 'Sin cargar',
};

const STATUS_CLASSES: Record<VehicleDocumentStatus, string> = {
  VENCIDO: styles.vencido,
  POR_VENCER: styles.porVencer,
  VIGENTE: styles.vigente,
  FALTANTE: styles.faltante,
};

/** Sección «DOCUMENTOS DEL VEHÍCULO»: tarjeta de propiedad, SOAT y revisión técnica con su vencimiento. */
export function VehicleDocumentsSection({ vehicleId, companyId, branchId, canEdit }: Props) {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useVehicleDocuments(vehicleId, { companyId, branchId });
  const [uploadType, setUploadType] = useState<VehicleDocumentType | null>(null);

  const byType = new Map<VehicleDocumentType, VehicleDocumentItem>((data?.items ?? []).map((item) => [item.type, item]));

  return (
    <section className={styles.section} aria-labelledby="vehicle-documents-title" data-testid="vehicle-documents-section">
      <h2 id="vehicle-documents-title" className={styles.title}>
        DOCUMENTOS DEL VEHÍCULO
      </h2>
      {isLoading && <p className={styles.muted}>Cargando documentos…</p>}
      {isError && (
        <p className={styles.error} role="alert">
          {error?.message || 'No se pudieron cargar los documentos del vehículo.'}
        </p>
      )}
      {!isLoading && !isError &&
        VEHICLE_DOCUMENT_TYPES.map((type) => {
          const item = byType.get(type);
          const status: VehicleDocumentStatus = item?.status ?? 'FALTANTE';
          const hasFile = Boolean(item?.fileUrl);
          return (
            <div key={type} className={styles.row} data-testid={`vehicle-doc-row-${type}`}>
              <span className={styles.name}>{VEHICLE_DOCUMENT_LABELS[type]}</span>
              <span className={`${styles.chip} ${STATUS_CLASSES[status]}`} data-testid={`vehicle-doc-status-${type}`}>
                {STATUS_LABELS[status]}
              </span>
              <span className={styles.date} data-testid={`vehicle-doc-expiry-${type}`}>
                {item?.expiresAt ? `Vence: ${formatLimaDate(item.expiresAt)}` : '—'}
              </span>
              {item?.fileUrl && (
                <a className={styles.link} href={item.fileUrl} target="_blank" rel="noreferrer">
                  Ver archivo
                </a>
              )}
              {canEdit && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setUploadType(type)}
                  data-testid={`vehicle-doc-upload-${type}`}
                >
                  {hasFile ? 'Reemplazar' : 'Subir'}
                </Button>
              )}
            </div>
          );
        })}
      {!canEdit && <span className={styles.muted}>Solo Gerencia puede subir o reemplazar documentos.</span>}
      {uploadType && (
        <VehicleDocumentUploadModal
          vehicleId={vehicleId}
          companyId={companyId}
          branchId={branchId}
          type={uploadType}
          replacing={Boolean(byType.get(uploadType)?.fileUrl)}
          onClose={() => setUploadType(null)}
          onSaved={async () => {
            await queryClient.invalidateQueries({ queryKey: vehicleDocumentsKey(vehicleId) });
            await queryClient.invalidateQueries({ queryKey: ['fleet', 'list'] });
          }}
        />
      )}
    </section>
  );
}
