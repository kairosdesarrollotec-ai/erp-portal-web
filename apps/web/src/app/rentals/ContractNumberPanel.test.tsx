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
    documentBusy: false,
    documentError: null,
    documentRetryable: false,
    documentUrl: null,
    print: vi.fn().mockResolvedValue(null),
    viewDocument: vi.fn().mockResolvedValue(true),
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

  it('un numero anulado muestra el motivo, permite emitir un nuevo numero y oculta la anulacion', async () => {
    const voided = { ...entry, isVoided: true, voidReason: 'hoja dañada' };
    const numbering = makeNumbering({ entry: voided });
    render(<ContractNumberPanel numbering={numbering} />);
    expect(screen.getByTestId('contract-void-info')).toHaveTextContent('hoja dañada');
    expect(screen.getByTestId('contract-voided-hint')).toHaveTextContent(/no tiene un número vigente/);
    expect(screen.getByTestId('contract-print-definitive')).toBeEnabled();
    expect(screen.getByTestId('contract-print-definitive')).toHaveTextContent('Emitir nuevo número');
    expect(screen.queryByTestId('contract-void-btn')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('contract-print-definitive'));
    fireEvent.click(screen.getByTestId('contract-print-confirm'));
    await waitFor(() => expect(numbering.print).toHaveBeenCalledWith(false));
  });

  it('anulado: no repite «ANULADO» junto al estado y oculta el enlace «Si el PDF no se abrió»', () => {
    const voided = { ...entry, isVoided: true, voidReason: 'hoja dañada' };
    render(<ContractNumberPanel numbering={makeNumbering({ entry: voided, documentUrl: 'https://example.test/c.pdf' })} />);
    expect(screen.getByTestId('contract-status-badge')).toHaveTextContent('Anulado');
    expect(screen.getByTestId('contract-number-panel')).not.toHaveTextContent('ANULADO');
    expect(screen.queryByTestId('contract-document-fallback')).not.toBeInTheDocument();
  });

  it('vigente: con documento generado muestra el enlace de respaldo', () => {
    render(<ContractNumberPanel numbering={makeNumbering({ entry, documentUrl: 'https://example.test/c.pdf' })} />);
    expect(screen.getByTestId('contract-document-fallback')).toBeInTheDocument();
  });

  it('muestra el error traducido', () => {
    render(<ContractNumberPanel numbering={makeNumbering({ error: 'El alquiler aún no tiene un contrato formalizado para imprimir.' })} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/aún no tiene un contrato formalizado/);
  });

  // ── WT1: estados por contractStatus, Ver documento, Imprimir -> abrir PDF y errores ──

  it('WT1: «Ver documento» abre el PDF sin llamar al comando de imprimir', () => {
    const numbering = makeNumbering({ entry });
    render(<ContractNumberPanel numbering={numbering} />);
    fireEvent.click(screen.getByTestId('contract-view-document'));
    expect(numbering.viewDocument).toHaveBeenCalledTimes(1);
    expect(numbering.print).not.toHaveBeenCalled();
  });

  it('WT1: «Imprimir contrato» ejecuta print(false) y luego abre el PDF cuando print tiene éxito', async () => {
    const numbering = makeNumbering({
      print: vi.fn().mockResolvedValue({
        printType: 'FIRST_PRINT',
        correlativeNumber: 'LIM-000008',
        printedAt: '2026-12-02T15:00:00Z',
      }),
    });
    render(<ContractNumberPanel numbering={numbering} />);
    fireEvent.click(screen.getByTestId('contract-print-definitive'));
    fireEvent.click(screen.getByTestId('contract-print-confirm'));

    await waitFor(() => expect(numbering.print).toHaveBeenCalledWith(false));
    await waitFor(() => expect(numbering.viewDocument).toHaveBeenCalledTimes(1));
  });

  it('WT1: muestra estados DRAFT, ISSUED (con contador y última impresión) y VOIDED (con motivo, fecha y botones deshabilitados)', () => {
    const { rerender } = render(
      <ContractNumberPanel
        numbering={makeNumbering()}
        metadata={{ contractStatus: 'DRAFT', contractNumber: 'CASA-000001', contractPrintCount: 0 }}
      />,
    );
    expect(screen.getByTestId('contract-status-badge')).toHaveTextContent('Borrador');
    expect(screen.getByTestId('contract-number-value')).toHaveTextContent('CASA-000001');
    expect(screen.getByTestId('contract-print-definitive')).toBeEnabled();

    rerender(
      <ContractNumberPanel
        numbering={makeNumbering()}
        metadata={{
          contractStatus: 'ISSUED',
          contractNumber: 'CASA-000001',
          contractPrintCount: 2,
          contractLastPrintedAt: '2026-12-02T14:30:00Z',
        }}
      />,
    );
    expect(screen.getByTestId('contract-status-badge')).toHaveTextContent('Emitido');
    expect(screen.getByTestId('contract-print-count')).toHaveTextContent('impreso 2 veces');
    expect(screen.getByTestId('contract-last-printed-at')).toHaveTextContent(/Última impresión:/);
    expect(screen.getByTestId('contract-print-definitive')).toHaveTextContent('Reimpresión');

    rerender(
      <ContractNumberPanel
        numbering={makeNumbering()}
        metadata={{
          contractStatus: 'VOIDED',
          contractNumber: 'CASA-000001',
          contractPrintCount: 1,
          contractVoidReason: 'Error en datos del titular',
          contractVoidedAt: '2026-12-02T15:00:00Z',
        }}
      />,
    );
    expect(screen.getByTestId('contract-status-badge')).toHaveTextContent('Anulado');
    expect(screen.getByTestId('contract-void-info')).toHaveTextContent('Error en datos del titular');
    expect(screen.getByTestId('contract-void-info')).toHaveTextContent(/Anulado el/);
    expect(screen.getByTestId('contract-print-definitive')).toBeEnabled();
    expect(screen.getByTestId('contract-print-definitive')).toHaveTextContent('Emitir nuevo número');
    expect(screen.getByTestId('contract-view-document')).toBeDisabled();
  });

  it('WT1: errores del documento (409/502) muestran alerta visible con botón Reintentar', () => {
    const numbering = makeNumbering({
      documentError: 'No pudimos obtener la plantilla de contrato desde almacenamiento.',
      documentRetryable: true,
    });
    render(<ContractNumberPanel numbering={numbering} />);
    expect(screen.getByTestId('contract-document-error')).toHaveTextContent(/almacenamiento/);
    fireEvent.click(screen.getByTestId('contract-document-retry'));
    expect(numbering.viewDocument).toHaveBeenCalledTimes(1);
  });
});
