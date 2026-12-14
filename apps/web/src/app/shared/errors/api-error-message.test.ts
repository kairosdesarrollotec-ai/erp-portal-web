import { describe, expect, it } from 'vitest';
import {
  describeApiError,
  describeErrorMessageSafe,
  extractApiErrorInfo,
  isNetworkFailure,
  NETWORK_ERROR_MESSAGE,
} from './api-error-message';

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

describe('F2 · errores de red', () => {
  it('detecta TypeError «Failed to fetch» como fallo de red y nunca un error estructurado del API', () => {
    expect(isNetworkFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isNetworkFailure(new Error('Load failed'))).toBe(true);
    expect(isNetworkFailure({ status: 500, problem: { detail: 'boom' } })).toBe(false);
  });

  it('describeErrorMessageSafe nunca muestra «Failed to fetch» en inglés', () => {
    expect(describeErrorMessageSafe(new TypeError('Failed to fetch'), 'fallback')).toBe(NETWORK_ERROR_MESSAGE);
    expect(describeErrorMessageSafe(new Error('El cliente está en estado ROJO y no se atiende.'), 'fallback')).toBe('El cliente está en estado ROJO y no se atiende.');
    expect(describeErrorMessageSafe('algo raro', 'fallback')).toBe('fallback');
    expect(describeErrorMessageSafe({ status: 422, problem: { detail: 'Motivo real del API' } }, 'fallback')).toBe('Motivo real del API');
  });
});

describe('retryable del API', () => {
  it('extractApiErrorInfo expone problem.retryable solo cuando es booleano', () => {
    expect(extractApiErrorInfo({ status: 503, problem: { code: 'EVIDENCE_STORAGE_TRANSIENT_ERROR', retryable: true } }).retryable).toBe(true);
    expect(extractApiErrorInfo({ status: 422, problem: { code: 'CONTRACT_NUMBER_REQUIRED', retryable: false } }).retryable).toBe(false);
    expect(extractApiErrorInfo({ status: 422, problem: { code: 'X' } }).retryable).toBeUndefined();
  });
});

describe('traducción de errores de validación de NestJS a español (2026-12-14)', () => {
  it('traduce destination should not be empty y must be a string sin duplicar y sin inglés', () => {
    const err = {
      status: 400,
      problem: {
        message: ['destination should not be empty', 'destination must be a string'],
      },
    };
    expect(describeApiError(err, 'fallback')).toBe('El destino es obligatorio');
    expect(describeErrorMessageSafe(err, 'fallback')).toBe('El destino es obligatorio');
  });

  it('traduce must be a string cuando viene solo y traduce estimatedDays', () => {
    expect(
      describeApiError({ status: 400, problem: { message: ['destination must be a string'] } }, 'fb'),
    ).toBe('El destino debe ser un texto válido');
    expect(
      describeApiError({ status: 400, problem: { message: ['estimatedDays must not be less than 1'] } }, 'fb'),
    ).toBe('Los días estimados deben ser al menos 1');
  });

  it('conserva mensajes en español sin alterarlos', () => {
    expect(
      describeApiError({ status: 400, problem: { detail: 'El destino no puede tener más de 120 caracteres.' } }, 'fb'),
    ).toBe('El destino no puede tener más de 120 caracteres.');
  });
});
