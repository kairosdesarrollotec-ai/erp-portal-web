export type InquiryStatus = 'SOLO_PRECIO' | 'REGISTRADA' | 'COTIZADA' | 'CONVERTIDA' | 'CERRADA_SIN_CONVERSION' | 'CANCELADA';

/**
 * Canal de contacto que recibe `POST /inquiries` (campo `channel`, string
 * libre en el backend de HU-26). No confundir con la "modalidad de
 * exhibicion" de CON-02 (Presencial/Virtual, ver `DisplayMode`) - son dos
 * datos distintos que la especificacion UX menciona por separado.
 */
export type InquiryChannel =
  | 'WHATSAPP'
  | 'LLAMADA'
  | 'OFICINA'
  | 'TIKTOK'
  | 'INSTAGRAM'
  | 'FACEBOOK'
  | 'PRESENCIAL'
  | 'WEB'
  | 'REDES';

/** Subconjunto de canales permitidos en el registro rápido («Solo precio»). */
export type QuickInquiryChannel = 'WHATSAPP' | 'LLAMADA' | 'OFICINA' | 'TIKTOK' | 'INSTAGRAM' | 'FACEBOOK';

/** Canales visibles en Nueva consulta cuando la modalidad es Virtual (sin Presencial, Oficina ni Redes legado). */
export type VirtualInquiryChannel = 'WHATSAPP' | 'LLAMADA' | 'TIKTOK' | 'INSTAGRAM' | 'FACEBOOK' | 'WEB';

export const INQUIRY_CHANNEL_LABELS: Record<InquiryChannel, string> = {
  WHATSAPP: 'WhatsApp',
  LLAMADA: 'Llamada',
  OFICINA: 'Oficina (llegó directo)',
  TIKTOK: 'TikTok',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  PRESENCIAL: 'Presencial',
  WEB: 'Web',
  REDES: 'Redes sociales',
};

export const QUICK_INQUIRY_CHANNEL_OPTIONS: readonly { value: QuickInquiryChannel; label: string }[] = [
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'LLAMADA', label: 'Llamada telefónica' },
  { value: 'OFICINA', label: INQUIRY_CHANNEL_LABELS.OFICINA },
  { value: 'TIKTOK', label: INQUIRY_CHANNEL_LABELS.TIKTOK },
  { value: 'INSTAGRAM', label: INQUIRY_CHANNEL_LABELS.INSTAGRAM },
  { value: 'FACEBOOK', label: INQUIRY_CHANNEL_LABELS.FACEBOOK },
];

export const VIRTUAL_INQUIRY_CHANNELS: readonly VirtualInquiryChannel[] = [
  'WHATSAPP',
  'LLAMADA',
  'TIKTOK',
  'INSTAGRAM',
  'FACEBOOK',
  'WEB',
];

export function isVirtualInquiryChannel(channel: InquiryChannel): channel is VirtualInquiryChannel {
  return (VIRTUAL_INQUIRY_CHANNELS as readonly string[]).includes(channel);
}

/** Etiqueta legible del canal (el backend puede devolver null en consultas LEGACY_STUB). */
export function inquiryChannelLabel(channel: string | null | undefined): string {
  if (!channel) return 'Sin canal';
  return (INQUIRY_CHANNEL_LABELS as Record<string, string>)[channel] ?? channel;
}

export type InquiryNationality = 'PERUANO' | 'EXTRANJERO';

/**
 * BR-CON-004 (decision 22-oct): documentos que se exigen segun la nacionalidad. El backend
 * devuelve `requiredDocuments` en la consulta; este mapa solo es el respaldo para CON-02,
 * donde la consulta aun no existe y la nacionalidad sale del cliente vinculado.
 */
export const REQUIRED_DOCUMENT_LABELS: Record<string, string> = {
  DNI: 'DNI',
  DNI_ANVERSO: 'DNI (anverso)',
  DNI_REVERSO: 'DNI (reverso)',
  PASAPORTE: 'Pasaporte',
  PASAPORTE_O_CE: 'Pasaporte o carné de extranjería',
  LICENCIA_CONDUCIR: 'Licencia de conducir',
  LICENCIA_CONDUCIR_ANVERSO: 'Licencia de conducir (anverso)',
  LICENCIA_CONDUCIR_REVERSO: 'Licencia de conducir (reverso)',
  RECIBO_AGUA_O_LUZ: 'Recibo de servicio: agua, luz o gas (comprobante de domicilio)',
  CONSTANCIA_HOSPEDAJE: 'Constancia de hospedaje',
  CARNE_EXTRANJERIA: 'Carné de extranjería (CE)',
  RECIBO_AGUA_LUZ: 'Recibo de servicio: agua, luz o gas',
  FECHA_INGRESO: 'Fecha de ingreso al país',
  FICHA_RUC: 'Ficha RUC o vigencia de poder',
  DNI_CONDUCTOR: 'DNI del conductor',
  ADENDA: 'Adenda de persona jurídica',
};

