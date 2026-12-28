import { authenticatedFetch } from '../../api/auth-fetch';
import { rentalsApiClient } from '../../api/rentals-api-client';
import { extractApiErrorInfo } from '../shared/errors/api-error-message';
import { describeRentalError } from './rental-errors';
import { RentalApiError, RentalCommandError } from './rentals-client';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

/** REQ-VR-23: motivo minimo exigido por el API para anular el numero de contrato (VOID_REASON_REQUIRED). */
export const CONTRACT_VOID_REASON_MIN_LENGTH = 5;

export type ContractPrintType = 'PREVIEW' | 'FIRST_PRINT' | 'REPRINT' | 'REISSUE';

/** Respuesta de POST /rentals/{id}/contract/print (rentals.yaml PrintRentalContractResponse). */
export interface PrintContractResult {
  rentalId: string;
  internalReference: string;
  correlativeNumber: string | null;
  sequenceNumber: number | null;
  printType: ContractPrintType;
  /** Correlativo anulado que se reemplaza cuando `printType` es REISSUE. */
  reissuedFromCorrelative?: string | null;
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

async function postContract<T>(
  path: string,
  id: string,
  idToken: string,
  body: unknown,
  idempotencyKey?: string,
): Promise<T> {
  const post = (rentalsApiClient as unknown as { POST: RawPost }).POST;
  const { data, error, response } = await post.call(rentalsApiClient, path, {
    params: { path: { id } },
    headers: { Authorization: `Bearer ${idToken}`, 'Idempotency-Key': idempotencyKey ?? crypto.randomUUID() },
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
  idempotencyKey?: string,
): Promise<PrintContractResult> {
  return postContract<PrintContractResult>(
    '/rentals/{id}/contract/print',
    id,
    idToken,
    { companyId, branchId, preview },
    idempotencyKey,
  );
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

/**
 * WT1 · GET /rentals/{id}/contract/document: descarga el PDF del contrato con fetch autenticado.
 * Marca «BORRADOR» si no está formalizado y «REIMPRESIÓN» si contractPrintCount > 0.
 * No incrementa el contador de impresiones.
 */
export async function fetchRentalContractDocument(
  idToken: string,
  id: string,
  companyId: string,
  branchId: string,
): Promise<Blob> {
  const query = new URLSearchParams({ companyId, branchId }).toString();
  const url = `${API_BASE_URL}/rentals/${encodeURIComponent(id)}/contract/document?${query}`;
  const response = await authenticatedFetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/pdf',
    },
  });
  if (!response.ok) {
    let problem: { code?: string; detail?: string; message?: string } | null = null;
    try {
      const parsed: unknown = await response.json();
      if (parsed && typeof parsed === 'object') {
        problem = parsed as { code?: string; detail?: string; message?: string };
      }
    } catch {
      problem = null;
    }
    throw new RentalCommandError(response.status, problem);
  }
  return response.blob();
}

/**
 * F6 · Abre una pestaña en blanco de forma SINCRONA dentro del clic del usuario (antes de cualquier await), para que el
 * navegador no la bloquee como popup. Se llena luego con `openPdfBlobInNewTab(blob, ventana)`.
 */
export function openPendingPdfWindow(): Window | null {
  try {
    return window.open('', '_blank');
  } catch {
    return null;
  }
}

/**
 * Muestra un Blob PDF: en la pestaña ya abierta (`target`) o, si no hay, en una nueva. Devuelve el object URL
 * (para ofrecer un enlace «Abrir PDF» de respaldo) y lo libera pasados 5 minutos.
 */
export const PDF_BLOB_REVOKE_DELAY_MS = 5 * 60_000;

export function openPdfBlobInNewTab(
  blob: Blob,
  target?: Window | null,
  options?: { revokeAfterMs?: number },
): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
  const objectUrl = URL.createObjectURL(blob);
  if (target && !target.closed) {
    try {
      target.opener = null;
    } catch {
      // ignore
    }
    target.location.href = objectUrl;
  } else {
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
  }
  setTimeout(() => {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // ignore
    }
  }, options?.revokeAfterMs ?? PDF_BLOB_REVOKE_DELAY_MS);
  return objectUrl;
}

/**
 * Descarga un Blob como archivo con nombre propio, usando un enlace con atributo `download`.
 * Usa su propio object URL (independiente del de la pestaña del visor) y lo libera tras un plazo largo y seguro.
 */
export function downloadBlobAsFile(blob: Blob, fileName: string): boolean {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // ignore
    }
  }, PDF_BLOB_REVOKE_DELAY_MS);
  return true;
}

export interface ContractDocumentErrorInfo {
  message: string;
  retryable: boolean;
}

/**
 * WT1 · Traduce los errores del endpoint GET /rentals/{id}/contract/document al español:
 * 404 (sin plantilla activa), 415 (plantilla DOCX), 409 (contrato anulado, con reintento) y 502 (GCS, con reintento).
 */
export function describeContractDocumentError(err: unknown): ContractDocumentErrorInfo {
  const info = extractApiErrorInfo(err);
  const apiRetryable = info.retryable;
  const problemDetail =
    err instanceof RentalCommandError
      ? (err.problem?.detail?.trim() || null)
      : info.detail;
  if (info.status === 404 || info.code === 'NO_ACTIVE_CONTRACT_TEMPLATE') {
    return {
      message: 'No hay plantilla de contrato activa para esta empresa.',
      retryable: apiRetryable ?? false,
    };
  }
  if (info.status === 415 || info.code === 'CONTRACT_TEMPLATE_FORMAT_UNSUPPORTED') {
    return {
      message: 'La plantilla activa está en formato DOCX; por ahora solo se genera desde plantillas PDF.',
      retryable: apiRetryable ?? false,
    };
  }
  if (info.status === 409 || info.code === 'CONTRACT_VOIDED' || info.code === 'CONTRACT_ALREADY_VOIDED') {
    return {
      message: problemDetail ?? 'El contrato fue anulado y no puede generarse ni imprimirse.',
      retryable: apiRetryable ?? true,
    };
  }
  if (info.status === 502 || info.code === 'CONTRACT_TEMPLATE_STORAGE_ERROR') {
    return {
      message: problemDetail ?? 'No pudimos obtener la plantilla de contrato desde almacenamiento. Intenta de nuevo.',
      retryable: apiRetryable ?? true,
    };
  }
  return {
    message: describeRentalError(err, 'No pudimos generar el documento del contrato. Intenta de nuevo.'),
    retryable: apiRetryable ?? true,
  };
}
