import { describe, it, expect } from 'vitest';
import {
  stage1RequiredDocuments,
  isLegalEntityDocumentType,
  restoreUploadedCodesFromDocuments,
  allDocumentsUploaded,
  uploadTypeFor,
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
      { documentType: 'ID_DOCUMENT' as const }, // mapea a DNI_CONDUCTOR
      { documentType: 'LICENSE' as const },     // mapea a LICENCIA_CONDUCIR
      { documentType: 'OTHER' as const },       // mapea a ADENDA
    ];
    const restored = restoreUploadedCodesFromDocuments(docs, uploadedList);
    expect(restored.has('FICHA_RUC')).toBe(true);
    expect(restored.has('DNI_CONDUCTOR')).toBe(true);
    expect(restored.has('LICENCIA_CONDUCIR')).toBe(true);
    expect(restored.has('ADENDA')).toBe(true);
    expect(allDocumentsUploaded(docs, restored)).toBe(true);
  });

  it('mapea correctamente los tipos de subida según el código de documento (sin LICENCIA_CONDUCTOR)', () => {
    expect(uploadTypeFor('ADENDA')).toBe('OTHER');
    expect(uploadTypeFor('FICHA_RUC')).toBe('ID_DOCUMENT');
    expect(uploadTypeFor('DNI_CONDUCTOR')).toBe('ID_DOCUMENT');
    expect(uploadTypeFor('LICENCIA_CONDUCIR')).toBe('LICENSE');
  });
});
