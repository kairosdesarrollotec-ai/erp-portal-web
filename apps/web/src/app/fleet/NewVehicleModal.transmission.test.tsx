import type { ComponentProps } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NewVehicleModal } from './NewVehicleModal';
import type { FleetVehicle } from './fleet-client';

function renderModal(props: Partial<ComponentProps<typeof NewVehicleModal>> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(true);
  render(
    <NewVehicleModal
      isOpen
      onClose={vi.fn()}
      onSubmit={onSubmit}
      isSubmitting={false}
      errorMessage={null}
      onClearError={vi.fn()}
      {...props}
    />,
  );
  return onSubmit;
}

function fillCreateForm() {
  fireEvent.change(screen.getByPlaceholderText('ABC-123'), { target: { value: 'ABC-123' } });
  fireEvent.change(screen.getByPlaceholderText('Toyota, Hyundai, Nissan...'), { target: { value: 'Toyota' } });
  fireEvent.change(screen.getByPlaceholderText('Hilux, Tucson, Frontier...'), { target: { value: 'Yaris' } });
  fireEvent.change(screen.getByLabelText(/^Capacidad de pasajeros/), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText(/^Multa combustible por línea/), { target: { value: '35' } });
  fireEvent.change(screen.getByLabelText(/^Máximo de líneas del medidor/), { target: { value: '16' } });
}

describe('NewVehicleModal — transmisión (Fiorella 18-dic-2026)', () => {
  it('al registrar un vehículo nuevo la transmisión es obligatoria', async () => {
    const onSubmit = renderModal();
    fillCreateForm();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    expect(await screen.findByText('Indique si el vehículo es mecánico o automático (transmisión).')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('con la transmisión elegida la envía en el alta', async () => {
    const onSubmit = renderModal();
    fillCreateForm();
    fireEvent.change(screen.getByTestId('vehicle-transmission-select'), { target: { value: 'MANUAL' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar Vehículo' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ transmission: 'MANUAL' }));
  });

  it('al editar un vehículo existente sin transmisión es opcional y no se envía', async () => {
    const vehicle = {
      id: 'veh-1',
      plate: 'ABC-123',
      brand: 'Toyota',
      model: 'Yaris',
      status: 'AVAILABLE',
      passengerCapacity: 5,
      fuelPenaltyPerLine: 35,
      fuelMaxLines: 16,
      transmission: null,
    } as unknown as FleetVehicle;
    const onSubmit = renderModal({ vehicle });

    expect(screen.getByTestId('vehicle-transmission-select')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('transmission');
  });

  it('al editar precarga la transmisión registrada', () => {
    const vehicle = {
      id: 'veh-1',
      plate: 'ABC-123',
      brand: 'Toyota',
      model: 'Yaris',
      status: 'AVAILABLE',
      passengerCapacity: 5,
      fuelPenaltyPerLine: 35,
      fuelMaxLines: 16,
      transmission: 'AUTOMATIC',
    } as unknown as FleetVehicle;
    renderModal({ vehicle });
    expect(screen.getByTestId('vehicle-transmission-select')).toHaveValue('AUTOMATIC');
  });
});
