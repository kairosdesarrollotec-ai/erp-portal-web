import { describe, expect, it } from 'vitest';
import { buildReservationChecklist } from './reservation-requirements';
import type { ReservationSummary } from './reservations-client-types';

const reservation = {
  id: 'res-1',
  requiredPayment: { amount: '300.00', currency: 'PEN' },
  requirements: { paymentValidatedAt: null, documentsCompletedAt: null },
  missingRequirements: [],
} as unknown as ReservationSummary;

describe('buildReservationChecklist (A1 / N15)', () => {
  it('persona jurídica pide Ficha RUC, DNI y licencia del conductor (anverso y reverso) y adenda', () => {
    const { items } = buildReservationChecklist({
      reservation,
      nationality: 'PERUANO',
      isLegalEntity: true,
      documents: [],
      isRemote: false,
    });
    expect(items.map((i) => i.key)).toEqual([
      'PAYMENT_VALIDATION',
      'RESERVATION_CONTRACT',
      'RESERVATION_POLICIES_SIGNED',
      'RUC_SHEET',
      'DRIVER_DNI_FRONT',
      'DRIVER_DNI_BACK',
      'LICENSE_FRONT',
      'LICENSE_BACK',
      'ADDENDUM',
    ]);
    expect(items.filter((i) => i.kind === 'DOCUMENT').map((i) => i.uploadDocType)).toEqual([
      'RESERVATION_CONTRACT',
      'RESERVATION_POLICIES_SIGNED',
      'RUC_SHEET',
      'DRIVER_DNI_FRONT',
      'DRIVER_DNI_BACK',
      'LICENSE_FRONT',
      'LICENSE_BACK',
      'ADDENDUM',
    ]);
  });

  it('persona natural peruana pide los 5 archivos unificados (DNI anverso/reverso, licencia anverso/reverso, recibo)', () => {
    const { items } = buildReservationChecklist({
      reservation,
      nationality: 'PERUANO',
      documents: [],
      isRemote: false,
    });
    expect(items.map((i) => i.key)).toEqual([
      'PAYMENT_VALIDATION',
      'RESERVATION_CONTRACT',
      'RESERVATION_POLICIES_SIGNED',
      'DNI_FRONT',
      'DNI_BACK',
      'LICENSE_FRONT',
      'LICENSE_BACK',
      'UTILITY_BILL',
    ]);
    expect(items.filter((i) => i.kind === 'DOCUMENT').map((i) => i.label)).toEqual([
      'Contrato de reserva firmado',
      'Políticas de reserva leídas y firmadas',
      'DNI (anverso)',
      'DNI (reverso)',
      'Licencia de conducir (anverso)',
      'Licencia de conducir (reverso)',
      'Recibo de servicio (agua, luz o gas)',
    ]);
  });

  it('extranjero pide pasaporte, licencia anverso/reverso, constancia de hospedaje y CE opcional', () => {
    const paidReservation = {
      ...reservation,
      requirements: {
        paymentValidatedAt: '2026-09-16T00:00:00Z',
        documentsCompletedAt: null,
        reservationContractUploaded: true,
        reservationPoliciesSigned: true,
      },
    } as unknown as ReservationSummary;

    const { items, customerDocumentsComplete, allRequirementsMet } = buildReservationChecklist({
      reservation: paidReservation,
      nationality: 'EXTRANJERO',
      documents: [
        { id: '1', reservationId: 'res-1', documentType: 'PASSPORT', objectUrl: 'gs://b/p.pdf', createdAt: '' },
        { id: '2', reservationId: 'res-1', documentType: 'LICENSE_FRONT', objectUrl: 'gs://b/lf.pdf', createdAt: '' },
        { id: '3', reservationId: 'res-1', documentType: 'LICENSE_BACK', objectUrl: 'gs://b/lb.pdf', createdAt: '' },
        { id: '4', reservationId: 'res-1', documentType: 'LODGING_PROOF', objectUrl: 'gs://b/h.pdf', createdAt: '' },
      ],
      isRemote: false,
    });

    expect(items.map((i) => i.key)).toEqual([
      'PAYMENT_VALIDATION',
      'RESERVATION_CONTRACT',
      'RESERVATION_POLICIES_SIGNED',
      'PASSPORT',
      'LICENSE_FRONT',
      'LICENSE_BACK',
      'LODGING_PROOF',
      'FOREIGNER_CARD',
    ]);
    const ceItem = items.find((i) => i.key === 'FOREIGNER_CARD');
    expect(ceItem?.optional).toBe(true);
    expect(ceItem?.present).toBe(false);
    expect(customerDocumentsComplete).toBe(true);
    expect(allRequirementsMet).toBe(true);
  });

  it('compatibilidad hacia atrás: registros legados ID_DOCUMENT, LICENSE/DRIVER_LICENSE y PROOF_OF_ADDRESS satisfacen los slots unificados', () => {
    const paidReservation = {
      ...reservation,
      requirements: {
        paymentValidatedAt: '2026-09-16T00:00:00Z',
        documentsCompletedAt: null,
        reservationContractUploaded: true,
        reservationPoliciesSigned: true,
      },
    } as unknown as ReservationSummary;

    const peruvian = buildReservationChecklist({
      reservation: paidReservation,
      nationality: 'PERUANO',
      documents: [
        { id: '1', reservationId: 'res-1', documentType: 'ID_DOCUMENT', objectUrl: 'gs://b/id.pdf', createdAt: '' },
        { id: '2', reservationId: 'res-1', documentType: 'DRIVER_LICENSE', objectUrl: 'gs://b/lic.pdf', createdAt: '' },
        { id: '3', reservationId: 'res-1', documentType: 'PROOF_OF_ADDRESS', objectUrl: 'gs://b/rec.pdf', createdAt: '' },
      ],
      isRemote: false,
    });
    expect(peruvian.customerDocumentsComplete).toBe(true);
    expect(peruvian.allRequirementsMet).toBe(true);

    const foreign = buildReservationChecklist({
      reservation: paidReservation,
      nationality: 'EXTRANJERO',
      documents: [
        { id: '1', reservationId: 'res-1', documentType: 'ID_DOCUMENT', objectUrl: 'gs://b/pass.pdf', createdAt: '' },
        { id: '2', reservationId: 'res-1', documentType: 'LICENSE', objectUrl: 'gs://b/lic.pdf', createdAt: '' },
        { id: '3', reservationId: 'res-1', documentType: 'PROOF_OF_ADDRESS', objectUrl: 'gs://b/lodging.pdf', createdAt: '' },
      ],
      isRemote: false,
    });
    expect(foreign.customerDocumentsComplete).toBe(true);
    expect(foreign.allRequirementsMet).toBe(true);
  });
});
