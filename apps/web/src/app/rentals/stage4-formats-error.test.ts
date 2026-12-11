import { describe, expect, it } from 'vitest';
import { FleetCommandError } from '../fleet/fleet-client';
import { describeFormatsSaveError } from './stage4-formats-error';

describe('describeFormatsSaveError', () => {
  it('explica la falta de permiso (ROLE_NOT_ALLOWED) sin culpar a la conexión', () => {
    const msg = describeFormatsSaveError(
      new FleetCommandError(403, { code: 'ROLE_NOT_ALLOWED', detail: 'x' } as never),
    );
    expect(msg).toContain('Tu rol no tiene permiso');
    expect(msg).toContain('matriz de permisos');
    expect(msg).not.toContain('conexión');
  });

  it('trata cualquier 403 como falta de permiso', () => {
    expect(describeFormatsSaveError(new FleetCommandError(403, null))).toContain('Tu rol no tiene permiso');
  });

  it('avisa de sesión vencida con 401', () => {
    expect(describeFormatsSaveError(new FleetCommandError(401, null))).toContain('sesión expiró');
  });

  it('muestra el detalle del servidor en otros rechazos', () => {
    const msg = describeFormatsSaveError(new FleetCommandError(422, { code: 'X', detail: 'Falta el odómetro.' } as never));
    expect(msg).toContain('Falta el odómetro.');
  });

  it('traduce FUEL_AND_ODOMETER_PHOTOS_REQUIRED a un pedido claro de las dos fotos', () => {
    const msg = describeFormatsSaveError(
      new FleetCommandError(400, { code: 'FUEL_AND_ODOMETER_PHOTOS_REQUIRED', detail: 'x' } as never),
    );
    expect(msg).toContain('foto del nivel de combustible y la foto del odómetro');
    expect(msg).toContain('Fotos obligatorias del RNC');
    expect(msg).not.toContain('conexión');
  });

  it('solo habla de conexión cuando no hubo respuesta del servidor', () => {
    expect(describeFormatsSaveError(new TypeError('Failed to fetch'))).toContain('Revisa la conexión');
  });
});
