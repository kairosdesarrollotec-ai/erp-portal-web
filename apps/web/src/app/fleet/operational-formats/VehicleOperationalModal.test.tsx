import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VehicleOperationalModal } from './VehicleOperationalModal';
import * as fleetClient from '../fleet-client';

vi.mock('../../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: {
      email: 'operador@veloxrent.pe',
      getIdToken: vi.fn().mockResolvedValue('mock-token'),
    },
  }),
}));

describe('VehicleOperationalModal (Defecto 2)', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('al registrar Formato 05 RIO no muestra selector de subsanado y envía la descripción en observations', async () => {
    vi.spyOn(fleetClient, 'recordVehicleOperationalFormat').mockResolvedValue({
      id: 'rec-rio-1',
      formatType: 'FORMATO_05_RIO',
    });

    render(
      <VehicleOperationalModal
        isOpen={true}
        onClose={onClose}
        onSuccess={onSuccess}
        vehicleId="veh-123"
        vehiclePlate="ABC-123"
        companyId="comp-1"
        branchId="branch-1"
        defaultFormat="FORMATO_05_RIO"
      />,
    );

    expect(screen.queryByLabelText(/¿Subsanado\?/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/Responsable \/ Verificador/i), {
      target: { value: 'Juan Inspector' },
    });
    fireEvent.change(
      screen.getByPlaceholderText(/Detalle de la falla, ruido o daño observado en el vehículo/i),
      {
        target: { value: 'Falla en frenos delanteros' },
      },
    );

    fireEvent.click(screen.getByRole('button', { name: /Guardar Formato/i }));

    await waitFor(() => {
      expect(fleetClient.recordVehicleOperationalFormat).toHaveBeenCalledWith(
        'mock-token',
        'veh-123',
        expect.objectContaining({
          formatType: 'FORMATO_05_RIO',
          performedBy: 'Juan Inspector',
          observations: 'Falla en frenos delanteros',
          data: expect.objectContaining({
            descripcion: 'Falla en frenos delanteros',
          }),
        }),
        expect.any(String),
      );
      expect(onSuccess).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('reinicia los campos del formulario al volver a abrir el modal (isOpen true)', () => {
    const { rerender } = render(
      <VehicleOperationalModal
        isOpen={true}
        onClose={onClose}
        onSuccess={onSuccess}
        vehicleId="veh-123"
        vehiclePlate="ABC-123"
        companyId="comp-1"
        branchId="branch-1"
        defaultFormat="FORMATO_05_RIO"
      />,
    );

    const input = screen.getByLabelText(/Responsable \/ Verificador/i);
    fireEvent.change(input, { target: { value: 'Juan Inspector' } });
    expect(input).toHaveValue('Juan Inspector');

    // Cerrar el modal
    rerender(
      <VehicleOperationalModal
        isOpen={false}
        onClose={onClose}
        onSuccess={onSuccess}
        vehicleId="veh-123"
        vehiclePlate="ABC-123"
        companyId="comp-1"
        branchId="branch-1"
        defaultFormat="FORMATO_05_RIO"
      />,
    );

    // Reabrir el modal
    rerender(
      <VehicleOperationalModal
        isOpen={true}
        onClose={onClose}
        onSuccess={onSuccess}
        vehicleId="veh-123"
        vehiclePlate="ABC-123"
        companyId="comp-1"
        branchId="branch-1"
        defaultFormat="FORMATO_05_RIO"
      />,
    );

    expect(screen.getByLabelText(/Responsable \/ Verificador/i)).toHaveValue('');
  });
});
