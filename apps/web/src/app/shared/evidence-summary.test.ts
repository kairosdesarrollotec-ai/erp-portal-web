import { describe, it, expect } from 'vitest';
import { formatOtherEvidenceBreakdown, summarizeEvidence } from './evidence-summary';

describe('evidence-summary (W4)', () => {
  it('separa 35 fotos y 3 videos del checklist de 4 otras evidencias en el alquiler de prueba', () => {
    const evidence = [
      ...Array.from({ length: 35 }, () => ({ type: 'PHOTO', zone: 'FRONTAL' })),
      ...Array.from({ length: 3 }, () => ({ type: 'VIDEO', zone: 'INTERIOR' })),
      { type: 'VIDEO', zone: 'ALCOHOL_TEST' },
      { type: 'PHOTO', zone: 'MTC' },
      { type: 'PHOTO', zone: 'FUEL_LEVEL' },
      { type: 'PHOTO', zone: 'ODOMETER' },
    ];

    const summary = summarizeEvidence({ evidence });
    expect(summary.checklistPhotoCount).toBe(35);
    expect(summary.checklistVideoCount).toBe(3);
    expect(summary.otherEvidenceCount).toBe(4);
    expect(summary.isComplete).toBe(true);
    expect(formatOtherEvidenceBreakdown(summary.otherByType)).toBe(
      'Prueba de alcoholemia (1), Consulta MTC (1), Nivel de combustible (1), Odómetro (1)',
    );
  });

  it('no marca recepción completa si el total con otras evidencias llega a 35 pero el checklist tiene 33', () => {
    const evidence = [
      ...Array.from({ length: 33 }, () => ({ type: 'PHOTO', zone: 'FRONTAL' })),
      ...Array.from({ length: 3 }, () => ({ type: 'VIDEO', zone: 'FRONTAL' })),
      { type: 'PHOTO', zone: 'FUEL_LEVEL' },
      { type: 'PHOTO', zone: 'ODOMETER' },
    ];

    const summary = summarizeEvidence({ evidence });
    expect(summary.checklistPhotoCount).toBe(33);
    expect(summary.otherEvidenceCount).toBe(2);
    expect(summary.isComplete).toBe(false);
  });

  it('prioriza checklistPhotoCount, checklistVideoCount y otherEvidenceCount cuando el API los entrega', () => {
    const summary = summarizeEvidence({
      checklistPhotoCount: 35,
      checklistVideoCount: 3,
      otherEvidenceCount: 5,
      fallbackPhotoCount: 39,
      fallbackVideoCount: 4,
    });
    expect(summary.checklistPhotoCount).toBe(35);
    expect(summary.checklistVideoCount).toBe(3);
    expect(summary.otherEvidenceCount).toBe(5);
    expect(summary.isComplete).toBe(true);
  });
});
