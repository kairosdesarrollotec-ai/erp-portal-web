import { describe, expect, it } from 'vitest';
import { describeApiError } from './api-error-message';

describe('describeApiError (W2 compartido)', () => {
  it('muestra el detail real para FUEL_AND_ODOMETER_PHOTOS_REQUIRED y traduce missingZones cuando no hay detail', () => {
    expect(
      describeApiError(
        {
          status: 400,
          problem: {
            code: 'FUEL_AND_ODOMETER_PHOTOS_REQUIRED',
            detail: 'Falta la foto del odómetro (ODOMETER) para registrar el RNC.',
            missingZones: ['ODOMETER'],
          },
        },
        'fallback',
      ),
    ).toBe('Falta la foto del odómetro (ODOMETER) para registrar el RNC.');

    expect(
      describeApiError(
        {
          status: 400,
          problem: { code: 'FUEL_AND_ODOMETER_PHOTOS_REQUIRED', missingZones: ['FUEL_LEVEL', 'ODOMETER'] },
        },
        'fallback',
      ),
    ).toContain('foto del nivel de combustible y la foto del odómetro');
  });

  it('muestra el motivo real de RIO_PENDING_RESOLUTION y VEHICLE_BLOCKED_BY_PENDING_ISSUES con pendientes', () => {
    const msg = describeApiError(
      {
        status: 422,
        problem: {
          code: 'RIO_PENDING_RESOLUTION',
          detail: 'No disponible: Formato 05 (RIO) con observación pendiente de subsanación.',
          pendingItems: [{ observation: 'Parachoque delantero rayado' }],
        },
      },
      'fallback',
    );
    expect(msg).toContain('Formato 05 (RIO)');
    expect(msg).toContain('Parachoque delantero rayado');
  });

  it('cubre EVIDENCE_VIDEO_TOO_SHORT, CHECKLIST_PHOTO_LIMIT_EXCEEDED, CHECKLIST_VIDEO_LIMIT_EXCEEDED y CHECKLIST_ITEM_OBSERVATION_REQUIRED', () => {
    expect(describeApiError({ problem: { code: 'EVIDENCE_VIDEO_TOO_SHORT' } }, 'fb')).toContain('5 minutos');
    expect(describeApiError({ problem: { code: 'CHECKLIST_PHOTO_LIMIT_EXCEEDED' } }, 'fb')).toContain('35 fotos');
    expect(describeApiError({ problem: { code: 'CHECKLIST_VIDEO_LIMIT_EXCEEDED' } }, 'fb')).toContain('3 videos');
    expect(
      describeApiError(
        { problem: { code: 'CHECKLIST_ITEM_OBSERVATION_REQUIRED', items: ['luces', 'frenos'] } },
        'fb',
      ),
    ).toContain('luces, frenos');
  });

  it('devuelve el detail tal cual para códigos no catalogados y usa fallback si solo hay texto genérico HTTP', () => {
    expect(
      describeApiError({ status: 422, problem: { code: 'CUSTOM_RULE', detail: 'Detalle específico del backend.' } }, 'fb'),
    ).toBe('Detalle específico del backend.');
    expect(describeApiError({ status: 500, message: 'Internal Server Error' }, 'Reintenta luego.')).toBe('Reintenta luego.');
    expect(describeApiError(null, 'Reintenta luego.')).toBe('Reintenta luego.');
  });
});
