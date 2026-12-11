import { describe, expect, it } from 'vitest';
import { buildReservationChecklist } from './reservation-requirements';
import type { ReservationSummary } from './reservations-client-types';

const reservation = {
  id: 'res-1',
  requiredPayment: { amount: 300 },
  requirements: { paymentValidatedAt: null, documentsCompletedAt: null },
  missingRequirements: [],
} as unknown as ReservationSummary;

describe('buildReservationChecklist (N15)', () => {
  it('persona jurídica pide Ficha RUC, DNI y licencia del conductor y adenda', () => {
    const { items } = buildReservationChecklist({
      reservation, nationality: 'PERUANO', isLegalEntity: true, documents: [], isRemote: false,
    });
    expect(items.map((i) => i.key)).toEqual(['PAYMENT_VALIDATION', 'RUC_SHEET', 'DNI', 'DRIVER_LICENSE', 'ADDENDUM']);
  });

  it('persona natural peruana mantiene DNI, licencia y recibo', () => {
    const { items } = buildReservationChecklist({
      reservation, nationality: 'PERUANO', documents: [], isRemote: false,
    });
    expect(items.map((i) => i.key)).toEqual(['PAYMENT_VALIDATION', 'DNI', 'DRIVER_LICENSE', 'UTILITY_BILL']);
  });
});
