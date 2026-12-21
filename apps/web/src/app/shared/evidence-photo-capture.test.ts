import { describe, expect, it } from 'vitest';
import {
  buildStampLines,
  captureFromContext,
  formatStampDateTime,
  mapsLink,
  prepareEvidencePhoto,
  type CaptureBatchContext,
} from './evidence-photo-capture';

describe('evidence-photo-capture', () => {
  it('formatea la fecha del sello en hora de Lima', () => {
    expect(formatStampDateTime(new Date('2026-12-21T15:30:12Z'))).toBe('21/12/2026 10:30:12');
  });

  it('el sello incluye ubicación o avisa «Sin ubicación»', () => {
    const at = new Date('2026-12-21T15:30:12Z');
    expect(buildStampLines(at, { latitude: -13.15883, longitude: -74.22364, accuracyMeters: 12 })[1]).toBe(
      'Lat -13.15883  Lng -74.22364  ±12 m',
    );
    expect(buildStampLines(at, null)[1]).toBe('Sin ubicación');
  });

  it('arma el capture con origen, fecha ISO y ubicación solo si existe', () => {
    const ctx: CaptureBatchContext = {
      source: 'CAMERA',
      capturedAt: new Date('2026-12-21T15:30:12Z'),
      position: { latitude: -13.1, longitude: -74.2, accuracyMeters: 5 },
    };
    expect(captureFromContext(ctx)).toEqual({
      source: 'CAMERA',
      capturedAt: '2026-12-21T15:30:12.000Z',
      latitude: -13.1,
      longitude: -74.2,
      accuracyMeters: 5,
    });
    expect(captureFromContext({ ...ctx, position: null })).toEqual({ source: 'CAMERA', capturedAt: '2026-12-21T15:30:12.000Z' });
  });

  it('si no se puede procesar la imagen devuelve el archivo original con su captura', async () => {
    const file = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    const ctx: CaptureBatchContext = { source: 'GALLERY', capturedAt: new Date('2026-12-21T15:30:12Z'), position: null };
    const prepared = await prepareEvidencePhoto(file, ctx);
    expect(prepared.file).toBe(file);
    expect(prepared.capture.source).toBe('GALLERY');
  });

  it('enlace de mapas con latitud y longitud', () => {
    expect(mapsLink(-13.1, -74.2)).toBe('https://maps.google.com/?q=-13.1,-74.2');
  });
});
