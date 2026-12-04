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

  it('trata NOT_ISSUED del API como borrador sin número', () => {
    const meta = resolveContractMetadata(null, { contractNumber: null, contractStatus: 'NOT_ISSUED' });
    expect(meta.contractStatus).toBe('DRAFT');
    expect(meta.contractNumber).toBeNull();
  });
});
