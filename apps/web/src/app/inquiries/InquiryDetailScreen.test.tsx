import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { InquiryDetailScreen } from './InquiryDetailScreen';
import { useLocation } from 'react-router-dom';
import { InquiryCommandError } from './inquiries-client';

// AppHeader monta GlobalSearch (react-query); estas pruebas no usan QueryClientProvider.
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));

// Hallazgo Russbel (ronda 2): "Cambiar vehiculo" reenviaba el navState
// original con una `version` congelada, que ya no coincidia con
// `inquiry.version` tras cotizar - CON-03 quedaba bloqueada con el aviso
// de staleness sin forma de recuperarse. Esta sonda deja verificar que
// la version que viaja en location.state es siempre la vigente.
function LocationStateProbe() {
  const location = useLocation();
  const state = location.state as {
    version?: number;
    destination?: string;
    travelDays?: number;
    customerName?: string;
    isDirtRoad?: boolean;
  } | null;
  return (
    <div>
      <span>pantalla de vehiculos (version {state?.version})</span>
      <span data-testid="probe-destination">{state?.destination ?? ''}</span>
      <span data-testid="probe-days">{state?.travelDays ?? ''}</span>
      <span data-testid="probe-customer">{state?.customerName ?? ''}</span>
    </div>
  );
}

const getInquiryMock = vi.fn();
const closeInquiryMock = vi.fn();
const convertInquiryToReservationMock = vi.fn();
const convertInquiryToRentalMock = vi.fn();
const getCustomerMock = vi.fn();
const getVehicleMock = vi.fn();
const getWorkContextAssignmentsMock = vi.fn();
const updateInquiryMock = vi.fn();

