import { useQuery } from '@tanstack/react-query';
import { getFirebaseAuth } from '../providers/firebase';
import { listVehicleDocuments, type VehicleDocumentScope, type VehicleDocumentsResponse } from './vehicle-documents-client';

export const vehicleDocumentsKey = (vehicleId: string) => ['fleet', 'vehicle', vehicleId, 'documents'] as const;

/** Documentos del vehículo (tarjeta de propiedad, SOAT, revisión técnica). */
export function useVehicleDocuments(vehicleId: string, scope: VehicleDocumentScope) {
  return useQuery<VehicleDocumentsResponse, Error>({
    queryKey: vehicleDocumentsKey(vehicleId),
    queryFn: async () => {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible. Por favor inicie sesión nuevamente.');
      return listVehicleDocuments(await user.getIdToken(), vehicleId, scope);
    },
  });
}
