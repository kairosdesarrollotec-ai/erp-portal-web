import type { ContractPrintType, IssuedContractSummary } from './rentals-contract-client';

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
};

/** Texto del aviso de saltos: «12», «12 y 14», «12, 14 y 15». */
export function describeGaps(gaps: number[]): string {
  const labels = gaps.map((n) => String(n));
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}
