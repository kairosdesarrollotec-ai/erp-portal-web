import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PrintReservationContractButton } from './PrintReservationContractButton';

const fetchDocumentMock = vi.fn();

vi.mock('./reservations-client', () => ({
  fetchReservationContractDocument: (...args: unknown[]) => fetchDocumentMock(...args),
  describeReservationContractDocumentError: () => ({ message: 'error', retryable: true }),
}));

const createObjectURL = vi.fn(() => 'blob:contrato-1');
const revokeObjectURL = vi.fn();

function renderButton() {
  return render(
    <PrintReservationContractButton
      reservationId="res-123"
      companyId="c1"
      branchId="b1"
      getIdToken={async () => 'tk'}
    />,
  );
}

describe('PrintReservationContractButton', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fetchDocumentMock.mockReset();
    fetchDocumentMock.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }));
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('al abrir el contrato no libera el blob de inmediato', async () => {
    const fakeWindow = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(fakeWindow as unknown as Window);
    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir contrato de reserva' }));
    await waitFor(() => expect(fakeWindow.location.href).toBe('blob:contrato-1'));
    vi.advanceTimersByTime(10 * 60_000);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60 * 60_000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:contrato-1');
  });

  it('el botón Descargar contrato descarga el PDF con el nombre esperado', async () => {
    let clicked: { download: string; href: string } | null = null;
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked = { download: this.download, href: this.getAttribute('href') ?? '' };
    });
    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Descargar contrato' }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    expect(clicked).toEqual({ download: 'contrato-reserva-res-123.pdf', href: 'blob:contrato-1' });
    expect(revokeObjectURL).not.toHaveBeenCalled();
  });
});
