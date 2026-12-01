import { rentalsApiClient } from '../../api/rentals-api-client';
import { RentalApiError, RentalCommandError } from './rentals-client';

/** REQ-VR-23: motivo minimo exigido por el API para anular el numero de contrato (VOID_REASON_REQUIRED). */
export const CONTRACT_VOID_REASON_MIN_LENGTH = 5;

export type ContractPrintType = 'PREVIEW' | 'FIRST_PRINT' | 'REPRINT';

/** Respuesta de POST /rentals/{id}/contract/print (rentals.yaml PrintRentalContractResponse). */
export interface PrintContractResult {
  rentalId: string;
  internalReference: string;
  correlativeNumber: string | null;
  sequenceNumber: number | null;
  printType: ContractPrintType;
  watermark: string | null;
  isReprint: boolean;
  templateVersion: number;
  pageFormat: string;
  printedAt: string;
  printedBy: string;
}

/** Respuesta de POST /rentals/{id}/contract/void (rentals.yaml VoidContractResponse). */
export interface VoidContractResult {
  rentalId: string;
  contractId: string;
  correlativeNumber: string;
  isVoided: boolean;
  voidReason: string;
  voidedBy: string;
  voidedAt: string;
}

/** Un contrato con numero emitido en la sede (GET .../contract-sequences, issuedContracts[]). */
export interface IssuedContractSummary {
  rentalId: string;
  contractId: string;
  internalReference: string;
  correlativeNumber: string;
  sequenceNumber: number;
  printCount: number;
  isVoided: boolean;
  voidReason: string | null;
  printedBy: string | null;
  printedAt: string | null;
}

/** Respuesta de GET /rentals/branches/{branchId}/contract-sequences (rentals.yaml BranchContractSequenceResponse). */
export interface BranchContractSequences {
  companyId: string;
  branchId: string;
  branchName: string;
  lastSequenceNumber: number;
  issuedContracts: IssuedContractSummary[];
  /** Numeros de la secuencia sin contrato asociado (saltos). */
  detectedGaps: number[];
}

type RawPost = (
  path: string,
  init: unknown,
) => Promise<{ data?: unknown; error?: unknown; response: Response }>;

async function postContract<T>(path: string, id: string, idToken: string, body: unknown): Promise<T> {
  const post = (rentalsApiClient as unknown as { POST: RawPost }).POST;
  const { data, error, response } = await post.call(rentalsApiClient, path, {
    params: { path: { id } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': crypto.randomUUID() },
    body,
  });
  if (error || !data) {
    throw new RentalCommandError(response.status, (error as { code?: string; detail?: string } | null) ?? null);
  }
  return data as T;
}

/**
 * POST /rentals/{id}/contract/print. Con `preview: true` es el borrador (marca «Borrador», sin numero nuevo);
 * sin preview es la impresion definitiva: la primera asigna el correlativo de la sede y las siguientes son «Reimpresión».
 * 409 CONTRACT_NOT_FOUND si aun no hay contrato formalizado (solo en la impresion definitiva).
 */
export function printRentalContract(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  preview: boolean,
): Promise<PrintContractResult> {
  return postContract<PrintContractResult>('/rentals/{id}/contract/print', id, idToken, { companyId, branchId, preview });
}

/** POST /rentals/{id}/contract/void. Requiere RENTAL.FORMALIZE_CONTRACT; motivo minimo 5 caracteres. */
export function voidContractNumber(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
  reason: string,
  authorizedBy?: string,
): Promise<VoidContractResult> {
  return postContract<VoidContractResult>('/rentals/{id}/contract/void', id, idToken, {
    companyId,
    branchId,
    reason: reason.trim(),
    ...(authorizedBy ? { authorizedBy } : {}),
  });
}

/** GET /rentals/branches/{branchId}/contract-sequences (RENTAL.READ). */
export async function listBranchContractSequences(
  idToken: string,
  companyId: string,
  branchId: string,
): Promise<BranchContractSequences> {
  const { data, error, response } = await rentalsApiClient.GET('/rentals/branches/{branchId}/contract-sequences', {
    params: { path: { branchId }, query: { companyId } },
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (error || !data) throw new RentalApiError(response.status);
  return data as unknown as BranchContractSequences;
}
