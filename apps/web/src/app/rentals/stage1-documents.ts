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

/**
 * A1: tipo de archivo unificado que se sube para cada documento requerido y lado (anverso/reverso).
 * Coincide exactamente con los códigos usados en Reserva para que los archivos se reutilicen 1:1.
 */
export function uploadTypeFor(code: string, side?: DocumentSide): RentalDocumentType {
  const normalized = code.trim().toUpperCase();
  switch (normalized) {
    case 'DNI':
      return side === 'BACK' ? 'DNI_BACK' : 'DNI_FRONT';
    case 'DNI_CONDUCTOR':
      return side === 'BACK' ? 'DRIVER_DNI_BACK' : 'DRIVER_DNI_FRONT';
    case 'LICENCIA_CONDUCIR':
      return side === 'BACK' ? 'LICENSE_BACK' : 'LICENSE_FRONT';
    case 'RECIBO_AGUA_LUZ':
      return 'UTILITY_BILL';
    case 'CONSTANCIA_HOSPEDAJE':
      return 'LODGING_PROOF';
    case 'PASAPORTE':
      return 'PASSPORT';
    case 'CARNE_EXTRANJERIA':
      return 'FOREIGNER_CARD';
    case 'FICHA_RUC':
      return 'RUC_SHEET';
    case 'ADENDA':
      return 'ADDENDUM';
    case 'DNI_FRONT':
    case 'DNI_BACK':
    case 'DRIVER_DNI_FRONT':
    case 'DRIVER_DNI_BACK':
    case 'LICENSE_FRONT':
    case 'LICENSE_BACK':
    case 'UTILITY_BILL':
    case 'LODGING_PROOF':
    case 'PASSPORT':
    case 'FOREIGNER_CARD':
    case 'RUC_SHEET':
    case 'ADDENDUM':
      return normalized;
    default:
      return 'ID_DOCUMENT';
  }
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

function exactTypesForSlot(code: string, side?: DocumentSide): readonly string[] {
  const normalized = code.trim().toUpperCase();
  if (normalized === 'DNI') return side === 'BACK' ? ['DNI_BACK'] : ['DNI_FRONT'];
  if (normalized === 'DNI_CONDUCTOR') {
    return side === 'BACK' ? ['DRIVER_DNI_BACK', 'DNI_BACK'] : ['DRIVER_DNI_FRONT', 'DNI_FRONT'];
  }
  if (normalized === 'LICENCIA_CONDUCIR') return side === 'BACK' ? ['LICENSE_BACK'] : ['LICENSE_FRONT'];
  if (normalized === 'RECIBO_AGUA_LUZ') return ['UTILITY_BILL', 'SERVICE_RECEIPT'];
  if (normalized === 'CONSTANCIA_HOSPEDAJE') return ['LODGING_PROOF', 'STAY_PROOF'];
  if (normalized === 'PASAPORTE') return ['PASSPORT'];
  if (normalized === 'CARNE_EXTRANJERIA') return ['FOREIGNER_CARD', 'CE'];
  if (normalized === 'FICHA_RUC') return ['RUC_SHEET'];
  if (normalized === 'ADENDA') return ['ADDENDUM'];
  return [normalized];
}

/** Registros legados de 1 solo archivo procedentes de Reserva anterior a A1 que satisfacen ambos lados. */
function legacyWholeDocTypesFor(code: string): readonly string[] {
  const normalized = code.trim().toUpperCase();
  if (normalized === 'LICENCIA_CONDUCIR') return ['DRIVER_LICENSE'];
  if (normalized === 'DNI' || normalized === 'DNI_CONDUCTOR') return ['DNI'];
  return [];
}

/** Pool legado de Paso 1 anterior a A1 (`ID_DOCUMENT`, `LICENSE`, `PROOF_OF_ADDRESS`, `OTHER`). */
function legacyPoolTypeFor(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (normalized === 'LICENCIA_CONDUCIR') return 'LICENSE';
  if (normalized === 'RECIBO_AGUA_LUZ' || normalized === 'CONSTANCIA_HOSPEDAJE') return 'PROOF_OF_ADDRESS';
  if (normalized === 'ADENDA') return 'OTHER';
  return 'ID_DOCUMENT';
}

/**
 * O-55 + A1: reconstruye los casilleros de documentos ya subidos (o reutilizados desde Reserva) a partir del listado del servidor.
 * Prioriza códigos unificados exactos y mantiene compatibilidad hacia atrás con `ID_DOCUMENT`/`LICENSE`/`DRIVER_LICENSE`/`PROOF_OF_ADDRESS`/`OTHER`.
 */
export function restoreUploadedCodesFromDocuments(
  docs: RentalRequiredDocument[],
  uploadedList: { documentType: RentalDocumentType | string }[],
): Set<string> {
  const result = new Set<string>();
  const countsByType: Record<string, number> = {};
  for (const item of uploadedList) {
    const key = String(item.documentType).trim().toUpperCase();
    countsByType[key] = (countsByType[key] ?? 0) + 1;
  }

  // Pasada 1: códigos unificados exactos (1:1 por casillero/lado).
  for (const doc of docs) {
    if (isDataRequirement(doc)) continue;
    const sides = documentSides(doc.code);
    const slotDefs: { slot: string; side?: DocumentSide }[] =
      sides.length === 0 ? [{ slot: doc.code }] : sides.map((side) => ({ slot: slotKey(doc.code, side), side }));
    for (const { slot, side } of slotDefs) {
      const candidates = exactTypesForSlot(doc.code, side);
      const match = candidates.find((t) => (countsByType[t] ?? 0) > 0);
      if (match) {
        result.add(slot);
        countsByType[match] -= 1;
      }
    }
  }

  // Pasada 2: registros legados de 1 solo archivo de reserva (DRIVER_LICENSE, DNI) que cubren el documento completo.
  for (const doc of docs) {
    if (isDataRequirement(doc)) continue;
    const slots = documentSlots(doc.code);
    if (slots.every((slot) => result.has(slot))) continue;
    const wholeTypes = legacyWholeDocTypesFor(doc.code);
    const match = wholeTypes.find((t) => (countsByType[t] ?? 0) > 0);
    if (match) {
      for (const slot of slots) result.add(slot);
      countsByType[match] -= 1;
    }
  }

  // Pasada 3: pool legado de Paso 1 (ID_DOCUMENT, LICENSE, PROOF_OF_ADDRESS, OTHER), consumiendo 1 por casillero pendiente.
  for (const doc of docs) {
    if (isDataRequirement(doc)) continue;
    const legacyType = legacyPoolTypeFor(doc.code);
    const pendingSlots = documentSlots(doc.code).filter((slot) => !result.has(slot));
    if (pendingSlots.length === 0) continue;
    const take = Math.min(pendingSlots.length, countsByType[legacyType] ?? 0);
    for (const slot of pendingSlots.slice(0, take)) result.add(slot);
    countsByType[legacyType] = (countsByType[legacyType] ?? 0) - take;
  }

  return result;
}
