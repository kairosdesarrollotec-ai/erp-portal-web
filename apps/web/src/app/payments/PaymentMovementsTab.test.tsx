import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PaymentMovementsTab } from './PaymentMovementsTab';
import type { PaymentMovement } from './payments-client';

const mockListPaymentMovements = vi.fn();
vi.mock('./payments-client', () => ({
  listPaymentMovements: (...args: unknown[]) => mockListPaymentMovements(...args),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: vi.fn(() => ({
    currentUser: { getIdToken: vi.fn().mockResolvedValue('test-token') },
  })),
}));

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});

const mockContext = { companyId: 'comp-1', branchId: 'branch-1', companyName: 'VeloxRent', branchName: 'Ayacucho' };

const reservationMovement: PaymentMovement = {
  id: 'mov-res-1',
  source: 'RESERVATION',
  amount: 300,
  currency: 'PEN',
  method: 'YAPE',
  operationNumber: 'OP-RES-01',
  payerName: 'Maria Quispe',
  payerDocumentNumber: null,
  voucherUrl: 'https://storage.googleapis.com/bucket/voucher-res.png',
  registeredAt: '2026-12-07T15:30:00Z', // 10:30 America/Lima
  registeredBy: 'op-1',
  reservationId: 'res-99',
  rentalId: null,
  clientName: 'Maria Quispe',
  vehiclePlate: 'D0Y-704',
};

const guaranteeMovementNoVoucher: PaymentMovement = {
  id: 'mov-gar-1',
  source: 'GUARANTEE',
  amount: 500,
  currency: 'PEN',
  method: 'EFECTIVO',
  operationNumber: null,
  payerName: 'Luis Soto',
  payerDocumentNumber: '44556677',
  voucherUrl: null,
  registeredAt: '2026-12-07T16:45:00Z', // 11:45 America/Lima
  registeredBy: 'op-1',
  reservationId: null,
  rentalId: 'rent-77',
  clientName: 'Carlos Vega',
  vehiclePlate: 'ABC-123',
};

const rentMovement: PaymentMovement = {
  id: 'mov-rent-1',
  source: 'RENT',
  amount: 600,
  currency: 'PEN',
  method: 'TRANSFERENCIA',
  operationNumber: 'OP-RENT-88',
  payerName: 'Carlos Vega',
  payerDocumentNumber: null,
  voucherUrl: 'https://storage.googleapis.com/bucket/voucher-rent.pdf',
  registeredAt: '2026-12-07T17:00:00Z', // 12:00 America/Lima
  registeredBy: 'op-1',
  reservationId: null,
  rentalId: 'rent-77',
  clientName: 'Carlos Vega',
  vehiclePlate: 'ABC-123',
};

function renderTab(context = mockContext, contextLoading = false) {
  return render(
    <MemoryRouter initialEntries={['/pagos/garantias']}>
      <PaymentMovementsTab context={context} contextLoading={contextLoading} />
    </MemoryRouter>,
  );
}

