import type { RentalDocumentType, RentalRequiredDocument, RentalResponse, ValidateDocumentsPayload } from './rentals-client';

/**
 * BR-CON-004 (22-oct): documentos requeridos segun la nacionalidad. La fuente de verdad es `rental.requiredDocuments`;
 * este respaldo solo cubre respuestas antiguas sin el campo y replica la tabla del back.
 */
const PERUVIAN: RentalRequiredDocument[] = [
  { code: 'DNI', label: 'DNI', kind: 'DOCUMENT', field: 'identityDocumentValid' },
  { code: 'LICENCIA_CONDUCIR', label: 'Licencia de conducir vigente', kind: 'DOCUMENT', field: 'driverLicenseValid' },
  { code: 'RECIBO_AGUA_LUZ', label: 'Recibo de servicio: agua, luz o gas', kind: 'DOCUMENT', field: 'addressOrStayProofValid' },
];
const FOREIGN: RentalRequiredDocument[] = [
  { code: 'PASAPORTE', label: 'Pasaporte', kind: 'DOCUMENT', tipo: 'archivo', requerido: true, field: 'passportValid' },
  { code: 'LICENCIA_CONDUCIR', label: 'Licencia de conducir (anverso y reverso)', kind: 'DOCUMENT', tipo: 'archivo', requerido: true, field: 'driverLicenseValid' },
  { code: 'CONSTANCIA_HOSPEDAJE', label: 'Constancia de hospedaje', kind: 'DOCUMENT', tipo: 'archivo', requerido: true, field: 'addressOrStayProofValid' },
  { code: 'FECHA_INGRESO', label: 'Fecha de ingreso al país', kind: 'DATA', tipo: 'dato', requerido: true, field: null },
  { code: 'CARNE_EXTRANJERIA', label: 'Carné de extranjería (CE)', kind: 'DOCUMENT', tipo: 'archivo', requerido: false, field: 'foreignerCardValid' },
];
const LEGAL_ENTITY: RentalRequiredDocument[] = [
  { code: 'FICHA_RUC', label: 'Ficha RUC o vigencia de poder', kind: 'DOCUMENT', field: 'rucSheetValid' },
  { code: 'DNI_CONDUCTOR', label: 'DNI del conductor', kind: 'DOCUMENT', field: 'driverIdentityValid' },
  { code: 'LICENCIA_CONDUCIR', label: 'Licencia del conductor', kind: 'DOCUMENT', field: 'driverLicenseValid' },
  { code: 'ADENDA', label: 'Adenda de persona jurídica', kind: 'DOCUMENT', field: 'addendumValid' },
];

/** Orden de pantalla: licencia, identidad, comprobante; los datos (DATA) al final. */
const ORDER = [
  'FICHA_RUC',
  'DNI_CONDUCTOR',
  'LICENCIA_CONDUCIR',
  'ADENDA',
  'DNI',
  'PASAPORTE',
  'CARNE_EXTRANJERIA',
  'RECIBO_AGUA_LUZ',
  'CONSTANCIA_HOSPEDAJE',
  'FECHA_INGRESO',
];

export function isLegalEntityDocumentType(docType: string | undefined | null): boolean {
  return (docType ?? '').trim().toUpperCase() === 'RUC';
}

/** H-X1 (10-dic-2026): documento opcional según el API (`requerido: false`, p. ej. CE en extranjeros). */
export function isDocumentOptional(doc: RentalRequiredDocument): boolean {
  if (typeof doc.requerido === 'boolean') return !doc.requerido;
  return doc.code === 'CARNE_EXTRANJERIA';
}

/** H-X1 (10-dic-2026): requisito de dato de la ficha del cliente (no un archivo a subir). */
export function isDataRequirement(doc: RentalRequiredDocument): boolean {
  return doc.kind === 'DATA' || doc.tipo === 'dato' || doc.code === 'FECHA_INGRESO';
}

export function stage1RequiredDocuments(
  rental: Pick<RentalResponse, 'requiredDocuments' | 'customerNationality' | 'customerDocNumber' | 'customerDocumentType'>,
): RentalRequiredDocument[] {
  const isLegal = isLegalEntityDocumentType(rental.customerDocumentType);
  const list = rental.requiredDocuments && rental.requiredDocuments.length > 0
    ? rental.requiredDocuments
    : isLegal
      ? LEGAL_ENTITY
      : (rental.customerNationality ?? inferNationality(rental.customerDocNumber, rental.customerDocumentType)) === 'EXTRANJERO'
        ? FOREIGN
        : PERUVIAN;
  const rank = (code: string) => {
    const i = ORDER.indexOf(code);
    return i === -1 ? ORDER.length : i;
  };
  return [...list].sort((a, b) => rank(a.code) - rank(b.code));
}

/** DNI y RUC = peruano; cualquier otro formato = extranjero (el back es la autoridad). */
function inferNationality(docNumber: string | undefined | null, docType: string | undefined | null): 'PERUANO' | 'EXTRANJERO' {
  const type = (docType ?? '').trim().toUpperCase();
  if (type === 'DNI' || type === 'RUC') return 'PERUANO';
  const d = (docNumber ?? '').trim();
  return d === '' || /^\d{8}$/.test(d) || /^\d{11}$/.test(d) ? 'PERUANO' : 'EXTRANJERO';
}

