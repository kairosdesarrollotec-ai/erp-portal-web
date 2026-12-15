import { authenticatedFetch } from '../../api/auth-fetch';

export type DestinationRouteType = 'PISTA' | 'TROCHA' | 'MIXTA';

export interface DestinationCatalogItem {
  id: string;
  province: string;
  district: string;
  distanceKm: number | null;
  routeType: DestinationRouteType;
  allowAllVehicles: boolean;
  notes?: string | null;
}

export interface ListDestinationsResponse {
  items: DestinationCatalogItem[];
  provinces: string[];
}

export interface ListDestinationsParams {
  companyId: string;
  branchId: string;
  province?: string;
  search?: string;
}

export const DESTINATION_ROUTE_LABELS: Record<DestinationRouteType, string> = {
  PISTA: 'Pista',
  TROCHA: 'Trocha',
  MIXTA: 'Trocha y Pista',
};

export function formatDestinationDistance(distanceKm: number | null | undefined): string {
  if (distanceKm == null) return 'km por confirmar';
  return `${distanceKm} km`;
}

export function formatDestinationDisplay(item: Pick<DestinationCatalogItem, 'district' | 'province'>): string {
  return `${item.district} (${item.province})`;
}

/**
 * Obtiene el catálogo de destinos de Ayacucho (Provincia → Distrito, km y tipo de ruta)
 * desde `GET /destinations?companyId&branchId&province?&search?`.
 */
export async function listDestinations(
  idToken: string,
  params: ListDestinationsParams,
  signal?: AbortSignal,
): Promise<ListDestinationsResponse> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';
  const query = new URLSearchParams({
    companyId: params.companyId,
    branchId: params.branchId,
  });
  if (params.province?.trim()) query.set('province', params.province.trim());
  if (params.search?.trim()) query.set('search', params.search.trim());

  const res = await authenticatedFetch(`${baseUrl}/destinations?${query.toString()}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
    signal,
  });
  if (!res.ok) {
    throw new Error(`No se pudo cargar el catálogo de destinos (${res.status})`);
  }
  const data = (await res.json()) as Partial<ListDestinationsResponse>;
  const items = Array.isArray(data.items) ? data.items : [];
  const provinces = Array.isArray(data.provinces)
    ? data.provinces
    : Array.from(new Set(items.map((item) => item.province))).sort();
  return { items, provinces };
}
