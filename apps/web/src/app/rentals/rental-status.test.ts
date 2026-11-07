import { describe, expect, it } from 'vitest';
import { RENTAL_STATUS_LABELS, rentalStageForStatus } from './rental-status';

describe('rental-status (O-58)', () => {
  it('mapea VALIDATION a "Entrega — Etapa 2 de 5" y etapa 2', () => {
    expect(RENTAL_STATUS_LABELS.VALIDATION).toBe('Entrega — Etapa 2 de 5');
    expect(rentalStageForStatus('VALIDATION')).toBe(2);
  });

  it('mapea correctamente las demas etapas del asistente', () => {
    expect(RENTAL_STATUS_LABELS.DRAFT).toBe('Borrador');
    expect(rentalStageForStatus('DRAFT')).toBe(1);

    expect(RENTAL_STATUS_LABELS.CONTRACTING).toBe('Entrega — Etapa 3 de 5');
    expect(rentalStageForStatus('CONTRACTING')).toBe(3);

    expect(RENTAL_STATUS_LABELS.PENDING_DELIVERY).toBe('Entrega — Etapa 4 de 5');
    expect(rentalStageForStatus('PENDING_DELIVERY')).toBe(4);
  });
});
