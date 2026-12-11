import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RentalsListScreen } from './RentalsListScreen';

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));

const listRentalsMock = vi.fn();
const canViewActorsMock = vi.fn(() => false);

vi.mock('../shared/actors/useCanViewActors', () => ({ useCanViewActors: () => canViewActorsMock() }));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('./rentals-client', () => ({
  listRentals: (...args: unknown[]) => listRentalsMock(...args),
}));

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: '/alquileres', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } }]}
    >
      <Routes>
        <Route path="/alquileres" element={<RentalsListScreen />} />
        <Route path="/alquileres/:id/entrega-01" element={<div>etapa 1</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RentalsListScreen (ALQ-01)', () => {
  beforeEach(() => {
    listRentalsMock.mockReset();
    canViewActorsMock.mockReturnValue(false);
  });

  it('muestra la bandeja con etapa y boton continuar', async () => {
    listRentalsMock.mockResolvedValue([
      {
        id: 'rent-1',
        status: 'DRAFT',
        customerName: 'Maria Quispe',
        customerDocNumber: '12345678',
        vehicleBrand: 'Toyota',
        vehicleModel: 'Hilux',
        vehiclePlate: 'D0Y-704',
        version: 1,
      },
    ]);
    renderScreen();

    expect(await screen.findByText('Maria Quispe')).toBeInTheDocument();
    expect(screen.getByText('Borrador')).toBeInTheDocument();
    expect(screen.getByText('Continuar')).toBeInTheDocument();
  });

  it('muestra el estado vacio cuando no hay alquileres', async () => {
    listRentalsMock.mockResolvedValue([]);
    renderScreen();
    expect(await screen.findByText('Todavía no hay alquileres registrados.')).toBeInTheDocument();
  });

  it('no ofrece "Nuevo alquiler": todo alquiler nace de una Consulta', async () => {
    listRentalsMock.mockResolvedValue([]);
    renderScreen();
    await screen.findByText('Todavía no hay alquileres registrados.');
    expect(screen.queryByText(/nuevo alquiler/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /nuevo alquiler/i })).not.toBeInTheDocument();
  });
  describe('Registrado por (control de responsables)', () => {
    const row = {
      id: 'rent-9',
      status: 'DRAFT',
      customerName: 'Maria Quispe',
      customerDocNumber: '12345678',
      vehicleBrand: 'Toyota',
      vehicleModel: 'Hilux',
      vehiclePlate: 'D0Y-704',
      version: 1,
      createdAt: '2026-11-30T19:55:00Z',
      createdByName: 'Ana Pérez',
    };

    it('con AUDIT.VIEW_ACTORS muestra quién registró y a qué hora', async () => {
      canViewActorsMock.mockReturnValue(true);
      listRentalsMock.mockResolvedValue([row]);
      renderScreen();
      expect(await screen.findByText('Registrado por')).toBeInTheDocument();
      expect(screen.getByText('Ana Pérez')).toBeInTheDocument();
      expect(screen.getByText('30/11/2026 14:55')).toBeInTheDocument();
    });

    it('sin el permiso no muestra la columna ni el nombre', async () => {
      listRentalsMock.mockResolvedValue([row]);
      renderScreen();
      await screen.findByText('Maria Quispe');
      expect(screen.queryByText('Registrado por')).not.toBeInTheDocument();
      expect(screen.queryByText('Ana Pérez')).not.toBeInTheDocument();
    });
  });
});
