import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ContractNumberPanel } from './ContractNumberPanel';
import type { ContractNumbering } from './useContractNumbering';
import type { IssuedContractSummary } from './rentals-contract-client';

const mockCan = vi.fn();
vi.mock('../shared/usePermissions', () => ({
  usePermissions: () => ({ can: mockCan, ready: true }),
}));

const entry: IssuedContractSummary = {
  rentalId: 'r1',
  contractId: 'ct1',
  internalReference: 'CONTRATO-r1',
  correlativeNumber: 'LIM-000007',
  sequenceNumber: 7,
  printCount: 1,
  isVoided: false,
  voidReason: null,
  printedBy: 'u1',
  printedAt: '2026-11-30T15:00:00Z',
};

function makeNumbering(overrides: Partial<ContractNumbering> = {}): ContractNumbering {
  return {
    entry: null,
    load: 'READY',
    lastPrint: null,
    busy: false,
    error: null,
    print: vi.fn().mockResolvedValue(null),
    voidNumber: vi.fn().mockResolvedValue(true),
    reload: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mockCan.mockReset();
  mockCan.mockReturnValue(true);
});

describe('ContractNumberPanel', () => {
  it('sin numero: «Imprimir contrato» pide confirmacion y luego imprime en definitivo', async () => {
    const numbering = makeNumbering();
    render(<ContractNumberPanel numbering={numbering} />);
    expect(screen.getByTestId('contract-number-value')).toHaveTextContent('sin asignar');
    fireEvent.click(screen.getByTestId('contract-print-definitive'));
    expect(numbering.print).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('contract-print-confirm'));
    await waitFor(() => expect(numbering.print).toHaveBeenCalledWith(false));
  });

  it('el borrador imprime con preview:true sin confirmar', () => {
    const numbering = makeNumbering();
    render(<ContractNumberPanel numbering={numbering} />);
    fireEvent.click(screen.getByTestId('contract-print-preview'));
    expect(numbering.print).toHaveBeenCalledWith(true);
  });

  it('con numero ya impreso muestra el correlativo y el boton pasa a «Reimpresión» sin confirmar', () => {
    const numbering = makeNumbering({ entry });
    render(<ContractNumberPanel numbering={numbering} />);
    expect(screen.getByTestId('contract-number-value')).toHaveTextContent('LIM-000007');
    const btn = screen.getByTestId('contract-print-definitive');
    expect(btn).toHaveTextContent('Reimpresión');
    fireEvent.click(btn);
    expect(numbering.print).toHaveBeenCalledWith(false);
  });

  it('anular exige motivo de al menos 5 caracteres y confirma con el motivo', async () => {
    const numbering = makeNumbering({ entry });
    render(<ContractNumberPanel numbering={numbering} />);
    fireEvent.click(screen.getByTestId('contract-void-btn'));
    const confirm = screen.getByTestId('contract-void-confirm');
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId('contract-void-reason'), { target: { value: 'abc' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByTestId('contract-void-reason'), { target: { value: 'hoja dañada' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(numbering.voidNumber).toHaveBeenCalledWith('hoja dañada'));
  });

  it('sin RENTAL.FORMALIZE_CONTRACT no se ofrece anular', () => {
    mockCan.mockImplementation((module: string, action: string) => !(module === 'RENTAL' && action === 'FORMALIZE_CONTRACT'));
    render(<ContractNumberPanel numbering={makeNumbering({ entry })} />);
    expect(screen.queryByTestId('contract-void-btn')).not.toBeInTheDocument();
  });

  it('un numero anulado muestra el motivo y bloquea la impresion definitiva y la anulacion', () => {
    const voided = { ...entry, isVoided: true, voidReason: 'hoja dañada' };
    render(<ContractNumberPanel numbering={makeNumbering({ entry: voided })} />);
    expect(screen.getByTestId('contract-void-info')).toHaveTextContent('hoja dañada');
    expect(screen.getByTestId('contract-print-definitive')).toBeDisabled();
    expect(screen.queryByTestId('contract-void-btn')).not.toBeInTheDocument();
  });

  it('muestra el error traducido', () => {
    render(<ContractNumberPanel numbering={makeNumbering({ error: 'El alquiler aún no tiene un contrato formalizado para imprimir.' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/aún no tiene un contrato formalizado/);
  });
});
