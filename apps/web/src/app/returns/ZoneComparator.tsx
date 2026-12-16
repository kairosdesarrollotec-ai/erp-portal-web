import { useState } from 'react';
import type { RentalEvidenceResponse } from '../rentals/rentals-client';
import type { ReturnEvidenceResponse } from './returns-client';
import { zoneLabel } from './return-evidence';
import styles from './ZoneComparator.module.css';
import { formatLimaDayMonth } from '../shared/lima-time';

interface Props {
  zone: string;
  delivery: RentalEvidenceResponse[];
  returned: ReturnEvidenceResponse[];
  /** Las fotos aún se están cargando: no mostrar «0 fotos». */
  loading?: boolean;
}

function shortDate(iso: string | undefined): string {
  if (!iso) return '';
  return formatLimaDayMonth(iso);
}

/**
 * DEV-05 - comparador lado a lado (desktop 2 columnas, movil apilado:
 * entrega arriba, devolucion abajo, mismo encuadre). Soporta galería completa
 * de todas las fotos de la zona tanto de entrega como de devolución.
 */
export function ZoneComparator({ zone, delivery, returned, loading = false }: Props) {
  const deliveryPhotos = delivery.filter((e) => e.zone === zone && e.type === 'PHOTO');
  const returnPhotos = returned.filter((e) => e.zone === zone && e.type === 'PHOTO');

  const [deliveryIdx, setDeliveryIdx] = useState(0);
  const [returnIdx, setReturnIdx] = useState(0);

  const activeDelivery = deliveryPhotos[deliveryIdx] ?? deliveryPhotos[0];
  const activeReturn = returnPhotos[returnIdx] ?? returnPhotos[0];
  const label = zoneLabel(zone);
  const [deliveryError, setDeliveryError] = useState(false);
  const [returnError, setReturnError] = useState(false);

  return (
    <div className={styles.compareGrid}>
      <figure className={styles.compareCard} style={{ margin: 0 }}>
        <figcaption className={styles.compareCaption}>
          Entrega ({loading ? 'cargando…' : `${deliveryPhotos.length} foto${deliveryPhotos.length !== 1 ? 's' : ''}`})
          {activeDelivery ? ` · Foto ${(deliveryPhotos.indexOf(activeDelivery) + 1)} de ${deliveryPhotos.length} (${shortDate(activeDelivery.uploadedAt)})` : ''}
        </figcaption>
        {activeDelivery && !deliveryError ? (
          <>
            <img
              className={styles.compareImage}
              src={activeDelivery.objectUrl}
              alt={`Entrega — zona ${label}`}
              onError={() => setDeliveryError(true)}
            />
            {deliveryPhotos.length > 1 && (
              <div className={styles.galleryThumbnails} aria-label="Fotos de entrega de esta zona">
                {deliveryPhotos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    className={`${styles.thumbButton} ${photo.id === activeDelivery.id ? styles.thumbActive : ''}`}
                    onClick={() => {
                      setDeliveryError(false);
                      setDeliveryIdx(idx);
                    }}
                    aria-label={`Ver foto ${idx + 1} de entrega`}
                  >
                    <img className={styles.thumbImage} src={photo.objectUrl} alt={`Miniatura entrega ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className={styles.compareEmpty}>
            {deliveryError ? 'No se pudo cargar la imagen de entrega' : loading ? 'Cargando fotos…' : 'Sin foto de entrega para esta zona'}
          </div>
        )}
      </figure>

      <figure className={styles.compareCard} style={{ margin: 0 }}>
        <figcaption className={styles.compareCaption}>
          Devolución ({loading ? 'cargando…' : `${returnPhotos.length} foto${returnPhotos.length !== 1 ? 's' : ''}`})
          {activeReturn ? ` · Foto ${(returnPhotos.indexOf(activeReturn) + 1)} de ${returnPhotos.length} (${shortDate(activeReturn.createdAt)})` : ''}
        </figcaption>
        {activeReturn && !returnError ? (
          <>
            <img
              className={styles.compareImage}
              src={activeReturn.objectUrl}
              alt={`Devolución — zona ${label}`}
              onError={() => setReturnError(true)}
            />
            {returnPhotos.length > 1 && (
              <div className={styles.galleryThumbnails} aria-label="Fotos de devolución de esta zona">
                {returnPhotos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    className={`${styles.thumbButton} ${photo.id === activeReturn.id ? styles.thumbActive : ''}`}
                    onClick={() => {
                      setReturnError(false);
                      setReturnIdx(idx);
                    }}
                    aria-label={`Ver foto ${idx + 1} de devolución`}
                  >
                    <img className={styles.thumbImage} src={photo.objectUrl} alt={`Miniatura devolución ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className={styles.compareEmpty}>
            {returnError ? 'No se pudo cargar la imagen de devolución' : loading ? 'Cargando fotos…' : 'Sin foto de devolución para esta zona'}
          </div>
        )}
      </figure>
    </div>
  );
}
