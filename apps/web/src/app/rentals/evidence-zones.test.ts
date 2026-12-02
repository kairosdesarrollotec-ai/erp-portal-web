import { describe, it, expect } from 'vitest';
import { countChecklistPhotos, countChecklistVideos, countsForDeliveryChecklist } from './evidence-zones';

describe('evidence-zones', () => {
  it('excluye las zonas de los pasos 2 y 3 del conteo del checklist', () => {
    const evidence = [
      { type: 'PHOTO', zone: 'FRONTAL' },
      { type: 'PHOTO', zone: 'INTERIOR' },
      { type: 'PHOTO', zone: 'ALCOHOL_TEST' },
      { type: 'PHOTO', zone: 'MTC' },
      { type: 'PHOTO', zone: 'BIOMETRIC_SHEET' },
      { type: 'PHOTO', zone: 'RENIEC_RECORD' },
      { type: 'VIDEO', zone: 'FRONTAL' },
      { type: 'VIDEO', zone: 'ALCOHOL_TEST' },
    ] as const;
    expect(countChecklistPhotos(evidence)).toBe(2);
    expect(countChecklistVideos(evidence)).toBe(1);
  });

  it('las zonas del paso 3 y RNC (FUEL_LEVEL, ODOMETER) no cuentan para el checklist', () => {
    expect(countsForDeliveryChecklist({ type: 'PHOTO', zone: 'BIOMETRIC_SHEET' })).toBe(false);
    expect(countsForDeliveryChecklist({ type: 'PHOTO', zone: 'RENIEC_RECORD' })).toBe(false);
    expect(countsForDeliveryChecklist({ type: 'PHOTO', zone: 'FUEL_LEVEL' })).toBe(false);
    expect(countsForDeliveryChecklist({ type: 'PHOTO', zone: 'ODOMETER' })).toBe(false);
    expect(countsForDeliveryChecklist({ type: 'PHOTO', zone: 'FRONTAL' })).toBe(true);
  });
});
