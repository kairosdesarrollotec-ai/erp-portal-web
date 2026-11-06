import { describe, it, expect } from 'vitest';
import {
  stage1RequiredDocuments,
  isLegalEntityDocumentNumber,
  restoreUploadedCodesFromDocuments,
  allDocumentsUploaded,
  uploadTypeFor,
} from './stage1-documents';

describe('stage1-documents (O-54 / O-55)', () => {
  it('identifica correctamente documentos de personas jurídicas (11 dígitos / RUC)', () => {
    expect(isLegalEntityDocumentNumber('20999999991')).toBe(true);
    expect(isLegalEntityDocumentNumber('10123456789')).toBe(true);
    expect(isLegalEntityDocumentNumber('12345678')).toBe(false);
    expect(isLegalEntityDocumentNumber('')).toBe(false);
    expect(isLegalEntityDocumentNumber(null)).toBe(false);
  });

  it('O-54: para persona jurídica devuelve los 4 documentos requeridos: Ficha RUC, DNI conductor, Licencia, Adenda', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '20999999991',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const codes = docs.map((d) => d.code);
    expect(codes).toEqual(['FICHA_RUC', 'DNI_CONDUCTOR', 'LICENCIA_CONDUCIR', 'ADENDA']);
  });

  it('para persona natural peruana devuelve DNI, Licencia y Recibo', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '12345678',
      customerNationality: 'PERUANO',
      requiredDocuments: [],
    });
    const codes = docs.map((d) => d.code);
    expect(codes).toEqual(['LICENCIA_CONDUCIR', 'DNI', 'RECIBO_AGUA_LUZ']);
  });

  it('O-55: restoreUploadedCodesFromDocuments reconstruye los códigos a partir de los documentos ya subidos', () => {
    const docs = stage1RequiredDocuments({
      customerDocNumber: '20999999991',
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

  it('mapea correctamente los tipos de subida según el código de documento', () => {
    expect(uploadTypeFor('ADENDA')).toBe('OTHER');
    expect(uploadTypeFor('FICHA_RUC')).toBe('OTHER');
    expect(uploadTypeFor('DNI_CONDUCTOR')).toBe('IDENTITY');
    expect(uploadTypeFor('LICENCIA_CONDUCIR')).toBe('DRIVING_LICENSE');
  });
});
