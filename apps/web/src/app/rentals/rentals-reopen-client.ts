import { rentalsApiClient } from '../../api/rentals-api-client';
import { RentalCommandError } from './rentals-client';
import type { RentalResponse } from './rentals-client';

/** T9: motivo minimo exigido por el API para reabrir la contratacion. */
export const REOPEN_REASON_MIN_LENGTH = 5;

type RawPost = (
  path: string,
  init: unknown,
) => Promise<{ data?: unknown; error?: unknown; response: Response }>;

/**
 * POST /rentals/{id}/commands/reopen-contracting (rentals.yaml, T9). Solo Gerencia (RENTAL.APPROVE_NOTARY_EXCEPTION) y
 * solo desde PENDING_DELIVERY: anula el numero de contrato, conserva los pagos y exige nueva firma y huella.
 */
export async function reopenContracting(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  version: number,
  reason: string,
): Promise<RentalResponse> {
  const post = (rentalsApiClient as unknown as { POST: RawPost }).POST;
  const { data, error, response } = await post.call(rentalsApiClient, '/rentals/{id}/commands/reopen-contracting', {
    params: { path: { id }, header: { 'If-Match': `"${version}"` } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body: { companyId, branchId, expectedVersion: version, reason: reason.trim() },
  });
  if (error || !data) {
    const problem = (error as unknown as { code?: string; detail?: string } | null) ?? null;
    throw new RentalCommandError(response.status, problem);
  }
  return data as unknown as RentalResponse;
}
