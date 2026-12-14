import { describe, it, expect } from 'vitest';
import { effectiveInquiryChannel } from './useNewInquiry';
import { fallbackRequiredDocuments, inquiryChannelLabel, requiredDocumentLabel, INQUIRY_CHANNEL_LABELS, interactionOutcomeLabel, displayInteractionNote } from './inquiry-status';
import { inquiryCommandErrorMessage, InquiryCommandError } from './inquiries-client';
import { vehicleFitsParty } from './useInquiryVehicles';

describe('reglas de Consulta (decisiones 22-oct)', () => {
  it('modalidad PRESENCIAL envia el canal PRESENCIAL; VIRTUAL usa el canal elegido', () => {
    expect(effectiveInquiryChannel({ displayMode: 'PRESENCIAL', channel: 'WHATSAPP' })).toBe('PRESENCIAL');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'LLAMADA' })).toBe('LLAMADA');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'TIKTOK' })).toBe('TIKTOK');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'INSTAGRAM' })).toBe('INSTAGRAM');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'FACEBOOK' })).toBe('FACEBOOK');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'PRESENCIAL' })).toBe('WHATSAPP');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'OFICINA' })).toBe('WHATSAPP');
    expect(effectiveInquiryChannel({ displayMode: 'VIRTUAL', channel: 'REDES' })).toBe('WHATSAPP');
  });

  it('LLAMADA y los nuevos canales existen en las etiquetas y se muestran legibles', () => {
    expect(INQUIRY_CHANNEL_LABELS.LLAMADA).toBe('Llamada');
    expect(INQUIRY_CHANNEL_LABELS.OFICINA).toBe('Oficina (llegó directo)');
    expect(INQUIRY_CHANNEL_LABELS.TIKTOK).toBe('TikTok');
    expect(INQUIRY_CHANNEL_LABELS.INSTAGRAM).toBe('Instagram');
    expect(INQUIRY_CHANNEL_LABELS.FACEBOOK).toBe('Facebook');
    expect(inquiryChannelLabel('OFICINA')).toBe('Oficina (llegó directo)');
    expect(inquiryChannelLabel('TIKTOK')).toBe('TikTok');
    expect(inquiryChannelLabel('INSTAGRAM')).toBe('Instagram');
    expect(inquiryChannelLabel('FACEBOOK')).toBe('Facebook');
    expect(inquiryChannelLabel('REDES')).toBe('Redes sociales');
    expect(inquiryChannelLabel(null)).toBe('Sin canal');
    expect(inquiryChannelLabel('OTRO')).toBe('OTRO');
  });

  it('interactionOutcomeLabel formatea los resultados de interacciones de la consulta', () => {
    expect(interactionOutcomeLabel('SOLO_PRECIO')).toBe('Solo precio');
    expect(interactionOutcomeLabel('REGISTRADA')).toBe('Consulta registrada');
    expect(interactionOutcomeLabel('COTIZADA')).toBe('Cotizada');
    expect(interactionOutcomeLabel('CONVERTIDA_A_RESERVA')).toBe('Convertida a reserva');
    expect(interactionOutcomeLabel('CONVERTIDA_A_ALQUILER')).toBe('Convertida a alquiler');
    expect(interactionOutcomeLabel('CERRADA_SIN_CONVERSION')).toBe('Cerrada sin conversión');
    expect(interactionOutcomeLabel(null)).toBe('Interacción');
    expect(interactionOutcomeLabel(undefined)).toBe('Interacción');
    expect(interactionOutcomeLabel('OTRO_ESTADO')).toBe('OTRO_ESTADO');
  });

  it('documentos requeridos por nacionalidad', () => {
    expect(fallbackRequiredDocuments('PERUANO')).toContain('RECIBO_AGUA_O_LUZ');
    expect(fallbackRequiredDocuments('EXTRANJERO')).toContain('CONSTANCIA_HOSPEDAJE');
    expect(requiredDocumentLabel('CONSTANCIA_HOSPEDAJE')).toBe('Constancia de hospedaje');
  });

  it('solo se ofrecen vehiculos con capacidad >= personas; sin capacidad registrada no se descarta', () => {
    expect(vehicleFitsParty({ passengerCapacity: 5 }, 5)).toBe(true);
    expect(vehicleFitsParty({ passengerCapacity: 4 }, 5)).toBe(false);
    expect(vehicleFitsParty({ passengerCapacity: null }, 8)).toBe(true);
    expect(vehicleFitsParty({ passengerCapacity: 2 }, null)).toBe(true);
  });

  it('mensajes claros para RESERVATION_EXCEEDS_GUARANTEE e INQUIRY_*', () => {
    const exceeds = new InquiryCommandError(422, { code: 'RESERVATION_EXCEEDS_GUARANTEE', detail: 'tecnico' });
    expect(inquiryCommandErrorMessage(exceeds, 'x')).toMatch(/no puede superar la garantía/);
    expect(inquiryCommandErrorMessage(exceeds, 'x')).toMatch(/No existe saldo a favor/);
    const req = new InquiryCommandError(422, { code: 'INQUIRY_REQUIRED' });
    expect(inquiryCommandErrorMessage(req, 'x')).toMatch(/nace de una Consulta/);
    const other = new InquiryCommandError(422, { code: 'OTRO', detail: 'detalle backend' });
    expect(inquiryCommandErrorMessage(other, 'x')).toBe('detalle backend');
    expect(inquiryCommandErrorMessage(new Error('boom'), 'x')).toBe('boom');
  });
});


describe('displayInteractionNote', () => {
  it('oculta el prefijo tecnico CIERRE_MANUAL sin tocar el dato guardado', () => {
    expect(displayInteractionNote('CIERRE_MANUAL: El cliente ya no requiere el vehículo.')).toBe('El cliente ya no requiere el vehículo.');
    expect(displayInteractionNote('CIERRE_MANUAL')).toBeUndefined();
    expect(displayInteractionNote('Nota normal')).toBe('Nota normal');
    expect(displayInteractionNote(null)).toBeUndefined();
  });
});
