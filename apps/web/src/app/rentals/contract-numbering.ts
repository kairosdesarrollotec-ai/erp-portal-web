import type { ContractPrintType, IssuedContractSummary } from './rentals-contract-client';

export type ContractLifecycleStatus = 'DRAFT' | 'ISSUED' | 'VOIDED';

export const CONTRACT_STATUS_LABELS: Record<ContractLifecycleStatus, string> = {
  DRAFT: 'Borrador',
  ISSUED: 'Emitido',
  VOIDED: 'Anulado',
};

export interface ContractMetadataOverride {
  contractNumber?: string | null;
  /** El API expone NOT_ISSUED para un contrato aún sin número; en la web equivale a DRAFT. */
  contractStatus?: ContractLifecycleStatus | 'NOT_ISSUED' | null;
  contractPrintCount?: number | null;
  contractLastPrintedAt?: string | null;
  contractVoidedAt?: string | null;
  contractVoidReason?: string | null;
}

export interface ResolvedContractMetadata {
  contractNumber: string | null;
  contractStatus: ContractLifecycleStatus;
  contractPrintCount: number;
  contractLastPrintedAt: string | null;
  contractVoidedAt: string | null;
  contractVoidReason: string | null;
}

/**
 * WT1 · Consolida metadatos del contrato combinando la secuencia de sede (`entry`)
 * y los campos directos del alquiler/expediente (`override`) cuando el API los entrega.
 */
export function resolveContractMetadata(
  entry: IssuedContractSummary | null | undefined,
  rawOverride?: ContractMetadataOverride | null,
): ResolvedContractMetadata {
  // Tras reemitir, la secuencia de sede (`entry`) se refresca pero el expediente/alquiler cargado al abrir la pantalla
  // todavía trae el número anulado y el estado VOIDED: si el correlativo difiere, esos campos están desactualizados.
  const overrideStale =
    !!entry?.correlativeNumber &&
    !!rawOverride?.contractNumber &&
    entry.correlativeNumber !== rawOverride.contractNumber;
  const override = overrideStale ? null : rawOverride;

  const contractNumber = entry?.correlativeNumber ?? override?.contractNumber ?? null;
  const contractPrintCount =
    typeof entry?.printCount === 'number'
      ? entry.printCount
      : typeof override?.contractPrintCount === 'number'
        ? override.contractPrintCount
        : 0;
  const contractLastPrintedAt = entry?.printedAt ?? override?.contractLastPrintedAt ?? null;
  const contractVoidReason = entry?.voidReason ?? override?.contractVoidReason ?? null;
  const contractVoidedAt = override?.contractVoidedAt ?? null;

  // La secuencia de sede se refresca tras cada acción (imprimir, anular, reemitir) y el expediente no:
  // un contrato impreso y no anulado en la secuencia pasa a «Emitido» aunque el expediente aún diga «Borrador».
  let contractStatus: ContractLifecycleStatus;
  if (override?.contractStatus === 'VOIDED' || entry?.isVoided === true) {
    contractStatus = 'VOIDED';
  } else if (entry && entry.printCount > 0) {
    contractStatus = 'ISSUED';
  } else if (override?.contractStatus === 'ISSUED') {
    contractStatus = 'ISSUED';
  } else {
    contractStatus = 'DRAFT';
  }

  return {
    contractNumber,
    contractStatus,
    contractPrintCount,
    contractLastPrintedAt,
    contractVoidedAt,
    contractVoidReason,
  };
}

/** Texto a mostrar como numero de contrato: el correlativo de la sede o, mientras no exista, la referencia interna. */
export function contractNumberLabel(
  entry: Pick<IssuedContractSummary, 'correlativeNumber'> | null | undefined,
  fallback: string | null | undefined,
): string {
  return entry?.correlativeNumber ?? fallback ?? 'pendiente';
}

/** REQ-VR-23: con numero ya asignado la impresion definitiva es una «Reimpresión». */
export function isContractReprint(entry: Pick<IssuedContractSummary, 'printCount'> | null | undefined): boolean {
  return !!entry && entry.printCount > 0;
}

export const CONTRACT_PRINT_TYPE_LABELS: Record<ContractPrintType, string> = {
  PREVIEW: 'Borrador',
  FIRST_PRINT: 'Impresión definitiva',
  REPRINT: 'Reimpresión',
  REISSUE: 'Reemisión con nuevo número',
};

/** Texto del aviso de saltos: «12», «12 y 14», «12, 14 y 15». */
export function describeGaps(gaps: number[]): string {
  const labels = gaps.map((n) => String(n));
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}
