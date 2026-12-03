import { useInfiniteQuery } from '@tanstack/react-query';
import { getFirebaseAuth } from '../providers/firebase';
import { listVehicleRio, type VehicleRioFilters, type VehicleRioPage } from './fleet-rio-client';

export const RIO_PAGE_SIZE = 20;

interface Params {
  vehicleId: string;
  companyId: string;
  branchId: string;
  filters: VehicleRioFilters;
}

/** Lista RIO del vehículo con paginación por cursor; «Cargar más» llama a `fetchNextPage`. */
export function useVehicleRio({ vehicleId, companyId, branchId, filters }: Params) {
  return useInfiniteQuery<VehicleRioPage, Error>({
    queryKey: ['fleet', 'vehicle', vehicleId, 'rio', companyId, branchId, filters],
    initialPageParam: null as { performedAt: string; id: string } | null,
    queryFn: async ({ pageParam }) => {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible. Por favor inicie sesión nuevamente.');
      const cursor = pageParam as { performedAt: string; id: string } | null;
      return listVehicleRio(await user.getIdToken(), vehicleId, {
        companyId,
        branchId,
        limit: RIO_PAGE_SIZE,
        ...filters,
        ...(cursor ? { cursorPerformedAt: cursor.performedAt, cursorId: cursor.id } : {}),
      });
    },
    getNextPageParam: (last) =>
      last.hasMore && last.nextCursorPerformedAt && last.nextCursorId
        ? { performedAt: last.nextCursorPerformedAt, id: last.nextCursorId }
        : undefined,
  });
}
