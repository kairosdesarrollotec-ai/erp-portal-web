import { describe, it, expect } from 'vitest';
import { isChecklistEvidenceZone, planCappedUpload } from './checklist-upload-cap';

describe('checklist-upload-cap (W3)', () => {
  it('seleccionar 40 fotos con 0 subidas sube solo 35 y avisa el tope', () => {
    const files = Array.from({ length: 40 }, (_, i) => `foto-${i}.jpg`);
    const plan = planCappedUpload({
      zone: 'FRONTAL',
      files,
      currentChecklistCount: 0,
      max: 35,
    });
    expect(plan.accepted).toHaveLength(35);
    expect(plan.skippedCount).toBe(5);
    expect(plan.capNotice).toBe('Se subieron 35 de 40: el tope es 35.');
  });

  it('con 30 fotos subidas, seleccionar 10 sube solo 5 y avisa el tope', () => {
    const files = Array.from({ length: 10 }, (_, i) => `foto-${i}.jpg`);
    const plan = planCappedUpload({
      zone: 'LATERAL_IZQUIERDO',
      files,
      currentChecklistCount: 30,
      max: 35,
    });
    expect(plan.accepted).toHaveLength(5);
    expect(plan.skippedCount).toBe(5);
    expect(plan.capNotice).toBe('Se subieron 5 de 10: el tope es 35.');
  });

  it('cuando ya se alcanzó el tope (35/35) no sube ninguno y avisa 0 de N', () => {
    const files = ['a.jpg', 'b.jpg', 'c.jpg'];
    const plan = planCappedUpload({
      zone: 'POSTERIOR',
      files,
      currentChecklistCount: 35,
      max: 35,
    });
    expect(plan.accepted).toHaveLength(0);
    expect(plan.skippedCount).toBe(3);
    expect(plan.capNotice).toBe('Se subieron 0 de 3: el tope es 35.');
  });

  it('aplica el mismo criterio para videos (tope 3)', () => {
    const files = ['v1.mp4', 'v2.mp4', 'v3.mp4', 'v4.mp4'];
    const plan = planCappedUpload({
      zone: 'INTERIOR',
      files,
      currentChecklistCount: 1,
      max: 3,
    });
    expect(plan.accepted).toHaveLength(2);
    expect(plan.skippedCount).toBe(2);
    expect(plan.capNotice).toBe('Se subieron 2 de 4: el tope es 3.');
  });

  it('no recorta ni avisa cuando la selección entra dentro del cupo restante', () => {
    const plan = planCappedUpload({
      zone: 'FRONTAL',
      files: ['a.jpg', 'b.jpg'],
      currentChecklistCount: 33,
      max: 35,
    });
    expect(plan.accepted).toEqual(['a.jpg', 'b.jpg']);
    expect(plan.skippedCount).toBe(0);
    expect(plan.capNotice).toBeNull();
  });

  it('no aplica el tope del checklist a zonas externas (MTC, RENIEC_RECORD, ALCOHOL_TEST, BIOMETRIC_SHEET, FUEL_LEVEL, ODOMETER)', () => {
    for (const zone of ['MTC', 'RENIEC_RECORD', 'ALCOHOL_TEST', 'BIOMETRIC_SHEET', 'FUEL_LEVEL', 'ODOMETER']) {
      expect(isChecklistEvidenceZone(zone)).toBe(false);
      const plan = planCappedUpload({
        zone,
        files: ['doc.jpg'],
        currentChecklistCount: 35,
        max: 35,
      });
      expect(plan.accepted).toEqual(['doc.jpg']);
      expect(plan.capNotice).toBeNull();
    }
  });
});
