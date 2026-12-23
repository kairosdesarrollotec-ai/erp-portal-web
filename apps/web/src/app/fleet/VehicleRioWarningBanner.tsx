import { rioBlocksVehicle } from './fleet-rio-client';
import { useVehicleRio } from './useVehicleRio';
import styles from './VehicleRioWarningBanner.module.css';

interface Props {
  vehicleId: string;
  companyId: string;
  branchId: string;
  onViewRio: () => void;
}

const PENDING_FILTERS = { observationStatus: 'PENDIENTE' } as const;

/**
 * Aviso de la ficha: observaciones RIO pendientes leves o moderadas. Solo advierten, no bloquean el
 * alquiler ni la reserva (las graves y sin clasificar ya se muestran como «No disponible»).
 */
export function VehicleRioWarningBanner({ vehicleId, companyId, branchId, onViewRio }: Props) {
  const query = useVehicleRio({ vehicleId, companyId, branchId, filters: PENDING_FILTERS });
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const warnings = items.filter((item) => !rioBlocksVehicle(item.severityGrade));
  if (warnings.length === 0) return null;

  const plus = query.hasNextPage ? '+' : '';
  const label =
    warnings.length === 1 && !plus
      ? '1 observación leve o moderada pendiente'
      : `${warnings.length}${plus} observaciones leves o moderadas pendientes`;

  return (
    <div className={styles.banner} role="status" data-testid="rio-warning-banner">
      <span>{label}: solo advertencia, no impiden alquilar ni reservar.</span>
      <button type="button" className={styles.link} onClick={onViewRio}>
        Ver observaciones
      </button>
    </div>
  );
}
