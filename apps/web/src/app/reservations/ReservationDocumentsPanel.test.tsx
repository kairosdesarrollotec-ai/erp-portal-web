import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReservationDocumentsPanel } from './ReservationDocumentsPanel';
import type { ReservationDocumentRecord } from './reservations-client-types';

const base = { reservationId: 'res-1', createdAt: '2026-12-29T15:00:00.000Z' };

describe('ReservationDocumentsPanel', () => {
  it('no renderiza nada sin documentos', () => {
    const { container } = render(<ReservationDocumentsPanel documents={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra un enlace firmado que abre en pestaña nueva por cada documento', () => {
    const documents: ReservationDocumentRecord[] = [
      { ...base, id: 'd1', documentType: 'PAYMENT_VOUCHER', objectUrl: 'https://storage.googleapis.com/b/v.jpg', signedUrl: 'https://signed/v.jpg?sig=1' },
      { ...base, id: 'd2', documentType: 'VIDEO_360', objectUrl: 'https://storage.googleapis.com/b/v.mp4', signedUrl: 'https://signed/v.mp4?sig=2' },
    ];
    render(<ReservationDocumentsPanel documents={documents} />);
    const voucher = screen.getByRole('link', { name: 'Ver Comprobante de pago' });
    expect(voucher).toHaveAttribute('href', 'https://signed/v.jpg?sig=1');
    expect(voucher).toHaveAttribute('target', '_blank');
    expect(voucher).toHaveAttribute('rel', 'noreferrer noopener');
    expect(screen.getByRole('link', { name: 'Ver Video 360° del vehículo' })).toHaveAttribute('href', 'https://signed/v.mp4?sig=2');
  });

  it('sin signedUrl no expone el enlace crudo del bucket', () => {
    render(<ReservationDocumentsPanel documents={[{ ...base, id: 'd1', documentType: 'DNI_FRONT', objectUrl: 'https://storage.googleapis.com/b/x.jpg' }]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('(enlace no disponible)')).toBeInTheDocument();
  });
});
