import { describe, it, expect } from 'vitest';
import {
  stage1RequiredDocuments,
  isLegalEntityDocumentType,
  restoreUploadedCodesFromDocuments,
  allDocumentsUploaded,
  uploadTypeFor,
  documentSides,
  documentSlots,
  isDocumentComplete,
  buildValidatePayload,
} from './stage1-documents';

describe('stage1-documents (O-54 / O-55)', () => {
  it('identifica correctamente personas jurídicas por tipo de documento = RUC (sin regex de dígitos)', () => {
    expect(isLegalEntityDocumentType('RUC')).toBe(true);
    expect(isLegalEntityDocumentType('ruc')).toBe(true);
    expect(isLegalEntityDocumentType('DNI')).toBe(false);
    expect(isLegalEntityDocumentType('PASAPORTE')).toBe(false);
    expect(isLegalEntityDocumentType('')).toBe(false);
    expect(isLegalEntityDocumentType(null)).toBe(false);
  });

  it('O-54: para persona jurídica (RUC) devuelve los 4 documentos requeridos: Ficha RUC, DNI conductor, Licencia, Adenda', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '20999999991',
      customerDocumentType: 'RUC',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const codes = docs.map((d) => d.code);
    expect(codes).toEqual(['FICHA_RUC', 'DNI_CONDUCTOR', 'LICENCIA_CONDUCIR', 'ADENDA']);
  });

  it('para persona natural peruana devuelve Licencia, DNI y Recibo', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '12345678',
      customerDocumentType: 'DNI',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const codes = docs.map((d) => d.code);
    expect(codes).toEqual(['LICENCIA_CONDUCIR', 'DNI', 'RECIBO_AGUA_LUZ']);
  });

  it('O-55: restoreUploadedCodesFromDocuments reconstruye los códigos a partir de los documentos ya subidos', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '20999999991',
      customerDocumentType: 'RUC',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const uploadedList = [
      { documentType: 'ID_DOCUMENT' as const }, // mapea a FICHA_RUC
      { documentType: 'ID_DOCUMENT' as const }, // DNI_CONDUCTOR anverso
      { documentType: 'ID_DOCUMENT' as const }, // DNI_CONDUCTOR reverso
      { documentType: 'LICENSE' as const },     // LICENCIA_CONDUCIR anverso
      { documentType: 'LICENSE' as const },     // LICENCIA_CONDUCIR reverso
      { documentType: 'OTHER' as const },       // mapea a ADENDA
    ];
    const restored = restoreUploadedCodesFromDocuments(docs, uploadedList);
    expect(restored.has('FICHA_RUC')).toBe(true);
    expect(restored.has('DNI_CONDUCTOR:FRONT')).toBe(true);
    expect(restored.has('DNI_CONDUCTOR:BACK')).toBe(true);
    expect(restored.has('LICENCIA_CONDUCIR:FRONT')).toBe(true);
    expect(restored.has('LICENCIA_CONDUCIR:BACK')).toBe(true);
    expect(restored.has('ADENDA')).toBe(true);
    expect(allDocumentsUploaded(docs, restored)).toBe(true);
  });

  it('mapea correctamente los tipos unificados de subida según el código y lado del documento', () => {
    expect(uploadTypeFor('ADENDA')).toBe('ADDENDUM');
    expect(uploadTypeFor('FICHA_RUC')).toBe('RUC_SHEET');
    expect(uploadTypeFor('DNI', 'FRONT')).toBe('DNI_FRONT');
    expect(uploadTypeFor('DNI', 'BACK')).toBe('DNI_BACK');
    expect(uploadTypeFor('DNI_CONDUCTOR', 'FRONT')).toBe('DRIVER_DNI_FRONT');
    expect(uploadTypeFor('DNI_CONDUCTOR', 'BACK')).toBe('DRIVER_DNI_BACK');
    expect(uploadTypeFor('LICENCIA_CONDUCIR', 'FRONT')).toBe('LICENSE_FRONT');
    expect(uploadTypeFor('LICENCIA_CONDUCIR', 'BACK')).toBe('LICENSE_BACK');
    expect(uploadTypeFor('RECIBO_AGUA_LUZ')).toBe('UTILITY_BILL');
    expect(uploadTypeFor('CONSTANCIA_HOSPEDAJE')).toBe('LODGING_PROOF');
    expect(uploadTypeFor('PASAPORTE')).toBe('PASSPORT');
    expect(uploadTypeFor('CARNE_EXTRANJERIA')).toBe('FOREIGNER_CARD');
  });

  it('A1: restaura los 5 documentos unificados reutilizados desde Reserva (Peruano, Extranjero y RUC)', () => {
    const peruvianDocs = stage1RequiredDocuments({
      customerDocNumber: '12345678',
      customerDocumentType: 'DNI',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const peruvianRestored = restoreUploadedCodesFromDocuments(peruvianDocs, [
      { documentType: 'DNI_FRONT' },
      { documentType: 'DNI_BACK' },
      { documentType: 'LICENSE_FRONT' },
      { documentType: 'LICENSE_BACK' },
      { documentType: 'UTILITY_BILL' },
    ]);
    expect(allDocumentsUploaded(peruvianDocs, peruvianRestored)).toBe(true);

    const foreignDocs = stage1RequiredDocuments({
      customerDocNumber: 'X1234567',
      customerDocumentType: 'PASAPORTE',
      customerNationality: 'EXTRANJERO',
      requiredDocuments: [],
    });
    const foreignRestored = restoreUploadedCodesFromDocuments(foreignDocs, [
      { documentType: 'PASSPORT' },
      { documentType: 'LICENSE_FRONT' },
      { documentType: 'LICENSE_BACK' },
      { documentType: 'LODGING_PROOF' },
    ]);
    expect(allDocumentsUploaded(foreignDocs, foreignRestored)).toBe(true);

    const legalDocs = stage1RequiredDocuments({
      customerDocNumber: '20999999991',
      customerDocumentType: 'RUC',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const legalRestored = restoreUploadedCodesFromDocuments(legalDocs, [
      { documentType: 'RUC_SHEET' },
      { documentType: 'DRIVER_DNI_FRONT' },
      { documentType: 'DRIVER_DNI_BACK' },
      { documentType: 'LICENSE_FRONT' },
      { documentType: 'LICENSE_BACK' },
      { documentType: 'ADDENDUM' },
    ]);
    expect(allDocumentsUploaded(legalDocs, legalRestored)).toBe(true);
  });

  it('pedido 2.2: DNI, DNI del conductor y licencia llevan anverso y reverso; el resto un solo casillero', () => {
    expect(documentSides('DNI')).toEqual(['FRONT', 'BACK']);
    expect(documentSides('DNI_CONDUCTOR')).toEqual(['FRONT', 'BACK']);
    expect(documentSides('LICENCIA_CONDUCIR')).toEqual(['FRONT', 'BACK']);
    expect(documentSides('RECIBO_AGUA_LUZ')).toEqual([]);
    expect(documentSlots('DNI')).toEqual(['DNI:FRONT', 'DNI:BACK']);
    expect(documentSlots('RECIBO_AGUA_LUZ')).toEqual(['RECIBO_AGUA_LUZ']);
  });

  it('pedido 2.2: un documento de dos lados solo esta completo con anverso y reverso', () => {
    expect(isDocumentComplete('DNI', new Set(['DNI:FRONT']))).toBe(false);
    expect(isDocumentComplete('DNI', new Set(['DNI:FRONT', 'DNI:BACK']))).toBe(true);
    expect(isDocumentComplete('RECIBO_AGUA_LUZ', new Set(['RECIBO_AGUA_LUZ']))).toBe(true);
  });

  it('pedido 2.2: allDocumentsUploaded y el payload exigen ambos lados', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '12345678',
      customerDocumentType: 'DNI',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const partial = new Set(['LICENCIA_CONDUCIR:FRONT', 'LICENCIA_CONDUCIR:BACK', 'DNI:FRONT', 'RECIBO_AGUA_LUZ']);
    expect(allDocumentsUploaded(docs, partial)).toBe(false);
    expect(buildValidatePayload(docs, partial, '').identityDocumentValid).toBe(false);
    const full = new Set([...partial, 'DNI:BACK']);
    expect(allDocumentsUploaded(docs, full)).toBe(true);
    expect(buildValidatePayload(docs, full, '')).toEqual({
      identityDocumentValid: true,
      driverLicenseValid: true,
      addressOrStayProofValid: true,
    });
  });

  it('pedido 2.2: restaurar con un solo archivo ID_DOCUMENT deja el reverso pendiente', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '12345678',
      customerDocumentType: 'DNI',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const restored = restoreUploadedCodesFromDocuments(docs, [{ documentType: 'ID_DOCUMENT' as const }]);
    expect(restored.has('DNI:FRONT')).toBe(true);
    expect(restored.has('DNI:BACK')).toBe(false);
    expect(allDocumentsUploaded(docs, restored)).toBe(false);
  });
});
