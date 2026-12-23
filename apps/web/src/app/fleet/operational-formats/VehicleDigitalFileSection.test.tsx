import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VehicleDigitalFileSection } from './VehicleDigitalFileSection';
import * as fleetClient from '../fleet-client';

vi.mock('../fleet-client', () => ({
  listVehicleOperationalRecords: vi.fn(),
  listVehicleOperationalReminders: vi.fn(),
  recordVehicleOperationalFormat: vi.fn(),
  subsanateOperationalObservation: vi.fn(),
  requestPhotoUploadSession: vi.fn().mockResolvedValue({ uploadUrl: 'https://gcs.test/upload', objectUrl: 'https://storage.test/foto.jpg' }),
  uploadPhotoToGcs: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../providers/firebase', () => ({
  getFirebaseAuth: vi.fn(() => ({
    currentUser: {
      getIdToken: vi.fn().mockResolvedValue('fake-token'),
    },
  })),
}));

describe('VehicleDigitalFileSection (C4: Ficha Digital por Vehículo)', () => {
  const vehicleId = 'veh-1';
  const vehiclePlate = 'ABC-123';
  const companyId = 'comp-1';
  const branchId = 'branch-1';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra la lista de registros operativos guardados con odómetro, combustible y formato', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        {
          id: 'rec-1',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_05_RIO',
          processType: null,
          processId: null,
          odometerKm: 34500,
          fuelLevelLines: 12,
          data: { descripcion: 'Fuga ligera de refrigerante en manguera superior' },
          observations: 'Se recomienda cambio de abrazadera',
          performedBy: 'Carlos Mecánico',
          performedAt: '2026-10-23T10:00:00Z',
          createdAt: '2026-10-23T10:00:00Z',
        },
        {
          id: 'rec-2',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_07_RLV',
          processType: null,
          processId: null,
          odometerKm: 34100,
          fuelLevelLines: 8,
          data: { tipoLimpieza: 'Completa', costo: 35 },
          observations: 'Lavado completo y aspirado de salón',
          performedBy: 'Lavador Juan',
          performedAt: '2026-10-22T15:00:00Z',
          createdAt: '2026-10-22T15:00:00Z',
        },
      ],
      total: 2,
    });

    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({
      items: [],
      total: 0,
    });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
        fuelMaxLines={16}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('operational-records-table')).toBeInTheDocument();
    });

    expect(screen.getByText(/Registro de Incidencias y Observaciones \(RIO\)/)).toBeInTheDocument();
    expect(screen.getByText('Carlos Mecánico')).toBeInTheDocument();
    expect(screen.getByText('34500 km')).toBeInTheDocument();
    expect(screen.getByText('12/16 líneas')).toBeInTheDocument();
    expect(screen.getByText('Se recomienda cambio de abrazadera')).toBeInTheDocument();

    expect(screen.getByText(/Registro de Limpieza Vehicular \(RLV\)/)).toBeInTheDocument();
    expect(screen.getByText('Lavador Juan')).toBeInTheDocument();
    expect(screen.getByText('Lavado completo y aspirado de salón')).toBeInTheDocument();
  });

  it('permite filtrar registros por tipo de formato operativo', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        {
          id: 'rec-rio',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_05_RIO',
          processType: null,
          processId: null,
          odometerKm: 20000,
          fuelLevelLines: 8,
          data: {},
          observations: 'Observación RIO',
          performedBy: 'Mecánico',
          performedAt: '2026-10-23T10:00:00Z',
          createdAt: '2026-10-23T10:00:00Z',
        },
        {
          id: 'rec-rlv',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_07_RLV',
          processType: null,
          processId: null,
          odometerKm: 20000,
          fuelLevelLines: 8,
          data: {},
          observations: 'Lavado básico',
          performedBy: 'Lavador',
          performedAt: '2026-10-22T10:00:00Z',
          createdAt: '2026-10-22T10:00:00Z',
        },
      ],
      total: 2,
    });

    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({
      items: [],
      total: 0,
    });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('operational-record-row-rec-rio')).toBeInTheDocument();
      expect(screen.getByTestId('operational-record-row-rec-rlv')).toBeInTheDocument();
    });

    const select = screen.getByTestId('filter-format-select');
    fireEvent.change(select, { target: { value: 'FORMATO_05_RIO' } });

    expect(screen.getByTestId('operational-record-row-rec-rio')).toBeInTheDocument();
    expect(screen.queryByTestId('operational-record-row-rec-rlv')).not.toBeInTheDocument();
  });

  it('RLV y Mantenimiento sin observaciones muestran el dato real de data en vez de "-"', async () => {
    const base = { vehicleId: 'veh-1', processType: null, processId: null, odometerKm: null, fuelLevelLines: null, observations: null, performedBy: 'Op', performedAt: '2026-10-22T10:00:00Z', createdAt: '2026-10-22T10:00:00Z' };
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        { ...base, id: 'rec-rlv', formatType: 'FORMATO_07_RLV', data: { tipoLimpieza: 'COMPLETA', costo: 25 } },
        { ...base, id: 'rec-man', formatType: 'FORMATO_09_MANTENIMIENTO', data: { tipoMantenimiento: 'PREVENTIVO', nombreTaller: 'Taller Sur', costoTotal: 300 } },
      ],
      total: 2,
    } as never);
    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({ items: [], total: 0 });
    render(<VehicleDigitalFileSection vehicleId={vehicleId} vehiclePlate={vehiclePlate} companyId={companyId} branchId={branchId} idToken="token-1" canRegister={true} />);
    expect(await screen.findByText('COMPLETA · S/ 25.00')).toBeInTheDocument();
    expect(screen.getByText('PREVENTIVO · Taller Sur · S/ 300.00')).toBeInTheDocument();
  });

  it('muestra aviso destacado si existen recordatorios in-app pendientes o vencidos (FIVI o FITVM)', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [],
      total: 0,
    });

    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({
      items: [
        {
          id: 'rem-1',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_01_FIVI',
          dueDate: '2026-10-24T00:00:00Z',
          status: 'PENDING',
          createdAt: '2026-10-20T00:00:00Z',
        },
        {
          id: 'rem-2',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_03_FITVM',
          dueDate: '2026-10-20T00:00:00Z',
          status: 'OVERDUE',
          createdAt: '2026-10-20T00:00:00Z',
        },
      ],
      total: 2,
    });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('vehicle-active-reminders')).toBeInTheDocument();
    });

    expect(screen.getByText('PENDIENTE')).toBeInTheDocument();
    expect(screen.getByText('VENCIDO')).toBeInTheDocument();
    expect(screen.getByTestId('btn-resolve-reminder')).toBeInTheDocument();
  });

  it('W8: tras registrar el FIVI refresca los recordatorios y baja de 2 pendientes a 1 (manteniendo el FITVM pendiente)', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords)
      .mockResolvedValueOnce({ items: [], total: 0 })
      .mockResolvedValueOnce({
        items: [
          {
            id: 'rec-fivi-1',
            vehicleId: 'veh-1',
            formatType: 'FORMATO_01_FIVI',
            processType: null,
            processId: null,
            odometerKm: 35000,
            fuelLevelLines: 16,
            data: {},
            observations: null,
            performedBy: 'Operador QA',
            performedAt: '2026-12-07T14:00:00Z',
            createdAt: '2026-12-07T14:00:00Z',
          },
        ],
        total: 1,
      });

    vi.mocked(fleetClient.listVehicleOperationalReminders)
      .mockResolvedValueOnce({
        items: [
          {
            id: 'rem-fivi',
            vehicleId: 'veh-1',
            formatType: 'FORMATO_01_FIVI',
            dueDate: '2026-12-07T00:00:00Z',
            status: 'PENDING',
            createdAt: '2026-12-05T00:00:00Z',
          },
          {
            id: 'rem-fitvm',
            vehicleId: 'veh-1',
            formatType: 'FORMATO_03_FITVM',
            dueDate: '2026-12-01T00:00:00Z',
            status: 'OVERDUE',
            createdAt: '2026-11-01T00:00:00Z',
          },
        ],
        total: 2,
      })
      .mockResolvedValueOnce({
        items: [
          {
            id: 'rem-fivi',
            vehicleId: 'veh-1',
            formatType: 'FORMATO_01_FIVI',
            dueDate: '2026-12-07T00:00:00Z',
            status: 'COMPLETED',
            createdAt: '2026-12-05T00:00:00Z',
          },
          {
            id: 'rem-fitvm',
            vehicleId: 'veh-1',
            formatType: 'FORMATO_03_FITVM',
            dueDate: '2026-12-01T00:00:00Z',
            status: 'OVERDUE',
            createdAt: '2026-11-01T00:00:00Z',
          },
        ],
        total: 2,
      });

    vi.mocked(fleetClient.recordVehicleOperationalFormat).mockResolvedValue({
      id: 'rec-fivi-1',
      vehicleId: 'veh-1',
      formatType: 'FORMATO_01_FIVI',
    });

    const onRecordsChanged = vi.fn();
    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
        onRecordsChanged={onRecordsChanged}
      />,
    );

    const alertBox = await screen.findByTestId('vehicle-active-reminders');
    expect(alertBox).toHaveTextContent('Esta unidad tiene 2 inspección(es) pendiente(s) o vencida(s).');

    fireEvent.click(screen.getByTestId('btn-resolve-reminder'));
    fireEvent.change(screen.getByLabelText(/Responsable \/ Verificador/i), {
      target: { value: 'Operador QA' },
    });
    fireEvent.change(screen.getByLabelText(/Foto del odómetro/i), { target: { files: [new File(['x'], 'odo.jpg', { type: 'image/jpeg' })] } });
    fireEvent.change(screen.getByLabelText(/Foto del nivel de combustible/i), { target: { files: [new File(['x'], 'fuel.jpg', { type: 'image/jpeg' })] } });
    for (const label of ['Botiquín', 'Extintor', 'Gata', 'Triángulo', 'Cable de batería', 'Llaves de uso (10, 11 y 12)', 'Llave de ruedas', 'Repuesto', 'Soga']) {
      fireEvent.click(screen.getByLabelText(`${label}: SI`));
    }
    fireEvent.click(screen.getByText('Guardar Formato'));

    await waitFor(() => expect(fleetClient.listVehicleOperationalReminders).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByTestId('vehicle-active-reminders')).toHaveTextContent(
        'Esta unidad tiene 1 inspección(es) pendiente(s) o vencida(s).',
      ),
    );
    expect(screen.getByTestId('vehicle-active-reminders')).toHaveTextContent(/FITVM/);
    expect(screen.getByTestId('vehicle-active-reminders')).not.toHaveTextContent(/FIVI/);
    expect(onRecordsChanged).toHaveBeenCalledTimes(1);
  });

  it('permite registrar un nuevo formato operativo (Formato 05 RIO) y lo envía al API', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [],
      total: 0,
    });
    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({
      items: [],
      total: 0,
    });
    vi.mocked(fleetClient.recordVehicleOperationalFormat).mockResolvedValue({
      id: 'new-rec-id',
      vehicleId: 'veh-1',
      formatType: 'FORMATO_05_RIO',
    });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('empty-operational-records')).toBeInTheDocument();
    });

    // Clic en registrar formato
    const openBtn = screen.getByTestId('btn-register-operational-format');
    fireEvent.click(openBtn);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Registrar Formato Operativo — ABC-123/)).toBeInTheDocument();

    // Completamos el formulario
    fireEvent.change(screen.getByLabelText(/Responsable \/ Verificador/i), {
      target: { value: 'Cecilia Chumpitaz' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Detalle de la falla, ruido o daño/i), {
      target: { value: 'Espejo retrovisor izquierdo ligeramente suelto' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Sugerencia de reparación/i), {
      target: { value: 'Ajuste de pernos de base' },
    });

    // Guardar
    fireEvent.click(screen.getByText('Guardar Formato'));

    await waitFor(() => {
      expect(fleetClient.recordVehicleOperationalFormat).toHaveBeenCalledWith(
        'token-1',
        'veh-1',
        expect.objectContaining({
          companyId: 'comp-1',
          branchId: 'branch-1',
          formatType: 'FORMATO_05_RIO',
          performedBy: 'Cecilia Chumpitaz',
          data: expect.objectContaining({
            descripcion: 'Espejo retrovisor izquierdo ligeramente suelto',
            sugerencia: 'Ajuste de pernos de base',
          }),
        }),
        expect.stringContaining('op-format-veh-1-FORMATO_05_RIO'),
      );
    });
  });

  it('muestra botón Subsanar y abre modal para subsanar observación cuando canSubsanate es true', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        {
          id: 'rec-rio-pend',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_05_RIO',
          processType: null,
          processId: null,
          odometerKm: 34500,
          fuelLevelLines: 12,
          data: { descripcion: 'Parachoques flojo' },
          observations: 'Perno roto',
          observationStatus: 'PENDIENTE',
          performedBy: 'Carlos Mecánico',
          performedAt: '2026-10-23T10:00:00Z',
          createdAt: '2026-10-23T10:00:00Z',
        },
      ],
      total: 1,
    });
    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({ items: [], total: 0 });
    vi.mocked(fleetClient.subsanateOperationalObservation).mockResolvedValue({ id: 'rec-rio-pend' });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
        canSubsanate={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('observation-status-badge-rec-rio-pend')).toHaveTextContent('PENDIENTE');
      expect(screen.getByTestId('subsanate-btn-rec-rio-pend')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('subsanate-btn-rec-rio-pend'));

    expect(screen.getByText('Subsanar Observación — Formato 05 (RIO)')).toBeInTheDocument();
    expect(screen.getAllByText(/Perno roto/)).toHaveLength(2);

    fireEvent.change(screen.getByTestId('subsanacion-action-input'), {
      target: { value: 'Se reemplazó el perno roto en taller' },
    });

    fireEvent.click(screen.getByTestId('confirm-subsanate-btn'));

    await waitFor(() => {
      expect(fleetClient.subsanateOperationalObservation).toHaveBeenCalledWith(
        'token-1',
        'rec-rio-pend',
        expect.objectContaining({
          companyId,
          branchId,
          subsanacionAction: 'Se reemplazó el perno roto en taller',
        }),
      );
    });
  });

  it('permite abrir el detalle de cualquier registro del historial (bug 2.25)', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        {
          id: 'rec-rio-det',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_05_RIO',
          processType: null,
          processId: null,
          odometerKm: 34500,
          fuelLevelLines: 12,
          data: { descripcion: 'La puerta posterior no cierra bien', zona: 'Exteriores' },
          observations: 'Puerta posterior floja',
          observationStatus: 'PENDIENTE',
          performedBy: 'Carlos Mecánico',
          performedAt: '2026-10-23T10:00:00Z',
          createdAt: '2026-10-23T10:00:00Z',
        },
      ],
      total: 1,
    });
    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({ items: [], total: 0 });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
      />,
    );

    const button = await screen.findByTestId('view-detail-btn-rec-rio-det');
    fireEvent.click(button);

    const detail = screen.getByTestId('operational-record-detail');
    expect(detail).toHaveTextContent('Puerta posterior floja');
    expect(detail).toHaveTextContent('La puerta posterior no cierra bien');
    expect(detail).toHaveTextContent('Exteriores');

    fireEvent.click(screen.getByLabelText('Cerrar detalle'));
    expect(screen.queryByTestId('operational-record-detail')).not.toBeInTheDocument();
  });

  it('no muestra el botón Subsanar si canSubsanate es false', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        {
          id: 'rec-rio-pend2',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_05_RIO',
          processType: null,
          processId: null,
          odometerKm: 34500,
          fuelLevelLines: 12,
          data: {},
          observations: 'Rayón profundo',
          observationStatus: 'PENDIENTE',
          performedBy: 'Carlos Mecánico',
          performedAt: '2026-10-23T10:00:00Z',
          createdAt: '2026-10-23T10:00:00Z',
        },
      ],
      total: 1,
    });
    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({ items: [], total: 0 });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
        canSubsanate={false}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('observation-status-badge-rec-rio-pend2')).toHaveTextContent('PENDIENTE');
    });

    expect(screen.queryByTestId('subsanate-btn-rec-rio-pend2')).not.toBeInTheDocument();
  });

  it('muestra badge SUBSANADA y texto de la subsanación cuando ya fue subsanada', async () => {
    vi.mocked(fleetClient.listVehicleOperationalRecords).mockResolvedValue({
      items: [
        {
          id: 'rec-rio-subs',
          vehicleId: 'veh-1',
          formatType: 'FORMATO_05_RIO',
          processType: null,
          processId: null,
          odometerKm: 34500,
          fuelLevelLines: 12,
          data: {},
          observations: 'Falla eléctrica',
          observationStatus: 'SUBSANADA',
          subsanacionAction: 'Cambio de fusible principal',
          subsanatedBy: 'uid-admin',
          subsanatedByName: 'Carlos Administrador',
          subsanatedAt: '2026-10-24T15:30:00Z',
          performedBy: 'Carlos Mecánico',
          performedAt: '2026-10-23T10:00:00Z',
          createdAt: '2026-10-23T10:00:00Z',
        },
      ],
      total: 1,
    });
    vi.mocked(fleetClient.listVehicleOperationalReminders).mockResolvedValue({ items: [], total: 0 });

    render(
      <VehicleDigitalFileSection
        vehicleId={vehicleId}
        vehiclePlate={vehiclePlate}
        companyId={companyId}
        branchId={branchId}
        idToken="token-1"
        canRegister={true}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('observation-status-badge-rec-rio-subs')).toHaveTextContent('SUBSANADA');
      expect(screen.getByTitle(/Cambio de fusible principal/)).toBeInTheDocument();
      expect(screen.getByTestId('subsanated-by-rec-rio-subs')).toHaveTextContent('Por: Carlos Administrador · 24/10/2026 10:30');
    });
  });
});
