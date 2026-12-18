import { describe, expect, it } from 'vitest';
import { FIVI_VENCE_HOY_LABEL, FIVI_VENCIDO_LABEL, getFiviRowLabel } from './fleet-operational-block';

describe('getFiviRowLabel', () => {
  it('VENCE_HOY avisa de que hay que hacer el FIVI antes de las 16:00', () => {
    expect(getFiviRowLabel('VENCE_HOY')).toBe(FIVI_VENCE_HOY_LABEL);
    expect(FIVI_VENCE_HOY_LABEL).toBe('Haz el FIVI hoy antes de las 16:00; después no se podrá alquilar');
  });

  it('VENCIDO devuelve el texto de FIVI vencido (bloqueado hasta registrar el FIVI)', () => {
    expect(getFiviRowLabel('VENCIDO')).toBe(FIVI_VENCIDO_LABEL);
  });

  it('AL_DIA, SIN_REGISTRO, null o ausente no muestran nada', () => {
    expect(getFiviRowLabel('AL_DIA')).toBeNull();
    expect(getFiviRowLabel('SIN_REGISTRO')).toBeNull();
    expect(getFiviRowLabel(null)).toBeNull();
    expect(getFiviRowLabel(undefined)).toBeNull();
  });
});