const deniedPermissions = vi.hoisted(() => new Set<string>());
vi.mock('../shared/useRolePermissions', () => ({
  useRolePermissions: () => ({ can: (module: string, action: string) => !deniedPermissions.has(`${module}.${action}`) }),
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('./inquiries-client', async () => {
  const actual = await vi.importActual<typeof import('./inquiries-client')>('./inquiries-client');
  return {
    ...actual,
    getInquiry: (...args: unknown[]) => getInquiryMock(...args),
    closeInquiry: (...args: unknown[]) => closeInquiryMock(...args),
    convertInquiryToReservation: (...args: unknown[]) => convertInquiryToReservationMock(...args),
    convertInquiryToRental: (...args: unknown[]) => convertInquiryToRentalMock(...args),
  };
});

vi.mock('./inquiries-edit-client', async () => {
  const actual = await vi.importActual<typeof import('./inquiries-edit-client')>('./inquiries-edit-client');
  return {
    ...actual,
    updateInquiry: (...args: unknown[]) => updateInquiryMock(...args),
  };
});

vi.mock('../customers/customers-client', async () => {
  const actual = await vi.importActual<typeof import('../customers/customers-client')>('../customers/customers-client');
  return {
    ...actual,
    getCustomer: (...args: unknown[]) => getCustomerMock(...args),
  };
});

vi.mock('../fleet/fleet-client', async () => {
  const actual = await vi.importActual<typeof import('../fleet/fleet-client')>('../fleet/fleet-client');
  return {
    ...actual,
    getVehicle: (...args: unknown[]) => getVehicleMock(...args),
  };
});

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

const oneAssignment = [{ companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' }];

function buildInquiry(overrides: Record<string, unknown> = {}) {
  return {
    id: 'con-1',
    status: 'COTIZADA',
    channel: 'WHATSAPP',
    version: 1,
    companyId: 'c1',
    customerId: 'cust-1',
    touristUse: true,
    createdAt: '2026-09-16T00:00:00Z',
    travelStartDate: '2026-10-10T00:00:00Z',
    interactions: [],
    quotations: [
      { id: 'quo-1', vehicleId: 'veh-mock-hilux', destination: 'Ayacucho', estimatedDays: 3, createdAt: '2026-09-16T01:00:00Z' },
    ],
    ...overrides,
  };
}

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/consultas/con-1', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } },
      ]}
    >
      <Routes>
        <Route path="/consultas/:id" element={<InquiryDetailScreen />} />
        <Route path="/consultas" element={<div>bandeja</div>} />
        <Route path="/reservas" element={<div>reservas</div>} />
        <Route path="/reservas/:id" element={<div>detalle de reserva</div>} />
        <Route path="/alquileres/:id/entrega-01" element={<div>expediente de alquiler</div>} />
        <Route
          path="/consultas/:id/vehiculos"
          element={<LocationStateProbe />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('InquiryDetailScreen (CON-04)', () => {
  beforeEach(() => {
    getInquiryMock.mockReset();
    closeInquiryMock.mockReset();
    convertInquiryToReservationMock.mockReset();
    convertInquiryToRentalMock.mockReset();
    getCustomerMock.mockReset().mockResolvedValue({ id: 'cust-1', fullName: 'Maria Quispe' });
    getVehicleMock.mockReset().mockResolvedValue({ id: 'veh-mock-hilux', brand: 'Toyota', model: 'Hilux', photoUrl: 'https://cdn.example.com/hilux.jpg' });
    getWorkContextAssignmentsMock.mockReset().mockResolvedValue(oneAssignment);
    updateInquiryMock.mockReset();
  });

  it('CR-02: el nombre del cliente sale de la consulta, no de un estado de navegación obsoleto', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/consultas/con-1', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central', customerName: 'DEMO Cliente Extranjero' } },
        ]}
      >
        <Routes>
          <Route path="/consultas/:id" element={<InquiryDetailScreen />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Maria Quispe')).toBeInTheDocument();
    expect(screen.queryByText('DEMO Cliente Extranjero')).not.toBeInTheDocument();
  });

  it('muestra el resumen y la cotizacion, resolviendo el nombre del vehiculo (no el UUID)', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    renderScreen();

    expect(await screen.findByText('Maria Quispe')).toBeInTheDocument();
    expect(await screen.findByText('Toyota Hilux')).toBeInTheDocument();
    expect(screen.queryByText('veh-mock-hilux')).not.toBeInTheDocument();
  });

  it('muestra el nombre de contacto cuando no hay customerId (consulta SOLO_PRECIO)', async () => {
    getInquiryMock.mockResolvedValue(
      buildInquiry({
        status: 'SOLO_PRECIO',
        customerId: null,
        contactName: 'Carlos Rápido',
        contactPhone: '+51987654321',
      }),
    );
    renderScreen();

    expect(await screen.findByText('Carlos Rápido')).toBeInTheDocument();
    expect(screen.queryByText('Sin cliente registrado')).not.toBeInTheDocument();
  });

  it('O-26: historial de cotización con tildes, sin UUID y con espaciado correcto antes de la coma', async () => {
    getVehicleMock.mockResolvedValue({ id: 'veh-ford', brand: 'Ford', model: 'Territory', plate: 'ABC123' });
    getInquiryMock.mockResolvedValue(
      buildInquiry({
        quotations: [
          {
            id: 'quo-1',
            vehicleId: 'veh-ford',
            amount: 300,
            currency: 'PEN',
            plan: 'NORMAL',
            estimatedDays: 1,
            destination: 'Ayacucho',
            createdAt: '2026-09-16T01:00:00Z',
          },
        ],
      }),
    );
    renderScreen();

    expect(
      (await screen.findAllByText('Cotización S/ 300.00 (Normal) por 1 día, vehículo Ford Territory ABC123')).length,
    ).toBeGreaterThan(0);
  });

  // Hallazgo Russbel (ronda 2): el vehiculo cotizado no se veia (solo
  // texto) y no habia forma de corregir una seleccion equivocada.
  it('muestra una foto del vehiculo cotizado y permite cambiarlo antes de reservar', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    renderScreen();

    await screen.findByText('Toyota Hilux');
    const photo = await screen.findByAltText('Toyota Hilux');
    expect(photo).toHaveAttribute('src', 'https://cdn.example.com/hilux.jpg');

    fireEvent.click(screen.getByText('Cambiar vehículo'));
    // La consulta de prueba tiene version: 1 (ver buildInquiry) - se debe
    // reenviar esa version vigente, no una heredada/congelada del navState.
    expect(await screen.findByText('pantalla de vehiculos (version 1)')).toBeInTheDocument();
  });

  // Reactivado: "Reservar este vehiculo" abre un formulario corto
  // (modalidad + fecha de inicio, los 2 datos que le faltaban a
  // convert-to-reservation) y, al confirmar, crea la Reservation real y
  // navega a /reservas/:id.
  it('cuando hay cotizacion, "Reservar este vehiculo" prellena la fecha de Consulta si es futura, pide modalidad solo si no se puede calcular, y crea la reserva real', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry({ travelStartDate: '2027-10-10T00:00:00Z' }));
    convertInquiryToReservationMock.mockResolvedValue({
      inquiry: { ...buildInquiry(), status: 'CONVERTIDA', version: 2 },
      reservation: { id: 'res-1', status: 'BORRADOR', version: 1 },
    });
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByText('Reservar este vehículo'));

    // La fecha viene prellenada desde inquiry.travelStartDate (CON-02) -
    // nunca se pide vacia.
    expect(screen.getByLabelText('Fecha y hora de inicio')).toHaveValue('2027-10-10T09:00');

    // El boton queda deshabilitado hasta responder la pregunta de
    // modalidad (BR-RES-005: se calcula por ubicacion del cliente: como
    // ese dato aun no se captura en Consulta, cae en el caso de excepcion
    // documentado en RES-04 - pregunta explicita, no un selector libre).
    expect(screen.getByText('Confirmar reserva')).toBeDisabled();
    fireEvent.click(screen.getByText('Sí — presencial'));
    expect(screen.getByText('Confirmar reserva')).toBeEnabled();

    fireEvent.click(screen.getByText('Confirmar reserva'));

    expect(await screen.findByText('detalle de reserva')).toBeInTheDocument();
    expect(convertInquiryToReservationMock).toHaveBeenCalledWith(
      'fake-id-token',
      'con-1',
      1,
      'c1',
      'b1',
      'PRESENCIAL',
      expect.any(String),
      true,
      undefined,
    );
  });

  it('V-22: sin permiso CONVERT_TO_RESERVATION (p. ej. Gerencia) no se ofrece "Reservar este vehículo"', async () => {
    deniedPermissions.add('INQUIRY.CONVERT_TO_RESERVATION');
    try {
      getInquiryMock.mockResolvedValue(buildInquiry());
      renderScreen();

      await screen.findByText('Maria Quispe');
      expect(screen.queryByText('Reservar este vehículo')).not.toBeInTheDocument();
      expect(screen.getByText('Convertir a Alquiler')).toBeInTheDocument();
    } finally {
      deniedPermissions.clear();
    }
  });

  it('ofrece siempre ambos botones: "Reservar este vehículo" y "Convertir a Alquiler"', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    renderScreen();

    await screen.findByText('Maria Quispe');
    expect(screen.getByText('Reservar este vehículo')).toBeInTheDocument();
    expect(screen.getByText('Convertir a Alquiler')).toBeInTheDocument();
  });

  it('"Convertir a Alquiler" llama al comando con la version vigente y navega al expediente creado', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    convertInquiryToRentalMock.mockResolvedValue({
      inquiry: { ...buildInquiry(), status: 'CONVERTIDA', version: 2 },
      rental: { id: 'rent-9', status: 'DRAFT', version: 1 },
    });
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByText('Convertir a Alquiler'));

    expect(await screen.findByText('expediente de alquiler')).toBeInTheDocument();
    expect(convertInquiryToRentalMock).toHaveBeenCalledWith('fake-id-token', 'con-1', 1, 'c1', 'b1');
  });

  it('muestra el error de dominio de "Convertir a Alquiler" y no navega', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    convertInquiryToRentalMock.mockRejectedValue(
      new InquiryCommandError(422, { code: 'VEHICLE_NOT_AVAILABLE', detail: 'El vehículo ya no está disponible.' }),
    );
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByText('Convertir a Alquiler'));

    expect(await screen.findByText('El vehículo ya no está disponible.')).toBeInTheDocument();
    expect(screen.queryByText('expediente de alquiler')).not.toBeInTheDocument();
  });

  it('W3: ante 409 VEHICLE_NOT_AVAILABLE al convertir en reserva muestra el mensaje de disponibilidad sin botón de recargar', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    convertInquiryToReservationMock.mockRejectedValue(
      new InquiryCommandError(409, { code: 'VEHICLE_NOT_AVAILABLE', detail: 'Conflicto de fechas' }),
    );
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByText('Reservar este vehículo'));
    fireEvent.click(screen.getByText('Sí — presencial'));
    fireEvent.click(screen.getByText('Confirmar reserva'));

    expect(await screen.findByRole('alert')).toHaveTextContent('El vehículo ya tiene una reserva o alquiler en esas fechas');
    expect(screen.queryByText(/Esta consulta cambió por otra operación/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recargar' })).not.toBeInTheDocument();
  });

  it('W3: ante 412 o 409 de conflicto de versión mantiene el aviso con botón Recargar', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    convertInquiryToReservationMock.mockRejectedValue(
      new InquiryCommandError(412, { code: 'INQUIRY_VERSION_CONFLICT', detail: 'Versión obsoleta' }),
    );
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByText('Reservar este vehículo'));
    fireEvent.click(screen.getByText('Sí — presencial'));
    fireEvent.click(screen.getByText('Confirmar reserva'));

    expect(await screen.findByText(/Esta consulta cambió por otra operación/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
  });

  it('no permite convertir a alquiler una consulta ya convertida', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry({ status: 'CONVERTIDA' }));
    renderScreen();

    await screen.findByText('Maria Quispe');
    expect(screen.queryByText('Convertir a Alquiler')).not.toBeInTheDocument();
  });

  it('bloquea la conversion a reserva si la consulta no tiene cliente formal (prospecto)', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry({ customerId: null }));
    getCustomerMock.mockReset();
    renderScreen();

    await screen.findByText('Cotizada');
    expect(screen.queryByText('Reservar este vehículo')).not.toBeInTheDocument();
    expect(screen.getByText(/no tiene un cliente formal asociado/)).toBeInTheDocument();
  });

  it('no permite confirmar el cierre sin motivo', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByText('Cerrar sin conversión'));

    const dialog = screen.getByRole('dialog', { name: '¿Por qué cierras esta consulta sin conversión?' });
    expect(dialog).toBeInTheDocument();
    const confirmButton = screen.getByText('Confirmar cierre');
    expect(confirmButton).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('Motivo del cierre (obligatorio)'), {
      target: { value: 'El cliente ya no requiere el vehículo.' },
    });
    expect(confirmButton).not.toBeDisabled();

    closeInquiryMock.mockResolvedValue(buildInquiry({ status: 'CERRADA_SIN_CONVERSION', version: 2 }));
    fireEvent.click(confirmButton);

    expect(await screen.findByText('Esta consulta fue cerrada sin conversión.')).toBeInTheDocument();
    // El modal se cierra tras cerrar con exito.
    expect(screen.queryByRole('dialog', { name: '¿Por qué cierras esta consulta sin conversión?' })).not.toBeInTheDocument();
    expect(closeInquiryMock).toHaveBeenCalledWith(
      'fake-id-token',
      'con-1',
      1,
      'c1',
      'b1',
      'CIERRE_MANUAL',
      'El cliente ya no requiere el vehículo.',
    );
  });

  it('el modal de cierre enfoca el motivo, cierra con Esc/Cancelar y atrapa el foco', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    renderScreen();
    await screen.findByText('Maria Quispe');

    fireEvent.click(screen.getByText('Cerrar sin conversión'));
    const reason = screen.getByLabelText('Motivo de cierre');
    expect(reason).toHaveFocus();

    // Tab desde el ultimo control (Confirmar deshabilitado -> Cancelar) vuelve al primero.
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    cancel.focus();
    fireEvent.keyDown(cancel, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Cerrar ventana' })).toHaveFocus();

    fireEvent.keyDown(reason, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Cerrar sin conversión'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(closeInquiryMock).not.toHaveBeenCalled();
  });

  it('O-39: muestra la consulta cancelada con badge "Cancelada", mensaje terminal y sin acciones de conversión', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry({ status: 'CANCELADA' }));
    renderScreen();
    await screen.findByText('Maria Quispe');

    expect(screen.getByText('Cancelada')).toBeInTheDocument();
    expect(screen.getByText('Esta consulta fue cancelada.')).toBeInTheDocument();
    expect(screen.queryByText('Reservar este vehículo')).not.toBeInTheDocument();
    expect(screen.queryByText('Convertir a Alquiler')).not.toBeInTheDocument();
    expect(screen.queryByText('Cerrar sin conversión')).not.toBeInTheDocument();
    expect(screen.queryByText('Cambiar vehículo')).not.toBeInTheDocument();
  });
  it('T11: ofrece "Editar consulta" en estados abiertos y la oculta en estados terminales o sin permiso', async () => {
    getInquiryMock.mockResolvedValue(buildInquiry());
    const { unmount } = renderScreen();
    expect(await screen.findByRole('button', { name: 'Editar consulta' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar consulta' }));
    expect(await screen.findByRole('dialog', { name: 'Editar consulta' })).toBeInTheDocument();
    unmount();

    getInquiryMock.mockResolvedValue(buildInquiry({ status: 'CONVERTIDA' }));
    const second = renderScreen();
    await screen.findByText('Maria Quispe');
    expect(screen.queryByRole('button', { name: 'Editar consulta' })).not.toBeInTheDocument();
    second.unmount();

    deniedPermissions.add('INQUIRY.REGISTER');
    getInquiryMock.mockResolvedValue(buildInquiry());
    try {
      renderScreen();
      await screen.findByText('Maria Quispe');
      expect(screen.queryByRole('button', { name: 'Editar consulta' })).not.toBeInTheDocument();
    } finally {
      deniedPermissions.delete('INQUIRY.REGISTER');
    }
  });

  it('W4: tras editar los días de la consulta recarga la cotización recalculada, actualiza el historial y la muestra al convertir en reserva', async () => {
    const initial = buildInquiry({
      destination: 'Ayacucho',
      estimatedDays: 3,
      version: 1,
      quotations: [
        {
          id: 'quo-1',
          vehicleId: 'veh-mock-hilux',
          destination: 'Ayacucho',
          estimatedDays: 3,
          amount: '900.00',
          currency: 'PEN',
          plan: 'NORMAL',
          createdAt: '2026-09-16T01:00:00Z',
        },
      ],
    });
    const refreshed = buildInquiry({
      destination: 'Ayacucho',
      estimatedDays: 2,
      version: 2,
      quotations: [
        {
          id: 'quo-1',
          vehicleId: 'veh-mock-hilux',
          destination: 'Ayacucho',
          estimatedDays: 3,
          amount: '900.00',
          currency: 'PEN',
          plan: 'NORMAL',
          createdAt: '2026-09-16T01:00:00Z',
        },
        {
          id: 'quo-2',
          vehicleId: 'veh-mock-hilux',
          destination: 'Ayacucho',
          estimatedDays: 2,
          amount: '600.00',
          currency: 'PEN',
          plan: 'NORMAL',
          createdAt: '2026-09-16T02:00:00Z',
        },
      ],
    });
    getInquiryMock.mockResolvedValueOnce(initial).mockResolvedValueOnce(refreshed);
    updateInquiryMock.mockResolvedValue(refreshed);

    renderScreen();
    expect((await screen.findAllByText(/S\/ 900\.00 \(Normal\) por 3 días/)).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Editar consulta' }));
    fireEvent.change(screen.getByLabelText('Días estimados'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect((await screen.findAllByText(/S\/ 600\.00 \(Normal\) por 2 días/)).length).toBeGreaterThan(0);
    expect(getInquiryMock).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Reservar este vehículo' }));
    const summary = screen.getByTestId('reserve-quotation-summary');
    expect(summary).toHaveTextContent('S/ 600.00 (Normal) por 2 días');
  });

  it('W5: si 09:00 de hoy ya pasó, prellena con la próxima hora válida en America/Lima en vez de una hora en el pasado', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // 2026-12-07 14:32 America/Lima = 2026-12-07T19:32:00Z
    vi.setSystemTime(new Date('2026-12-07T19:32:00Z'));
    try {
      getInquiryMock.mockResolvedValue(buildInquiry({ travelStartDate: '2026-12-07T00:00:00Z' }));
      renderScreen();

      await screen.findByText('Maria Quispe');
      fireEvent.click(screen.getByText('Reservar este vehículo'));

      expect(screen.getByLabelText('Fecha y hora de inicio')).toHaveValue('2026-12-07T15:15');
    } finally {
      vi.useRealTimers();
    }
  });

  it('W9: muestra esqueleto de carga mientras resuelve el vehículo cotizado y evita duplicar la consulta del mismo vehículo', async () => {
    let resolveVehicle!: (v: unknown) => void;
    getVehicleMock.mockImplementation(() => new Promise((resolve) => { resolveVehicle = resolve; }));
    getInquiryMock.mockResolvedValue(buildInquiry());
    renderScreen();

    expect(await screen.findByTestId('quoted-vehicle-skeleton')).toBeInTheDocument();
    expect(screen.queryByText('Cargando…')).not.toBeInTheDocument();

    resolveVehicle({ id: 'veh-mock-hilux', brand: 'Toyota', model: 'Hilux', plate: 'D0Y-704' });
    expect(await screen.findByText('Toyota Hilux')).toBeInTheDocument();
    expect(getVehicleMock).toHaveBeenCalledTimes(1);
  });

  it('2026-12-14: detalle abierto solo con contexto de trabajo envía destination, travelDays y customerName de la consulta al pulsar «Cotizar vehículo»', async () => {
    getInquiryMock.mockResolvedValue(
      buildInquiry({
        status: 'REGISTRADA',
        version: 2,
        destination: 'Huanta',
        estimatedDays: 3,
        quotations: [],
      }),
    );
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByRole('button', { name: 'Cotizar vehículo' }));

    expect(await screen.findByText('pantalla de vehiculos (version 2)')).toBeInTheDocument();
    expect(screen.getByTestId('probe-destination')).toHaveTextContent('Huanta');
    expect(screen.getByTestId('probe-days')).toHaveTextContent('3');
    expect(screen.getByTestId('probe-customer')).toHaveTextContent('Maria Quispe');
  });

  it('2026-12-14: tras editar la consulta (cambiar destino), «Cotizar vehículo» envía el destino nuevo', async () => {
    getInquiryMock
      .mockResolvedValueOnce(
        buildInquiry({
          status: 'REGISTRADA',
          version: 1,
          destination: 'Ayacucho',
          estimatedDays: 2,
          quotations: [],
        }),
      )
      .mockResolvedValueOnce(
        buildInquiry({
          status: 'REGISTRADA',
          version: 2,
          destination: 'Huanta',
          estimatedDays: 3,
          quotations: [],
        }),
      );
    updateInquiryMock.mockResolvedValue({});
    renderScreen();

    await screen.findByText('Maria Quispe');
    fireEvent.click(screen.getByRole('button', { name: 'Editar consulta' }));
    fireEvent.change(screen.getByLabelText('Destino del viaje *'), { target: { value: 'Huanta' } });
    fireEvent.change(screen.getByLabelText('Días estimados'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await screen.findByRole('button', { name: 'Cotizar vehículo' });
    fireEvent.click(screen.getByRole('button', { name: 'Cotizar vehículo' }));

    expect(await screen.findByText('pantalla de vehiculos (version 2)')).toBeInTheDocument();
    expect(screen.getByTestId('probe-destination')).toHaveTextContent('Huanta');
    expect(screen.getByTestId('probe-days')).toHaveTextContent('3');
  });
});
