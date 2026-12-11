import { describe, it, expect } from 'vitest';
import {
  contractNumberLabel,
  isContractReprint,
  resolveContractMetadata,
  CONTRACT_PRINT_TYPE_LABELS,
} from './contract-numbering';

describe('contract-numbering', () => {
  it('muestra el correlativo y, sin el, la referencia de respaldo', () => {
    expect(contractNumberLabel({ correlativeNumber: 'LIM-000007' }, 'CONTRATO-abc')).toBe('LIM-000007');
    expect(contractNumberLabel(null, 'CONTRATO-abc')).toBe('CONTRATO-abc');
    expect(contractNumberLabel(undefined, null)).toBe('pendiente');
  });

  it('es reimpresion solo cuando ya hubo una impresion definitiva', () => {
    expect(isContractReprint(null)).toBe(false);
    expect(isContractReprint({ printCount: 0 })).toBe(false);
    expect(isContractReprint({ printCount: 1 })).toBe(true);
  });

  it('etiqueta cada tipo de impresion en español', () => {
    expect(CONTRACT_PRINT_TYPE_LABELS.PREVIEW).toBe('Borrador');
    expect(CONTRACT_PRINT_TYPE_LABELS.REPRINT).toBe('Reimpresión');
    expect(CONTRACT_PRINT_TYPE_LABELS.REISSUE).toBe('Reemisión con nuevo número');
  });

  it('tras reemitir, el estado anulado desactualizado del expediente no pisa el número nuevo de la secuencia', () => {
    const entry = {
      correlativeNumber: 'CASA-000003',
      printCount: 1,
      isVoided: false,
      voidReason: null,
      printedAt: '2026-12-04T13:52:00Z',
    } as unknown as Parameters<typeof resolveContractMetadata>[0];
    const meta = resolveContractMetadata(entry, {
      contractNumber: 'CASA-000002',
      contractStatus: 'VOIDED',
      contractVoidedAt: '2026-12-03T10:56:00Z',
      contractVoidReason: 'QA anulacion',
    });
    expect(meta.contractNumber).toBe('CASA-000003');
    expect(meta.contractStatus).toBe('ISSUED');
    expect(meta.contractVoidReason).toBeNull();
    expect(meta.contractVoidedAt).toBeNull();
  });

  it('tras la primera impresión, el estado «Borrador» del expediente no pisa el contrato emitido de la secuencia', () => {
    const entry = {
      correlativeNumber: 'CASA-000004',
      printCount: 1,
      isVoided: false,
      voidReason: null,
      printedAt: '2026-12-04T13:54:00Z',
    } as unknown as Parameters<typeof resolveContractMetadata>[0];
    const meta = resolveContractMetadata(entry, { contractNumber: null, contractStatus: 'NOT_ISSUED' });
    expect(meta.contractNumber).toBe('CASA-000004');
    expect(meta.contractStatus).toBe('ISSUED');
  });

  it('trata NOT_ISSUED del API como borrador sin número', () => {
    const meta = resolveContractMetadata(null, { contractNumber: null, contractStatus: 'NOT_ISSUED' });
    expect(meta.contractStatus).toBe('DRAFT');
    expect(meta.contractNumber).toBeNull();
  });
});
