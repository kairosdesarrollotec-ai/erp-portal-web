import { transversalApiClient } from '../../api/transversal-api-client';
import type { components } from '../../api/transversal.generated';

export type UserActivityItem = components['schemas']['UserActivityItemResponse'] & {
  userEmail?: string | null;
};

export interface UserActivityFilter {
  from?: string;
  to?: string;
}

/** Error HTTP del reporte; 403 = falta AUDIT.VIEW_ACTORS. */
export class UserActivityApiError extends Error {
  readonly name = 'UserActivityApiError';
  constructor(public readonly status: number) {
    super(`Error HTTP ${status} al consultar el uso del personal`);
  }
}

/** GET /audit/user-activity (transversal.yaml): último ingreso, sesiones, últimos registros y promedios por usuario. */
export async function listUserActivity(
  idToken: string,
  companyId: string,
  branchId: string,
  filter: UserActivityFilter = {},
): Promise<UserActivityItem[]> {
  const { data, response } = await transversalApiClient.GET('/audit/user-activity', {
    params: {
      query: {
        companyId,
        branchId,
        ...(filter.from ? { from: filter.from } : {}),
        ...(filter.to ? { to: filter.to } : {}),
        limit: 200,
      },
    },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!data) throw new UserActivityApiError(response.status);
  return data.items;
}
