import { describe, it, expect } from 'vitest';
import {
  formatActorDisplay,
  formatPaymentMethod,
  isLikelyRawUid,
  isNotaryBiometricNotApplicable,
  isSafeHttpUrl,
} from './rental-file-formatters';

describe('rental-file-formatters (W6)', () => {
  it('detecta UIDs de Firebase y UUIDs sin confundir nombres humanos', () => {
    expect(isLikelyRawUid('aB3dEfGhIjKlMnOpQrStUvWxYz12')).toBe(true);
    expect(isLikelyRawUid('11111111-2222-3333-4444-555555555555')).toBe(true);
    expect(isLikelyRawUid('uid-123')).toBe(true);
    expect(isLikelyRawUid('José Pariona')).toBe(false);
    expect(isLikelyRawUid('Operador')).toBe(false);
  });

  it('formatActorDisplay prioriza el nombre y nunca expone un UID crudo', () => {
    expect(formatActorDisplay('José Pariona', 'aB3dEfGhIjKlMnOpQrStUvWxYz12')).toBe('José Pariona');
    expect(formatActorDisplay(null, 'aB3dEfGhIjKlMnOpQrStUvWxYz12')).toBe('Usuario no identificado');
    expect(formatActorDisplay('aB3dEfGhIjKlMnOpQrStUvWxYz12')).toBe('Usuario no identificado');
    expect(formatActorDisplay(null, null)).toBe('No registrado');
  });

  it('isSafeHttpUrl acepta http/https y rechaza rutas gs:// crudas', () => {
    expect(isSafeHttpUrl('https://storage.googleapis.com/bucket/file.pdf')).toBe(true);
    expect(isSafeHttpUrl('gs://bucket/file.pdf')).toBe(false);
    expect(isSafeHttpUrl(null)).toBe(false);
  });

  it('formatPaymentMethod formatea códigos conocidos al español', () => {
    expect(formatPaymentMethod('CASH')).toBe('Efectivo');
    expect(formatPaymentMethod('YAPE')).toBe('Yape');
    expect(formatPaymentMethod('TRANSFER')).toBe('Transferencia');
    expect(formatPaymentMethod(null)).toBe('No registrado');
  });

  it('isNotaryBiometricNotApplicable devuelve true en modalidad RENIEC o con estado NOT_APPLICABLE', () => {
    expect(
      isNotaryBiometricNotApplicable({
        notaryBiometricVerified: false,
        reniecIdentityMode: 'RENIEC',
      }),
    ).toBe(true);
    expect(
      isNotaryBiometricNotApplicable({
        notaryBiometricStatus: 'NOT_APPLICABLE',
        notaryBiometricVerified: false,
      }),
    ).toBe(true);
    expect(
      isNotaryBiometricNotApplicable({
        notaryBiometricVerified: false,
        reniecIdentityMode: 'NOTARY',
        reniecStatus: 'NOT_APPLICABLE',
      }),
    ).toBe(false);
  });
});
