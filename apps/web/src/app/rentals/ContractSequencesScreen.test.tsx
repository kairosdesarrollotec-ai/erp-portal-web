import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ContractSequencesScreen } from './ContractSequencesScreen';
import { describeGaps } from './contract-numbering';

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <div /> }));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('tk') } }),
}));
vi.mock('./useWorkContextForRentals', () => ({
  useWorkContextForRentals: () => ({
    context: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Lima' },
    loading: false,
  }),
}));

const listMock = vi.fn();
vi.mock('./rentals-contract-client', () => ({
  listBranchContractSequences: (...args: unknown[]) => listMock(...args),
}));

const base = { contractId: 'ct', internalReference: 'CONTRATO-aaaa', printedBy: 'u', printedAt: '2026-11-30T15:00:00Z' };

describe('ContractSequencesScreen', () => {
  it('describeGaps une los numeros en español', () => {
    expect(describeGaps([12])).toBe('12');
    expect(describeGaps([12, 14])).toBe('12 y 14');
    expect(describeGaps([12, 14, 15])).toBe('12, 14 y 15');
  });

  it('lista los correlativos, marca anulados y avisa de los saltos', async () => {
    listMock.mockResolvedValue({
      companyId: 'c1',
      branchId: 'b1',
      branchName: 'Lima',
      lastSequenceNumber: 3,
      detectedGaps: [2],
      issuedContracts: [
        { ...base, rentalId: 'r1', correlativeNumber: 'LIMA-000001', sequenceNumber: 1, printCount: 2, isVoided: false, voidReason: null },
        { ...base, rentalId: 'r3', correlativeNumber: 'LIMA-000003', sequenceNumber: 3, printCount: 1, isVoided: true, voidReason: 'hoja dañada' },
      ],
    });
    render(
      <MemoryRouter>
        <ContractSequencesScreen />
      </MemoryRouter>,
    );
    expect(await screen.findByText('LIMA-000001')).toBeInTheDocument();
    expect(screen.getByTestId('sequences-summary')).toHaveTextContent('último número emitido: 3');
    expect(screen.getByTestId('sequences-gaps')).toHaveTextContent('faltan los números 2');
    expect(screen.getByTestId('sequence-row-3')).toHaveTextContent('Anulado: hoja dañada');
    expect(screen.getByTestId('sequence-row-1')).toHaveTextContent('Vigente');
  });

  it('muestra un error cuando no se puede cargar', async () => {
    listMock.mockRejectedValue(new Error('x'));
    render(
      <MemoryRouter>
        <ContractSequencesScreen />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/No pudimos cargar los correlativos/);
  });
});
