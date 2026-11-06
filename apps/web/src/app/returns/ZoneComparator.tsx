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
}

function shortDate(iso: string | undefined): string {
  if (!iso) return '';
  return formatLimaDayMonth(iso);
}

/**
 * DEV-05 - comparador lado a lado (desktop 2 columnas, movil apilado:
 * entrega arriba, devolucion abajo, mismo encuadre). Las fotos de entrega
 * se traen del alquiler (ALQ-09), no se vuelven a subir.
 */
export function ZoneComparator({ zone, delivery, returned }: Props) {
  const deliveryPhoto = delivery.find((e) => e.zone === zone && e.type === 'PHOTO');
  const returnPhoto = returned.find((e) => e.zone === zone && e.type === 'PHOTO');
  const label = zoneLabel(zone);
  const [deliveryError, setDeliveryError] = useState(false);
  const [returnError, setReturnError] = useState(false);

  return (
    <div className={styles.compareGrid}>
      <figure className={styles.compareCard} style={{ margin: 0 }}>
        <figcaption className={styles.compareCaption}>
          Entrega{deliveryPhoto ? ` (${shortDate(deliveryPhoto.uploadedAt)})` : ''}
        </figcaption>
        {deliveryPhoto && !deliveryError ? (
          <img
            className={styles.compareImage}
            src={deliveryPhoto.objectUrl}
            alt={`Entrega — zona ${label}`}
            onError={() => setDeliveryError(true)}
          />
        ) : (
          <div className={styles.compareEmpty}>
            {deliveryError ? 'No se pudo cargar la imagen de entrega' : 'Sin foto de entrega para esta zona'}
          </div>
        )}
      </figure>
      <figure className={styles.compareCard} style={{ margin: 0 }}>
        <figcaption className={styles.compareCaption}>
          Devolución{returnPhoto ? ` (${shortDate(returnPhoto.createdAt)})` : ''}
        </figcaption>
        {returnPhoto && !returnError ? (
          <img
            className={styles.compareImage}
            src={returnPhoto.objectUrl}
            alt={`Devolución — zona ${label}`}
            onError={() => setReturnError(true)}
          />
        ) : (
          <div className={styles.compareEmpty}>
            {returnError ? 'No se pudo cargar la imagen de devolución' : 'Sin foto de devolución para esta zona'}
          </div>
        )}
      </figure>
    </div>
  );
}
