import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RentalsListScreen } from './RentalsListScreen';

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));
vi.mock('../shared/actors/useCanViewActors', () => ({ useCanViewActors: () => false }));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

const listRentalsMock = vi.fn();
vi.mock('./rentals-client', () => ({
  listRentals: (...args: unknown[]) => listRentalsMock(...args),
}));

const hours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const rental = (id: string, name: string, status: string, expectedEndAt: string) => ({
  id,
  status,
  customerName: name,
  customerDocNumber: '12345678',
  vehicleBrand: 'Toyota',
  vehicleModel: 'Hilux',
  vehiclePlate: 'D0Y-704',
  expectedEndAt,
  version: 1,
});

describe('RentalsListScreen - colores de urgencia', () => {
  beforeEach(() => listRentalsMock.mockReset());

  it('atrasado y proximo llevan etiqueta de texto; lejano, cerrado y cancelado no', async () => {
    listRentalsMock.mockResolvedValue([
      rental('r1', 'Cliente Atrasado', 'ACTIVE', hours(-2)),
      rental('r2', 'Cliente Proximo', 'ACTIVE', hours(6)),
      rental('r3', 'Cliente Lejano', 'ACTIVE', hours(100)),
      rental('r4', 'Cliente Cerrado', 'CLOSED', hours(-100)),
      rental('r5', 'Cliente Cancelado', 'CANCELLED', hours(-100)),
    ]);
    render(
      <MemoryRouter initialEntries={[{ pathname: '/alquileres', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } }]}>
        <Routes>
          <Route path="/alquileres" element={<RentalsListScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    const rowOf = async (name: string) => (await screen.findByText(name)).closest('tr') as HTMLElement;

    expect(within(await rowOf('Cliente Atrasado')).getByText('Atrasado')).toBeInTheDocument();
    expect(within(await rowOf('Cliente Proximo')).getByText('Próximo a vencer')).toBeInTheDocument();
    for (const name of ['Cliente Lejano', 'Cliente Cerrado', 'Cliente Cancelado']) {
      expect(within(await rowOf(name)).queryByTestId('urgency-badge')).not.toBeInTheDocument();
    }
  });
});
