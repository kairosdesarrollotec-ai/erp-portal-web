import { useQuery } from '@tanstack/react-query';
import { listVehicles } from '../fleet/fleet-client';
import { getIdToken } from './expense-queries';

export interface VehicleOption {
  id: string;
  plate: string;
  label: string;
}

/** Vehículos de la sede para los selectores de Gastos (filtro de la bandeja y vehículo del formulario). */
export function useVehicleOptions(context: { companyId: string; branchId: string } | null, enabled = true) {
  return useQuery({
    queryKey: ['expenses', 'vehicle-options', context?.companyId, context?.branchId],
    queryFn: async (): Promise<VehicleOption[]> => {
      if (!context) throw new Error('Contexto no disponible');
      const { items } = await listVehicles(await getIdToken(), { companyId: context.companyId, branchId: context.branchId, limit: 200 });
      return items.map((v) => ({ id: v.id, plate: v.plate, label: `${v.plate} — ${v.brand} ${v.model}` }));
    },
    enabled: enabled && !!context,
    retry: false,
    staleTime: 60_000,
  });
}