/**
 * Pedido 2.2 (27-nov): DNI (azul o electronico) y brevete/licencia se piden por anverso Y reverso, cada lado se SUBE.
 * El API no distingue lados (mismo documentType, varios archivos permitidos), por eso son dos casilleros del mismo tipo.
 */
export type DocumentSide = 'FRONT' | 'BACK';
const TWO_SIDED_CODES: readonly string[] = ['DNI', 'DNI_CONDUCTOR', 'LICENCIA_CONDUCIR'];
export const SIDE_LABEL: Record<DocumentSide, string> = { FRONT: 'anverso', BACK: 'reverso' };

export function documentSides(code: string): DocumentSide[] {
  return TWO_SIDED_CODES.includes(code) ? ['FRONT', 'BACK'] : [];
}

/** Clave del casillero de subida: el codigo solo, o `CODIGO:FRONT|BACK` si el documento lleva dos lados. */
export function slotKey(code: string, side?: DocumentSide): string {
  return side ? `${code}:${side}` : code;
}

export function documentSlots(code: string): string[] {
  const sides = documentSides(code);
  return sides.length === 0 ? [code] : sides.map((side) => slotKey(code, side));
}

/** Un documento esta completo cuando todos sus casilleros (uno o dos lados) tienen archivo. */
export function isDocumentComplete(code: string, uploaded: ReadonlySet<string>): boolean {
  return documentSlots(code).every((slot) => uploaded.has(slot));
}

/** Ayuda bajo el documento: que se acepta y que lados se piden. */
export function documentHint(code: string): string | null {
  if (code === 'DNI' || code === 'DNI_CONDUCTOR') return 'Acepta DNI azul o electrónico. Sube anverso y reverso.';
  if (code === 'LICENCIA_CONDUCIR') return 'Brevete o licencia de conducir. Sube anverso y reverso.';
  return null;
}

/** Tipo de archivo que se sube para cada documento requerido. */
export function uploadTypeFor(code: string): RentalDocumentType {
  if (code === 'LICENCIA_CONDUCIR') return 'LICENSE';
  if (code === 'RECIBO_AGUA_LUZ' || code === 'CONSTANCIA_HOSPEDAJE') return 'PROOF_OF_ADDRESS';
  if (code === 'ADENDA') return 'OTHER';
  return 'ID_DOCUMENT';
}

/** Cuerpo de validate-documents: un booleano por campo exigido, true solo si el archivo se subio en esta sesion. */
export function buildValidatePayload(
  docs: RentalRequiredDocument[],
  uploaded: ReadonlySet<string>,
  notes: string,
): ValidateDocumentsPayload {
  const payload: ValidateDocumentsPayload = {};
  for (const doc of docs) {
    if (doc.kind !== 'DOCUMENT' || !doc.field) continue;
    (payload as Record<string, boolean>)[doc.field] = isDocumentComplete(doc.code, uploaded);
  }
  if (notes.trim()) payload.notes = notes.trim();
  return payload;
}

/** Todos los documentos-archivo exigidos estan subidos (los DATA no se suben: los valida el back contra el cliente). */
export function allDocumentsUploaded(docs: RentalRequiredDocument[], uploaded: ReadonlySet<string>): boolean {
  const identityAlternatives = docs.filter((d) => IDENTITY_EITHER.includes(d.code));
  const identityOk = identityAlternatives.length === 0 || identityAlternatives.some((d) => isDocumentComplete(d.code, uploaded));
  return (
    identityOk &&
    docs.filter((d) => d.kind === 'DOCUMENT' && !IDENTITY_EITHER.includes(d.code)).every((d) => isDocumentComplete(d.code, uploaded))
  );
}

/** CR-08 (29-oct): el extranjero presenta pasaporte O carné de extranjería (basta uno). */
export const IDENTITY_EITHER: readonly string[] = ['PASAPORTE', 'CARNE_EXTRANJERIA'];

/** O-55: Reconstruye los casilleros de documentos ya subidos a partir del listado devuelto por el servidor */
export function restoreUploadedCodesFromDocuments(
  docs: RentalRequiredDocument[],
  uploadedList: { documentType: RentalDocumentType }[],
): Set<string> {
  const result = new Set<string>();
  const countsByType: Record<string, number> = {};
  for (const item of uploadedList) {
    countsByType[item.documentType] = (countsByType[item.documentType] ?? 0) + 1;
  }
  for (const doc of docs) {
    const type = uploadTypeFor(doc.code);
    const slots = documentSlots(doc.code);
    // El API no distingue anverso/reverso: cada archivo del mismo tipo ocupa un casillero, en orden (anverso primero).
    const take = Math.min(slots.length, countsByType[type] ?? 0);
    for (const slot of slots.slice(0, take)) result.add(slot);
    countsByType[type] = (countsByType[type] ?? 0) - take;
  }
  return result;
}
