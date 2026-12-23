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

const KIT_LABELS = ['Botiquín', 'Extintor', 'Gata', 'Triángulo', 'Cable de batería', 'Llaves de uso (10, 11 y 12)', 'Llave de ruedas', 'Repuesto', 'Soga'];

/** Marca cada elemento del kit del FIVI; `missing` lista los que se marcan en NO. */
function markFiviKit(missing: string[] = []) {
  for (const label of KIT_LABELS) {
    fireEvent.click(screen.getByLabelText(`${label}: ${missing.includes(label) ? 'NO' : 'SI'}`));
  }
}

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
  it('toma de Flota el máximo de líneas (sin 16 fijo) y el precio de lavado, y no envía combustible si no se elige', async () => {
    vi.spyOn(fleetClient, 'getVehicle').mockResolvedValue({
      id: 'veh-123',
      fuelMaxLines: 10,
      washPrice: 25,
    } as unknown as Awaited<ReturnType<typeof fleetClient.getVehicle>>);
    const record = vi.spyOn(fleetClient, 'recordVehicleOperationalFormat').mockResolvedValue({
      id: 'rec-1',
      formatType: 'FORMATO_01_FIVI',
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
        defaultFormat="FORMATO_01_FIVI"
      />,
    );

    const select = (await screen.findByLabelText(/Nivel de Combustible \(Líneas 0 - 10\)/i)) as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(['', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    expect(values).not.toContain('16');
    expect(select.value).toBe('');

    vi.spyOn(fleetClient, 'requestPhotoUploadSession').mockResolvedValue({
      uploadUrl: 'https://gcs.test/upload',
      objectUrl: 'https://storage.test/foto.jpg',
    } as Awaited<ReturnType<typeof fleetClient.requestPhotoUploadSession>>);
    vi.spyOn(fleetClient, 'uploadPhotoToGcs').mockResolvedValue(undefined);
    fireEvent.change(screen.getByLabelText(/Responsable \/ Verificador/i), { target: { value: 'Juan Inspector' } });
    fireEvent.change(screen.getByLabelText(/Foto del odómetro/i), { target: { files: [new File(['x'], 'odo.jpg', { type: 'image/jpeg' })] } });
    fireEvent.change(screen.getByLabelText(/Foto del nivel de combustible/i), { target: { files: [new File(['x'], 'fuel.jpg', { type: 'image/jpeg' })] } });
    markFiviKit();
    fireEvent.click(screen.getByRole('button', { name: /Guardar Formato/i }));
    await waitFor(() => expect(record).toHaveBeenCalled());
    const body = record.mock.calls[0][2] as { fuelLevelLines?: number; data?: Record<string, unknown> };
    expect(body.data?.odometerPhotoUrl).toBe('https://storage.test/foto.jpg');
    expect(body.data?.fuelPhotoUrl).toBe('https://storage.test/foto.jpg');
    expect(body.fuelLevelLines).toBeUndefined();
  });

  it('FIVI: sin foto de odómetro y de combustible no se guarda y muestra el aviso', async () => {
    vi.spyOn(fleetClient, 'getVehicle').mockResolvedValue({ id: 'veh-123', fuelMaxLines: 10 } as unknown as Awaited<ReturnType<typeof fleetClient.getVehicle>>);
    const record = vi.spyOn(fleetClient, 'recordVehicleOperationalFormat').mockResolvedValue({ id: 'rec-1', formatType: 'FORMATO_01_FIVI' });
    render(
      <VehicleOperationalModal isOpen={true} onClose={onClose} onSuccess={onSuccess} vehicleId="veh-123" vehiclePlate="ABC-123" companyId="comp-1" branchId="branch-1" defaultFormat="FORMATO_01_FIVI" />,
    );
    fireEvent.change(await screen.findByLabelText(/Responsable \/ Verificador/i), { target: { value: 'Juan Inspector' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Formato/i }));
    expect(await screen.findByText(/son obligatorias la foto del odómetro y la foto del nivel de combustible/i)).toBeInTheDocument();
    expect(record).not.toHaveBeenCalled();
  });

  it('FIVI: el kit de emergencia no viene marcado y no se guarda hasta marcar cada elemento', async () => {
    vi.spyOn(fleetClient, 'getVehicle').mockResolvedValue({ id: 'veh-123', fuelMaxLines: 10 } as unknown as Awaited<ReturnType<typeof fleetClient.getVehicle>>);
    const record = vi.spyOn(fleetClient, 'recordVehicleOperationalFormat').mockResolvedValue({ id: 'rec-1', formatType: 'FORMATO_01_FIVI' });
    vi.spyOn(fleetClient, 'requestPhotoUploadSession').mockResolvedValue({ uploadUrl: 'https://gcs.test/upload', objectUrl: 'https://storage.test/foto.jpg' } as Awaited<ReturnType<typeof fleetClient.requestPhotoUploadSession>>);
    vi.spyOn(fleetClient, 'uploadPhotoToGcs').mockResolvedValue(undefined);
    render(
      <VehicleOperationalModal isOpen={true} onClose={onClose} onSuccess={onSuccess} vehicleId="veh-123" vehiclePlate="ABC-123" companyId="comp-1" branchId="branch-1" defaultFormat="FORMATO_01_FIVI" />,
    );
    for (const label of KIT_LABELS) {
      expect(await screen.findByLabelText(`${label}: SI`)).not.toBeChecked();
      expect(screen.getByLabelText(`${label}: NO`)).not.toBeChecked();
    }
    fireEvent.change(screen.getByLabelText(/Responsable \/ Verificador/i), { target: { value: 'Juan Inspector' } });
    fireEvent.change(screen.getByLabelText(/Foto del odómetro/i), { target: { files: [new File(['x'], 'odo.jpg', { type: 'image/jpeg' })] } });
    fireEvent.change(screen.getByLabelText(/Foto del nivel de combustible/i), { target: { files: [new File(['x'], 'fuel.jpg', { type: 'image/jpeg' })] } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar Formato/i }));
    expect(await screen.findByText(/marca cada elemento del kit de emergencia como SI o NO/i)).toBeInTheDocument();
    expect(record).not.toHaveBeenCalled();
  });

  it('FIVI: guarda el kit marcado y suma los elementos en NO a las fallas a reportar', async () => {
    vi.spyOn(fleetClient, 'getVehicle').mockResolvedValue({ id: 'veh-123', fuelMaxLines: 10 } as unknown as Awaited<ReturnType<typeof fleetClient.getVehicle>>);
    const record = vi.spyOn(fleetClient, 'recordVehicleOperationalFormat').mockResolvedValue({ id: 'rec-1', formatType: 'FORMATO_01_FIVI' });
    vi.spyOn(fleetClient, 'requestPhotoUploadSession').mockResolvedValue({ uploadUrl: 'https://gcs.test/upload', objectUrl: 'https://storage.test/foto.jpg' } as Awaited<ReturnType<typeof fleetClient.requestPhotoUploadSession>>);
    vi.spyOn(fleetClient, 'uploadPhotoToGcs').mockResolvedValue(undefined);
    render(
      <VehicleOperationalModal isOpen={true} onClose={onClose} onSuccess={onSuccess} vehicleId="veh-123" vehiclePlate="ABC-123" companyId="comp-1" branchId="branch-1" defaultFormat="FORMATO_01_FIVI" />,
    );
    fireEvent.change(await screen.findByLabelText(/Responsable \/ Verificador/i), { target: { value: 'Juan Inspector' } });
    fireEvent.change(screen.getByLabelText(/Foto del odómetro/i), { target: { files: [new File(['x'], 'odo.jpg', { type: 'image/jpeg' })] } });
    fireEvent.change(screen.getByLabelText(/Foto del nivel de combustible/i), { target: { files: [new File(['x'], 'fuel.jpg', { type: 'image/jpeg' })] } });
    fireEvent.change(screen.getByPlaceholderText(/Detalles interdiarios observados/i), { target: { value: 'Ruido en la suspensión' } });
    markFiviKit(['Gata', 'Soga']);
    fireEvent.click(screen.getByRole('button', { name: /Guardar Formato/i }));
    await waitFor(() => expect(record).toHaveBeenCalled());
    const body = record.mock.calls[0][2] as { data?: Record<string, unknown> };
    expect(body.data).toMatchObject({ botiquin: 'SI', extintor: 'SI', gata: 'NO', triangulo: 'SI', cableBateria: 'SI', llavesBasicas: 'SI', llaveRueda: 'SI', llantaRepuesto: 'SI', soga: 'NO' });
    expect(body.data?.fallasReportar).toBe('Ruido en la suspensión. Kit incompleto: gata, soga');
  });

  it('sin máximo de líneas en la ficha usa la escala estándar de 16 y lo avisa', async () => {
    vi.spyOn(fleetClient, 'getVehicle').mockResolvedValue({ id: 'veh-123' } as unknown as Awaited<ReturnType<typeof fleetClient.getVehicle>>);
    render(
      <VehicleOperationalModal isOpen={true} onClose={onClose} onSuccess={onSuccess} vehicleId="veh-123" vehiclePlate="ABC-123" companyId="comp-1" branchId="branch-1" defaultFormat="FORMATO_01_FIVI" />,
    );
    const select = await screen.findByLabelText(/Nivel de Combustible \(Líneas 0 - 16\)/i);
    expect(select).not.toBeDisabled();
    expect(screen.getByRole('option', { name: /16 \/ 16 \(Tanque lleno\)/ })).toBeInTheDocument();
    expect(screen.getByText(/no tiene el máximo de líneas; se usa la escala estándar de 16/i)).toBeInTheDocument();
  });

  it('el costo del formato de limpieza parte del precio de lavado del vehículo', async () => {
    vi.spyOn(fleetClient, 'getVehicle').mockResolvedValue({
      id: 'veh-123',
      fuelMaxLines: 10,
      washPrice: 25,
    } as unknown as Awaited<ReturnType<typeof fleetClient.getVehicle>>);

    render(
      <VehicleOperationalModal
        isOpen={true}
        onClose={onClose}
        onSuccess={onSuccess}
        vehicleId="veh-123"
        vehiclePlate="ABC-123"
        companyId="comp-1"
        branchId="branch-1"
        defaultFormat="FORMATO_07_RLV"
      />,
    );

    await screen.findByLabelText(/Nivel de Combustible \(Líneas 0 - 10\)/i);
    await waitFor(() => {
      expect(screen.getByDisplayValue('25')).toBeInTheDocument();
    });
  });
});
