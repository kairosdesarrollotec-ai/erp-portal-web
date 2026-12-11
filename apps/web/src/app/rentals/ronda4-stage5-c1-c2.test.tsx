import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stage5ConfirmationScreen } from './Stage5ConfirmationScreen';
import { useContractNumbering } from './useContractNumbering';
import { RentalCommandError } from './rentals-client';

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'qa@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok-1') },
  }),
}));

const mockUseRentalWizard = vi.fn();
vi.mock('./useRentalWizard', () => ({
  useRentalWizard: () => mockUseRentalWizard(),
}));

const mockListRentalEvidence = vi.fn().mockResolvedValue([]);
vi.mock('./rentals-client', async () => {
  const actual = await vi.importActual<typeof import('./rentals-client')>('./rentals-client');
  return {
    ...actual,
    listRentalEvidence: (...args: unknown[]) => mockListRentalEvidence(...args),
  };
});

const mockPrintRentalContract = vi.fn();
const mockListBranchContractSequences = vi.fn().mockResolvedValue({
  companyId: 'comp-1',
  branchId: 'branch-1',
  branchName: 'Casa',
  lastSequenceNumber: 12,
  issuedContracts: [],
  detectedGaps: [],
});
vi.mock('./rentals-contract-client', async () => {
  const actual = await vi.importActual<typeof import('./rentals-contract-client')>('./rentals-contract-client');
  return {
    ...actual,
    printRentalContract: (...args: unknown[]) => mockPrintRentalContract(...args),
    listBranchContractSequences: (...args: unknown[]) => mockListBranchContractSequences(...args),
  };
});

vi.mock('../shared/usePermissions', () => ({
  usePermissions: () => ({ can: () => true }),
}));

describe('Ronda 4 (11-dic-2026) — C1 Paso 5 desglose y C2 impresión idempotente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('C1: Stage5ConfirmationScreen usa chargeBreakdown del backend (rentalSubtotal, companyDriverSubtotal, totalExpected, lines) sin omitir conductor', async () => {
    mockUseRentalWizard.mockReturnValue({
      id: '9634e80f-e551-4785-9c84-dfbf6f9d9cfd',
      state: 'READY',
      context: { companyId: 'comp-1', branchId: 'branch-1' },
      getIdToken: vi.fn().mockResolvedValue('tok-1'),
      setRental: vi.fn(),
      rental: {
        id: '9634e80f-e551-4785-9c84-dfbf6f9d9cfd',
        status: 'PENDING_DELIVERY',
        version: 4,
        customerName: 'QA Cliente Ronda4',
        customerDocNumber: '71234567',
        alcoholTestResult: 'FAVORABLE',
        depositRequired: false,
        deposit: null,
        notaryEvaluation: { result: 'STANDARD', biometricVerified: true },
        contract: {
          id: 'ct-1',
          documentRef: 'CONTRATO-9634e80f',
          contractNumber: 'CASA-000012',
          contractStatus: 'ISSUED',
          contractPrintCount: 1,
        },
        companyDriverCharge: { configured: true, dailyRate: '80.00', days: 2, total: '160.00', currency: 'PEN' },
        chargeBreakdown: {
          currency: 'PEN',
          rentalSubtotal: 300,
          companyDriverSubtotal: 160,
          reservationCreditApplied: 0,
          totalExpected: 460,
          lines: [
            { concepto: 'ALQUILER', label: 'Alquiler', dailyRate: 150, days: 2, subtotal: 300, currency: 'PEN' },
            { concepto: 'SERVICIO_CONDUCTOR', label: 'Servicio de conductor', dailyRate: 80, days: 2, subtotal: 160, currency: 'PEN' },
          ],
          summaryText: null,
        },
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/alquileres/9634e80f-e551-4785-9c84-dfbf6f9d9cfd/entrega-05']}>
          <Routes>
            <Route path="/alquileres/:id/entrega-05" element={<Stage5ConfirmationScreen />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('stage5-charge-breakdown')).toHaveTextContent(
        'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total cobrado S/ 460.00',
      );
    });
  });

  it('C2: useContractNumbering reutiliza la misma Idempotency-Key al reintentar tras un 503 y muestra el motivo real del fallo', async () => {
    mockPrintRentalContract
      .mockRejectedValueOnce(
        new RentalCommandError(503, {
          code: 'CONTRACT_PRINT_TRANSIENT_ERROR',
          detail: 'Demora temporal de la base de datos al asignar el número.',
        }),
      )
      .mockResolvedValueOnce({
        rentalId: 'rent-12',
        internalReference: 'CONTRATO-rent-12',
        correlativeNumber: 'CASA-000012',
        sequenceNumber: 12,
        printType: 'FIRST_PRINT',
        watermark: null,
        isReprint: false,
        templateVersion: 1,
        pageFormat: 'Página X de Y',
        printedAt: '2026-12-11T12:55:00Z',
        printedBy: 'uid-1',
      });

    const { result } = renderHook(() =>
      useContractNumbering({
        rentalId: 'rent-12',
        context: { companyId: 'comp-1', branchId: 'branch-1' },
        getIdToken: vi.fn().mockResolvedValue('tok-1'),
        enabled: true,
      }),
    );

    let firstRes: unknown = null;
    await act(async () => {
      firstRes = await result.current.print(false);
    });
    expect(firstRes).toBeNull();
    expect(result.current.error).toMatch(/demora temporal/i);

    let secondRes: unknown = null;
    await act(async () => {
      secondRes = await result.current.print(false);
    });
    expect(secondRes).toMatchObject({ correlativeNumber: 'CASA-000012', printType: 'FIRST_PRINT' });
    expect(result.current.error).toBeNull();

    // Ambos intentos enviaron exactamente la misma Idempotency-Key (6º argumento)
    const firstKey = mockPrintRentalContract.mock.calls[0]?.[5];
    const secondKey = mockPrintRentalContract.mock.calls[1]?.[5];
    expect(typeof firstKey).toBe('string');
    expect(firstKey).toBe(secondKey);
  });
});
