import { describe, it, expect } from 'vitest';
import { countRncPhotos, describeMissingRncPhotos, missingRncPhotoZones } from './rnc-photos';

describe('rnc-photos', () => {
  it('sin fotos faltan ambas zonas', () => {
    expect(missingRncPhotoZones([])).toEqual(['FUEL_LEVEL', 'ODOMETER']);
  });

  it('solo cuentan las FOTOS de la zona (un video no sirve)', () => {
    const ev = [
      { type: 'VIDEO' as const, zone: 'FUEL_LEVEL' as const },
      { type: 'PHOTO' as const, zone: 'ODOMETER' as const },
    ];
    expect(countRncPhotos(ev, 'FUEL_LEVEL')).toBe(0);
    expect(missingRncPhotoZones(ev)).toEqual(['FUEL_LEVEL']);
  });

  it('con ambas fotos no falta nada', () => {
    const ev = [
      { type: 'PHOTO' as const, zone: 'FUEL_LEVEL' as const },
      { type: 'PHOTO' as const, zone: 'ODOMETER' as const },
    ];
    expect(missingRncPhotoZones(ev)).toEqual([]);
    expect(describeMissingRncPhotos([])).toBeNull();
  });

  it('describe en español lo que falta', () => {
    expect(describeMissingRncPhotos(['ODOMETER'])).toBe('Falta la foto del odómetro (obligatoria en el registro RNC).');
    expect(describeMissingRncPhotos(['FUEL_LEVEL', 'ODOMETER'])).toContain('del nivel de combustible y la foto del odómetro');
  });
});
