import type { ReservationDocumentRecord } from './reservations-client-types';
import { DOCUMENT_TYPE_LABELS } from './reservation-requirements';
import { formatLimaDateTime } from '../shared/lima-time';

interface ReservationDocumentsPanelProps {
  documents: ReservationDocumentRecord[];
}

/**
 * Ítem 48: documentos, comprobantes y videos ya subidos a la reserva, con enlace firmado temporal para abrirlos
 * (mismo patrón que el expediente del alquiler: `target="_blank"` + `rel="noreferrer noopener"`).
 */
export function ReservationDocumentsPanel({ documents }: ReservationDocumentsPanelProps) {
  if (documents.length === 0) return null;
  return (
    <section aria-labelledby="reservation-documents-title" data-testid="reservation-documents" style={{ marginTop: '1.5rem' }}>
      <h3 id="reservation-documents-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        Documentos subidos
      </h3>
      <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.35rem', fontSize: '0.875rem' }}>
        {documents.map((doc) => {
          const label = DOCUMENT_TYPE_LABELS[String(doc.documentType).toUpperCase()] ?? doc.documentType;
          return (
            <li key={doc.id}>
              {label} — {formatLimaDateTime(doc.createdAt)}{' '}
              {doc.signedUrl ? (
                <a href={doc.signedUrl} target="_blank" rel="noreferrer noopener" aria-label={`Ver ${label}`}>
                  Ver
                </a>
              ) : (
                <span>(enlace no disponible)</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
