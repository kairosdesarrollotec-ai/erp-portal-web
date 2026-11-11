import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ZoneComparator } from './ZoneComparator';
import type { RentalEvidenceResponse } from '../rentals/rentals-client';
import type { ReturnEvidenceResponse } from './returns-client';

describe('ZoneComparator (B4 / O-30)', () => {
  const deliveryMocks: RentalEvidenceResponse[] = [
    {
      id: 'del-1',
      rentalId: 'rent-1',
      type: 'PHOTO',
      zone: 'FRONTAL',
      objectUrl: 'https://storage.googleapis.com/test-bucket/rentals/rent-1/front-1.jpg',
      uploadedBy: 'user-1',
      uploadedAt: '2026-11-01T10:00:00Z',
    },
    {
      id: 'del-2',
      rentalId: 'rent-1',
      type: 'PHOTO',
      zone: 'FRONTAL',
      objectUrl: 'https://storage.googleapis.com/test-bucket/rentals/rent-1/front-2.jpg',
      uploadedBy: 'user-1',
      uploadedAt: '2026-11-01T10:05:00Z',
    },
  ];

  const returnMocks: ReturnEvidenceResponse[] = [
    {
      id: 'ret-1',
      returnId: 'ret-uuid-1',
      type: 'PHOTO',
      zone: 'FRONTAL',
      objectUrl: 'https://storage.googleapis.com/test-bucket/returns/ret-1/front-ret-1.jpg',
      createdAt: '2026-11-04T15:00:00Z',
    },
    {
      id: 'ret-2',
      returnId: 'ret-uuid-1',
      type: 'PHOTO',
      zone: 'FRONTAL',
      objectUrl: 'https://storage.googleapis.com/test-bucket/returns/ret-1/front-ret-2.jpg',
      createdAt: '2026-11-04T15:05:00Z',
    },
  ];

  it('muestra todas las fotos de la zona y permite alternar la miniatura activa', () => {
    render(<ZoneComparator zone="FRONTAL" delivery={deliveryMocks} returned={returnMocks} />);

    // Delivery caption shows photo count
    expect(screen.getByText(/Entrega \(2 fotos\)/)).toBeInTheDocument();
    expect(screen.getByText(/Devolución \(2 fotos\)/)).toBeInTheDocument();

    // Initial active photos
    const mainImages = screen.getAllByRole('img');
    const deliveryMain = mainImages.find((img) => img.getAttribute('src') === deliveryMocks[0].objectUrl);
    expect(deliveryMain).toBeInTheDocument();

    // Click second thumbnail of delivery
    const secondThumbBtn = screen.getByRole('button', { name: 'Ver foto 2 de entrega' });
    fireEvent.click(secondThumbBtn);

    // Active image updates
    expect(screen.getByText(/Foto 2 de 2/)).toBeInTheDocument();
  });

  it('muestra mensaje cuando no hay fotos para la zona', () => {
    render(<ZoneComparator zone="INTERIOR" delivery={[]} returned={[]} />);

    expect(screen.getByText('Sin foto de entrega para esta zona')).toBeInTheDocument();
    expect(screen.getByText('Sin foto de devolución para esta zona')).toBeInTheDocument();
  });
});
