import { describe, it, expect } from 'vitest';
import {
  canUploadStep3,
  hasZoneEvidence,
  step3Evidence,
  validateStep3File,
  STEP3_ATTACHMENT_MAX_BYTES,
} from './stage3-attachments';
import {
  EMPTY_IDENTITY,
  identityPayload,
  isIdentityDataReady,
  isReniecProhibitedVehicle,
  type IdentityDraft,
} from './stage3-reniec';

describe('stage3-attachments', () => {
  it('valida tipo y tamaño (12 MB, sin video)', () => {
    expect(validateStep3File({ type: 'application/pdf', size: 1000 })).toBeNull();
    expect(validateStep3File({ type: 'image/webp', size: STEP3_ATTACHMENT_MAX_BYTES })).toBeNull();
    expect(validateStep3File({ type: 'video/mp4', size: 1000 })).toMatch(/No se admite video/);
    expect(validateStep3File({ type: 'image/png', size: STEP3_ATTACHMENT_MAX_BYTES + 1 })).toMatch(/12 MB/);
  });

  it('basta una evidencia de la zona para considerarla presente', () => {
    const evidence = [{ zone: 'FRONTAL' }, { zone: 'RENIEC_RECORD' }] as const;
    expect(hasZoneEvidence(evidence, 'RENIEC_RECORD')).toBe(true);
    expect(hasZoneEvidence(evidence, 'BIOMETRIC_SHEET')).toBe(false);
    expect(step3Evidence(evidence)).toHaveLength(1);
  });

  it('solo permite subir en NOTARY_EVALUATION y CONTRACTING', () => {
    expect(canUploadStep3('NOTARY_EVALUATION')).toBe(true);
    expect(canUploadStep3('CONTRACTING')).toBe(true);
    expect(canUploadStep3('PENDING_DELIVERY')).toBe(false);
  });
});

describe('stage3-reniec (modalidades)', () => {
  const reniecMode = (patch: Partial<IdentityDraft>): IdentityDraft => ({ ...EMPTY_IDENTITY, mode: 'RENIEC', ...patch });

  it('detecta los vehículos donde RENIEC no está disponible', () => {
    for (const model of ['Hilux', 'COLORADO', 'Verna', 'Yaris Cross']) expect(isReniecProhibitedVehicle(model)).toBe(true);
    expect(isReniecProhibitedVehicle('Corolla')).toBe(false);
    expect(isReniecProhibitedVehicle(null)).toBe(false);
  });

  it('NOTARY envía biometricVerified y no reniecVerified', () => {
    expect(identityPayload({ ...EMPTY_IDENTITY, biometricVerified: true })).toEqual({
      identityMode: 'NOTARY',
      biometricVerified: true,
    });
  });

  it('RENIEC confirmado envía los opcionales solo si se llenaron', () => {
    const draft = reniecMode({
      reniec: { confirmed: true, exception: false, reason: '' },
      extras: { verifierName: ' José Pariona ', result: 'FAVORABLE', backgroundCheckReviewed: true },
    });
    expect(identityPayload(draft)).toEqual({
      identityMode: 'RENIEC',
      reniecVerified: true,
      reniecVerifierName: 'José Pariona',
      reniecResult: 'FAVORABLE',
      backgroundCheckReviewed: true,
    });
    expect(identityPayload(reniecMode({ reniec: { confirmed: true, exception: false, reason: '' } }))).toEqual({
      identityMode: 'RENIEC',
      reniecVerified: true,
    });
  });

  it('excepción de Gerencia envía el motivo', () => {
    const draft = reniecMode({ reniec: { confirmed: false, exception: true, reason: ' App caída ' } });
    expect(identityPayload(draft)).toEqual({
      identityMode: 'RENIEC',
      reniecVerified: false,
      reniecExceptionReason: 'App caída',
    });
    expect(isIdentityDataReady(draft, true)).toBe(true);
    expect(isIdentityDataReady(draft, false)).toBe(false);
  });

  it('el nombre del verificador no puede pasar de 150 caracteres', () => {
    const draft = reniecMode({
      reniec: { confirmed: true, exception: false, reason: '' },
      extras: { verifierName: 'x'.repeat(151), result: '', backgroundCheckReviewed: false },
    });
    expect(isIdentityDataReady(draft, false)).toBe(false);
  });
});