export function isLegalEntityDocumentType(docType?: string | null): boolean {
  return (docType ?? '').trim().toUpperCase() === 'RUC';
}

export function fallbackRequiredDocuments(nationality: InquiryNationality, isLegalEntity = false): string[] {
  if (isLegalEntity) {
    return ['FICHA_RUC', 'DNI_CONDUCTOR', 'LICENCIA_CONDUCIR', 'ADENDA'];
  }
  return nationality === 'EXTRANJERO'
    ? ['PASAPORTE', 'LICENCIA_CONDUCIR', 'CONSTANCIA_HOSPEDAJE']
    : [
        'DNI_ANVERSO',
        'DNI_REVERSO',
        'LICENCIA_CONDUCIR_ANVERSO',
        'LICENCIA_CONDUCIR_REVERSO',
        'RECIBO_AGUA_O_LUZ',
      ];
}

export function requiredDocumentLabel(code: string): string {
  return REQUIRED_DOCUMENT_LABELS[code] ?? code;
}

/** Modalidad de exhibicion (CON-02/CON-03) - solo UI, no viaja al backend. */
export type DisplayMode = 'PRESENCIAL' | 'VIRTUAL';

/** PANTALLAS-V3-B-CONSULTA.md CON-01 - agrupacion de estados para el badge de la bandeja. */
export type InquiryStatusGroup = 'ABIERTA' | 'CONVERTIDA' | 'CERRADA';

export const INQUIRY_STATUS_GROUP: Record<InquiryStatus, InquiryStatusGroup> = {
  SOLO_PRECIO: 'ABIERTA',
  REGISTRADA: 'ABIERTA',
  COTIZADA: 'ABIERTA',
  CONVERTIDA: 'CONVERTIDA',
  CERRADA_SIN_CONVERSION: 'CERRADA',
  CANCELADA: 'CERRADA',
};

export const INQUIRY_STATUS_GROUP_LABELS: Record<InquiryStatusGroup, string> = {
  ABIERTA: 'Abierta',
  CONVERTIDA: 'Convertida',
  CERRADA: 'Cerrada',
};

export const INQUIRY_STATUS_LABELS: Record<InquiryStatus, string> = {
  SOLO_PRECIO: 'Solo precio',
  REGISTRADA: 'Registrada',
  COTIZADA: 'Cotizada',
  CONVERTIDA: 'Convertida',
  CERRADA_SIN_CONVERSION: 'Cerrada sin conversión',
  CANCELADA: 'Cancelada',
};

export const INTERACTION_OUTCOME_LABELS: Record<string, string> = {
  SOLO_PRECIO: 'Solo precio',
  REGISTRADA: 'Consulta registrada',
  COTIZADA: 'Cotizada',
  CONVERTIDA_A_RESERVA: 'Convertida a reserva',
  CONVERTIDA_A_ALQUILER: 'Convertida a alquiler',
  CERRADA_SIN_CONVERSION: 'Cerrada sin conversión',
  CANCELADA: 'Cancelada',
};

export function interactionOutcomeLabel(outcome: string | null | undefined): string {
  if (!outcome) return 'Interacción';
  return INTERACTION_OUTCOME_LABELS[outcome] ?? outcome;
}


/**
 * Presentacion de la nota de una interaccion: el motivo tecnico de cierre
 * (`CIERRE_MANUAL:`) no se muestra al usuario. Solo afecta la vista; el dato
 * guardado no cambia.
 */
export function displayInteractionNote(note: string | null | undefined): string | undefined {
  if (!note) return undefined;
  const cleaned = note.replace(/^\s*CIERRE_MANUAL\s*:?\s*/i, '').trim();
  return cleaned.length > 0 ? cleaned : undefined;
}