describe('PaymentMovementsTab (Finanzas — Pagos recibidos)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra estado de carga mientras espera la respuesta', () => {
    mockListPaymentMovements.mockReturnValue(new Promise(() => {}));
    renderTab();

    expect(screen.getByText('Cargando pagos recibidos…')).toBeInTheDocument();
  });

  it('renderiza la tabla con fecha en hora Lima, origen, método, monto, pagador, voucher presente y ausente', async () => {
    mockListPaymentMovements.mockResolvedValue({
      data: [reservationMovement, guaranteeMovementNoVoucher, rentMovement],
      meta: { total: 3, limit: 20, offset: 0 },
    });

    renderTab();

    expect(await screen.findByText('07/12/2026 10:30')).toBeInTheDocument();
    expect(screen.getByText('07/12/2026 11:45')).toBeInTheDocument();
    expect(screen.getByText('07/12/2026 12:00')).toBeInTheDocument();

    expect(screen.getAllByText('Reserva').length).toBeGreaterThanOrEqual(2); // opción + badge
    expect(screen.getAllByText('Garantía').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Alquiler').length).toBeGreaterThanOrEqual(2);

    expect(screen.getByText('D0Y-704')).toBeInTheDocument();
    expect(screen.getByText('Yape')).toBeInTheDocument();
    expect(screen.getByText('Efectivo')).toBeInTheDocument();
    expect(screen.getByText('Transferencia')).toBeInTheDocument();
    expect(screen.getByText('S/ 300.00')).toBeInTheDocument();
    expect(screen.getByText('S/ 500.00')).toBeInTheDocument();
    expect(screen.getByText('S/ 600.00')).toBeInTheDocument();
    expect(screen.getByText('OP-RES-01')).toBeInTheDocument();
    expect(screen.getByText('OP-RENT-88')).toBeInTheDocument();
    expect(screen.getByText(/Luis Soto/)).toBeInTheDocument();

    const voucherLinks = screen.getAllByRole('link', { name: 'Ver voucher' });
    expect(voucherLinks).toHaveLength(2);
    expect(voucherLinks[0]).toHaveAttribute('href', 'https://storage.googleapis.com/bucket/voucher-res.png');
    expect(voucherLinks[1]).toHaveAttribute('href', 'https://storage.googleapis.com/bucket/voucher-rent.pdf');
    expect(screen.getByText('Sin voucher')).toBeInTheDocument();
  });

  it('filtra por origen y reinicia offset a 0', async () => {
    mockListPaymentMovements
      .mockResolvedValueOnce({
        data: [reservationMovement],
        meta: { total: 25, limit: 20, offset: 0 },
      })
      .mockResolvedValueOnce({
        data: [rentMovement],
        meta: { total: 25, limit: 20, offset: 20 },
      })
      .mockResolvedValueOnce({
        data: [rentMovement],
        meta: { total: 1, limit: 20, offset: 0 },
      });

    renderTab();
    await screen.findByText('OP-RES-01');

    // Avanzar a la página 2 (offset=20)
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await waitFor(() =>
      expect(mockListPaymentMovements).toHaveBeenNthCalledWith(2, 'test-token', 'comp-1', 'branch-1', {
        source: undefined,
        limit: 20,
        offset: 20,
      }),
    );

    // Cambiar filtro de origen -> vuelve a offset=0 con source='RENT'
    fireEvent.change(screen.getByLabelText('Origen'), { target: { value: 'RENT' } });
    await waitFor(() =>
      expect(mockListPaymentMovements).toHaveBeenNthCalledWith(3, 'test-token', 'comp-1', 'branch-1', {
        source: 'RENT',
        limit: 20,
        offset: 0,
      }),
    );
  });

  it('pagina con limit/offset usando Siguiente y Anterior', async () => {
    mockListPaymentMovements
      .mockResolvedValueOnce({
        data: [reservationMovement],
        meta: { total: 45, limit: 20, offset: 0 },
      })
      .mockResolvedValueOnce({
        data: [rentMovement],
        meta: { total: 45, limit: 20, offset: 20 },
      })
      .mockResolvedValueOnce({
        data: [reservationMovement],
        meta: { total: 45, limit: 20, offset: 0 },
      });

    renderTab();
    await screen.findByText('Mostrando 1–1 de 45');
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Mostrando 21–21 de 45');
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    await waitFor(() =>
      expect(mockListPaymentMovements).toHaveBeenLastCalledWith('test-token', 'comp-1', 'branch-1', {
        source: undefined,
        limit: 20,
        offset: 0,
      }),
    );
  });

  it('enlaza cada fila a la reserva o al alquiler según corresponda', async () => {
    mockListPaymentMovements.mockResolvedValue({
      data: [reservationMovement, rentMovement],
      meta: { total: 2, limit: 20, offset: 0 },
    });

    renderTab();
    await screen.findByText('OP-RES-01');

    fireEvent.click(screen.getByRole('button', { name: 'Ver reserva' }));
    expect(mockNavigate).toHaveBeenCalledWith('/reservas/res-99', { state: mockContext });

    fireEvent.click(screen.getByRole('button', { name: 'Ver alquiler' }));
    expect(mockNavigate).toHaveBeenCalledWith('/alquileres/rent-77', { state: mockContext });
  });

  it('muestra estado vacío cuando no hay pagos registrados', async () => {
    mockListPaymentMovements.mockResolvedValue({
      data: [],
      meta: { total: 0, limit: 20, offset: 0 },
    });

    renderTab();
    expect(await screen.findByTestId('movements-empty')).toHaveTextContent('Aún no hay pagos registrados');
  });

  it('muestra mensaje de error en español si falla la carga', async () => {
    mockListPaymentMovements.mockRejectedValue(new Error('network'));

    renderTab();
    expect(await screen.findByRole('alert')).toHaveTextContent(/No pudimos cargar los pagos recibidos/i);
  });
});
