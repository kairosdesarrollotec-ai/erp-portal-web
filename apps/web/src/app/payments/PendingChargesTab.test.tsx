import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PendingChargesTab } from './PendingChargesTab';

const mockCanViewActors = vi.fn(() => true);
vi.mock('../shared/actors/useCanViewActors', () => ({
  useCanViewActors: () => mockCanViewActors(),
}));

const mockCanPayment = vi.fn(() => true);
vi.mock('./payment-permissions', () => ({
  usePaymentPermissions: () => ({ can: mockCanPayment }),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { getIdToken: vi.fn().mockResolvedValue('tok-payments') },
  }),
}));

const mockListPendingCharges = vi.fn();
const mockCollectPendingCharge = vi.fn();
vi.mock('./payments-client', async () => {
  const actual = await vi.importActual<typeof import('./payments-client')>('./payments-client');
  return {
    ...actual,
    listPendingCharges: (...args: unknown[]) => mockListPendingCharges(...args),
    collectPendingCharge: (...args: unknown[]) => mockCollectPendingCharge(...args),
  };
});

const mockUploadPaymentVoucher = vi.fn().mockResolvedValue('doc-voucher-1');
vi.mock('../rentals/stage3-voucher', () => ({
  uploadPaymentVoucher: (...args: unknown[]) => mockUploadPaymentVoucher(...args),
}));

const PENDING_CHARGE = {
  id: 'chg-1',
  returnId: 'ret-1',
  rentalId: 'rent-1',
  customerId: 'cust-1',
  clientName: 'QA Cliente Cargo',
  vehiclePlate: 'QAB-401',
  concepto: 'MULTA_COMBUSTIBLE',
  conceptoLabel: 'Multa de combustible',
  descripcion: '2 líneas × S/ 35.00',
  monto: 70,
  montoPagado: 0,
  saldoPendiente: 70,
  moneda: 'PEN',
  estado: 'PENDING',
  createdAt: '2026-12-11T10:00:00Z',
  registradoPor: { id: 'uid-1', nombre: 'QA Persona Prueba' },
  registradoEn: '2026-12-11T10:00:00Z',
};

describe('C5 Ronda 4 — PendingChargesTab y CollectPendingChargeModal', () => {
  const ctx = { companyId: 'comp-1', branchId: 'branch-1' };

  beforeEach(() => {
    vi.clearAllMocks();
    mockCanViewActors.mockReturnValue(true);
    mockCanPayment.mockReturnValue(true);
    mockListPendingCharges.mockResolvedValue({
      data: [PENDING_CHARGE],
      meta: { total: 1, limit: 20, offset: 0 },
    });
    mockCollectPendingCharge.mockResolvedValue({
      ...PENDING_CHARGE,
      estado: 'PAID',
      montoPagado: 70,
      saldoPendiente: 0,
      voucherUrl: 'https://storage.googleapis.com/kairos-qa/v1.png',
    });
  });

  it('lista cargos pendientes, muestra «Registrado por» solo con AUDIT.VIEW_ACTORS y exige voucher + bloquea sobrepago al cobrar', async () => {
    render(
      <MemoryRouter>
        <PendingChargesTab context={ctx} contextLoading={false} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('QA Cliente Cargo')).toBeInTheDocument();
    });
    expect(screen.getByText('Multa de combustible')).toBeInTheDocument();
    expect(screen.getByText('QA Persona Prueba')).toBeInTheDocument();

    // Abrir modal Registrar cobro
    fireEvent.click(screen.getByTestId('collect-charge-btn-chg-1'));
    expect(screen.getByTestId('collect-pending-charge-modal')).toBeInTheDocument();

    // Cambiar a EFECTIVO: sin voucher el botón sigue deshabilitado
    fireEvent.change(screen.getByLabelText(/Medio de pago/i), { target: { value: 'EFECTIVO' } });
    expect(screen.getByTestId('collect-confirm-btn')).toBeDisabled();

    // Sobrepago (> 70) muestra error y deshabilita confirmación
    fireEvent.change(screen.getByLabelText(/Monto a cobrar/i), { target: { value: '120' } });
    expect(screen.getByTestId('collect-amount-error')).toHaveTextContent(/No puedes cobrar más del saldo pendiente/i);

    // Corregir a 70 y adjuntar voucher obligatorio
    fireEvent.change(screen.getByLabelText(/Monto a cobrar/i), { target: { value: '70.00' } });
    const file = new File(['voucher'], 'voucher.png', { type: 'image/png' });
    fireEvent.change(screen.getByTestId('collect-voucher-input'), { target: { files: [file] } });
    expect(screen.getByTestId('collect-confirm-btn')).not.toBeDisabled();

    // Confirmar cobro
    fireEvent.click(screen.getByTestId('collect-confirm-btn'));
    await waitFor(() => {
      expect(mockUploadPaymentVoucher).toHaveBeenCalledTimes(1);
      expect(mockCollectPendingCharge).toHaveBeenCalledWith(
        'tok-payments',
        'chg-1',
        'comp-1',
        'branch-1',
        expect.objectContaining({
          method: 'EFECTIVO',
          amount: 70,
          voucherDocumentId: 'doc-voucher-1',
        }),
        expect.any(String),
      );
    });
    expect(screen.getByTestId('pending-charge-collected-notice')).toHaveTextContent(/Pagos recibidos/i);
  });

  it('oculta la columna «Registrado por» cuando el usuario no tiene AUDIT.VIEW_ACTORS', async () => {
    mockCanViewActors.mockReturnValue(false);
    render(
      <MemoryRouter>
        <PendingChargesTab context={ctx} contextLoading={false} />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByText('QA Cliente Cargo')).toBeInTheDocument();
    });
    expect(screen.queryByText('Registrado por')).not.toBeInTheDocument();
  });
});
