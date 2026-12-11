import { transversalApiClient } from '../../../api/transversal-api-client';
import type { components } from '../../../api/transversal.generated';

export type AuditEntityType = 'inquiry' | 'reservation' | 'rental' | 'return';
export type TimelineItem = components['schemas']['TimelineItemResponse'] & {
  actorEmail?: string | null;
};
export type EntityTimeline = Omit<components['schemas']['EntityTimelineResponse'], 'items'> & {
  items: TimelineItem[];
};

/** Error HTTP de la línea de tiempo; 403 = falta AUDIT.VIEW_ACTORS. */
export class TimelineApiError extends Error {
  readonly name = 'TimelineApiError';
  constructor(public readonly status: number) {
    super(`Error HTTP ${status} al consultar la línea de tiempo`);
  }
}

/** GET /audit/timeline/{entityType}/{entityId} (transversal.yaml). Exige AUDIT.VIEW_ACTORS. */
export async function getEntityTimeline(
  idToken: string,
  entityType: AuditEntityType,
  entityId: string,
  companyId: string,
  branchId: string,
): Promise<EntityTimeline> {
  const { data, response } = await transversalApiClient.GET('/audit/timeline/{entityType}/{entityId}', {
    params: { path: { entityType, entityId }, query: { companyId, branchId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!data) throw new TimelineApiError(response.status);
  return data;
}
