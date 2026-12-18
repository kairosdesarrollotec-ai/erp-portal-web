import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { NewInquiryScreen } from './NewInquiryScreen';

// AppHeader monta GlobalSearch (react-query); estas pruebas no usan QueryClientProvider.
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));

const createInquiryMock = vi.fn();
const closeInquiryMock = vi.fn();
const getWorkContextAssignmentsMock = vi.fn();
const listCustomersMock = vi.fn();
const createCustomerMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('./inquiries-client', async () => {
  const actual = await vi.importActual<typeof import('./inquiries-client')>('./inquiries-client');
  return {
    ...actual,
    createInquiry: (...args: unknown[]) => createInquiryMock(...args),
    closeInquiry: (...args: unknown[]) => closeInquiryMock(...args),
  };
});

vi.mock('../customers/customers-client', async () => {
  const actual = await vi.importActual<typeof import('../customers/customers-client')>('../customers/customers-client');
  return {
    ...actual,
    listCustomers: (...args: unknown[]) => listCustomersMock(...args),
    createCustomer: (...args: unknown[]) => createCustomerMock(...args),
  };
});

vi.mock('../auth/work-context-client', () => ({
  getWorkContextAssignments: (...args: unknown[]) => getWorkContextAssignmentsMock(...args),
}));

const oneAssignment = [{ companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' }];

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/consultas/nueva', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } },
      ]}
    >
      <Routes>
        <Route path="/consultas/nueva" element={<NewInquiryScreen />} />
        <Route path="/consultas/:id/vehiculos" element={<div>vehiculos</div>} />
        <Route path="/consultas" element={<div>bandeja</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function waitForContext(expectedCalls = 1) {
  await waitFor(() => expect(getWorkContextAssignmentsMock.mock.calls.length).toBeGreaterThanOrEqual(expectedCalls));
  // Deja que la promesa de getWorkContextAssignments resuelva y el estado
  // `context` se actualice antes de interactuar - la resolucion del
  // contexto es asincrona (useWorkContextForInquiries.ts).
  await act(async () => {
    await Promise.resolve();
  });
}

/**
 * Rediseño CON-02: ya no hay campos manuales de nombre/documento - vincular
 * un cliente (buscado aqui) es obligatorio para continuar. `listCustomersMock`
 * debe estar configurado para devolver `maria-quispe-customer` antes de llamar
 * a este helper.
 */
async function linkExistingCustomer(name = 'Maria Quispe') {
  fireEvent.change(screen.getByLabelText('Buscar cliente existente'), {
    target: { value: name },
  });
  fireEvent.click(await screen.findByText(name));
  await screen.findByText('Cliente vinculado');
}

async function fillRequiredFields() {
  await linkExistingCustomer();
  fireEvent.change(screen.getByText('Destino').closest('label')!.querySelector('input')!, {
    target: { value: 'Ayacucho' },
  });
  fireEvent.change(screen.getByText('Fecha').closest('label')!.querySelector('input')!, {
    target: { value: '2099-01-01' },
  });
}

const mariaQuispeCustomer = {
  id: 'cust-maria',
  organizationId: 'org-1',
  operatingCompanyId: 'c1',
  fullName: 'Maria Quispe',
  documentType: 'DNI',
  documentNumber: '12345678',
  nationality: 'PERUANO' as const,
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
};

describe('NewInquiryScreen (CON-02)', () => {
  beforeEach(() => {
    createInquiryMock.mockReset();
    closeInquiryMock.mockReset();
    getWorkContextAssignmentsMock.mockReset().mockResolvedValue(oneAssignment);
    listCustomersMock.mockReset().mockResolvedValue({ items: [mariaQuispeCustomer], total: 1 });
    createCustomerMock.mockReset();
    try {
      sessionStorage.clear();
    } catch {
      // ignore
    }
  });

  // Rediseño CON-02: la nacionalidad ya no se elige a mano - viene del
  // cliente vinculado (buscado o recien creado via el modal).
  // Rediseño CON-02: "canal de contacto" (WhatsApp/Redes/etc) solo tiene
  // sentido cuando la modalidad es VIRTUAL - en PRESENCIAL el cliente ya
  // esta frente al asesor.
  it('oculta el canal de contacto en modalidad Presencial y lo muestra en Virtual con los canales virtuales permitidos', async () => {
    renderScreen();
    await waitForContext();

    expect(screen.queryByLabelText('Canal de contacto')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Virtual' }));

    const channelSelect = screen.getByLabelText('Canal de contacto') as HTMLSelectElement;
    expect(channelSelect).toBeInTheDocument();
    const options = Array.from(channelSelect.options).map((o) => ({ value: o.value, label: o.text }));
    expect(options).toEqual([
      { value: 'WHATSAPP', label: 'WhatsApp' },
      { value: 'LLAMADA', label: 'Llamada' },
      { value: 'TIKTOK', label: 'TikTok' },
      { value: 'INSTAGRAM', label: 'Instagram' },
      { value: 'FACEBOOK', label: 'Facebook' },
      { value: 'WEB', label: 'Web' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Presencial' }));

    expect(screen.queryByText('Canal de contacto')).not.toBeInTheDocument();
  });

  it('muestra los documentos requeridos por nacionalidad del cliente vinculado y no pide "documento de hospedaje"', async () => {
    listCustomersMock.mockResolvedValue({
      items: [{ ...mariaQuispeCustomer, id: 'cust-ext', fullName: 'John Smith', nationality: 'EXTRANJERO' }],
      total: 1,
    });
    renderScreen();
    await waitForContext();

    expect(screen.queryByTestId('required-documents')).not.toBeInTheDocument();

    await linkExistingCustomer('John Smith');

    expect(screen.queryByText('Documento de hospedaje')).not.toBeInTheDocument();
    expect(screen.getByTestId('required-documents')).toHaveTextContent('Constancia de hospedaje');
    expect(screen.getByTestId('required-documents')).toHaveTextContent('Pasaporte');
  });

  it('muestra los 5 documentos requeridos para cliente peruano (DNI anverso/reverso, Licencia anverso/reverso y Recibo de servicio)', async () => {
    renderScreen();
    await waitForContext();

    await linkExistingCustomer('Maria Quispe');

    const requiredDocs = screen.getByTestId('required-documents');
    const items = within(requiredDocs).getAllByRole('listitem');
    expect(items).toHaveLength(5);
    expect(requiredDocs).toHaveTextContent('DNI (anverso)');
    expect(requiredDocs).toHaveTextContent('DNI (reverso)');
    expect(requiredDocs).toHaveTextContent('Licencia de conducir (anverso)');
    expect(requiredDocs).toHaveTextContent('Licencia de conducir (reverso)');
    expect(requiredDocs).toHaveTextContent('Recibo de servicio');
  });

  it('O-54: muestra documentos para persona jurídica cuando el cliente tiene RUC', async () => {
    listCustomersMock.mockResolvedValue({
      items: [{ ...mariaQuispeCustomer, id: 'cust-ruc', fullName: 'Empresa Prueba SAC', documentType: 'RUC', documentNumber: '20999999991' }],
      total: 1,
    });
    renderScreen();
    await waitForContext();

    await linkExistingCustomer('Empresa Prueba SAC');

    const requiredDocs = screen.getByTestId('required-documents');
    expect(requiredDocs).toHaveTextContent('persona jurídica');
    expect(requiredDocs).toHaveTextContent('Ficha RUC o vigencia de poder');
    expect(requiredDocs).toHaveTextContent('DNI del conductor');
    expect(requiredDocs).toHaveTextContent('Licencia de conducir');
    expect(requiredDocs).toHaveTextContent('Adenda de persona jurídica');
  });

  // Finding "Sin validacion funcional" + rediseño CON-02: no se puede
  // continuar sin cliente vinculado, destino o fecha.
  it('bloquea "Continuar" si no hay cliente vinculado, o faltan destino/fecha', async () => {
    renderScreen();
    await waitForContext();

    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(
      await screen.findByText('Busca y selecciona un cliente registrado, o registra uno nuevo, antes de continuar.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Ingresa el destino del viaje.')).toBeInTheDocument();
    expect(createInquiryMock).not.toHaveBeenCalled();
  });

  it('continua a CON-03 al crear la consulta con uso turistico afirmativo y el formulario completo', async () => {
    createInquiryMock.mockResolvedValue({
      id: 'con-1',
      status: 'REGISTRADA',
      channel: 'PRESENCIAL',
      version: 1,
      companyId: 'c1',
      customerId: null,
      touristUse: true,
      createdAt: '2026-09-16T00:00:00Z',
    });
    renderScreen();
    await waitForContext();

    await fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('vehiculos')).toBeInTheDocument();
    expect(createInquiryMock).toHaveBeenCalledWith('fake-id-token', {
      companyId: 'c1',
      branchId: 'b1',
      channel: 'PRESENCIAL',
      touristUse: true,
      customerId: 'cust-maria',
      destination: 'Ayacucho',
      estimatedDays: 1,
      travelStartDate: '2099-01-01',
      partySize: 1,
      isDirtRoad: false,
    });
  });

  it('cuando el cliente rechaza el uso turistico, ofrece cierre inmediato en vez de Continuar', async () => {
    createInquiryMock.mockResolvedValue({
      id: 'con-2',
      status: 'REGISTRADA',
      channel: 'PRESENCIAL',
      version: 1,
      companyId: 'c1',
      customerId: null,
      touristUse: false,
      createdAt: '2026-09-16T00:00:00Z',
    });
    closeInquiryMock.mockResolvedValue({
      id: 'con-2',
      status: 'CERRADA_SIN_CONVERSION',
      channel: 'PRESENCIAL',
      version: 2,
      companyId: 'c1',
      customerId: null,
      touristUse: false,
      createdAt: '2026-09-16T00:00:00Z',
    });
    renderScreen();
    await waitForContext();
    await fillRequiredFields();

    fireEvent.click(screen.getByRole('button', { name: 'No' }));

    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
    const closeButton = screen.getByRole('button', { name: 'Cerrar consulta' });
    fireEvent.click(closeButton);

    expect(await screen.findByText('bandeja')).toBeInTheDocument();
    expect(closeInquiryMock).toHaveBeenCalledWith('fake-id-token', 'con-2', 1, 'c1', 'b1', 'SIN_USO_TURISTICO', expect.any(String));
  });

  // Hallazgo propio (revision de PR#7 backend): closeWithoutTouristUse
  // llamaba a createInquiry sin los campos que el backend ahora exige
  // (nationality/destination/estimatedDays/prospectName) - un destination
  // vacio habria sido rechazado con 400. Ahora valida antes, igual que
  // submit().
  it('bloquea "Cerrar consulta" si el formulario no tiene los campos obligatorios del backend', async () => {
    renderScreen();
    await waitForContext();

    fireEvent.click(screen.getByRole('button', { name: 'No' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar consulta' }));

    expect(
      await screen.findByText('Busca y selecciona un cliente registrado, o registra uno nuevo, antes de continuar.'),
    ).toBeInTheDocument();
    expect(createInquiryMock).not.toHaveBeenCalled();
    expect(closeInquiryMock).not.toHaveBeenCalled();
  });

  // Findings Critico #1/#2: el autoguardado ya no dice "Guardado" a secas
  // (podia leerse como guardado en servidor) y persiste de verdad en este
  // dispositivo, sobreviviendo a un remount de la pantalla (equivalente a
  // un refresh).
  it('el indicador de autoguardado es honesto y el borrador sobrevive a un refresh', async () => {
    const { unmount } = renderScreen();
    await waitForContext();

    fireEvent.change(screen.getByText('Destino').closest('label')!.querySelector('input')!, {
      target: { value: 'Ayacucho' },
    });

    expect(await screen.findByText('Guardado en este dispositivo')).toBeInTheDocument();
    expect(screen.queryByText('Guardado', { exact: true })).not.toBeInTheDocument();

    await act(async () => {
      unmount();
    });
    renderScreen();
    await waitForContext(2);

    expect((screen.getByText('Destino').closest('label')!.querySelector('input') as HTMLInputElement).value).toBe(
      'Ayacucho',
    );
  });

  // V-13 (29-oct): un borrador guardado por una prueba/consulta anterior no arrastra su cliente.
  it('V-13: el borrador restaurado no conserva el cliente de la consulta anterior (se vuelve a elegir)', async () => {
    sessionStorage.setItem(
      'kairos.consultas.nueva.borrador',
      JSON.stringify({
        customerId: 'cust-viejo',
        customerName: 'Cliente de la prueba anterior',
        customerRiskStatus: 'ROJO',
        documentType: 'DNI',
        document: '123',
        destination: 'Cusco',
      }),
    );
    renderScreen();
    await waitForContext();

    expect(screen.queryByText('Cliente de la prueba anterior')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('Cliente de la prueba anterior')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('123')).not.toBeInTheDocument();
    // el resto del borrador (destino) sí se restaura
    expect((screen.getByText('Destino').closest('label')!.querySelector('input') as HTMLInputElement).value).toBe('Cusco');
  });

  // Integración Módulo de Clientes (PR 4): buscar y vincular un cliente
  // existente debe rellenar el formulario y enviar customerId (no prospect).
  it('busca clientes existentes, vincula el seleccionado y envia customerId en vez de prospect', async () => {
    listCustomersMock.mockResolvedValue({
      items: [
        {
          id: 'cust-1',
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          fullName: 'Juan Perez',
          documentType: 'DNI',
          documentNumber: '87654321',
          nationality: 'PERUANO',
          createdAt: '2026-09-01T00:00:00Z',
          updatedAt: '2026-09-01T00:00:00Z',
        },
      ],
      total: 1,
    });
    createInquiryMock.mockResolvedValue({
      id: 'con-3',
      status: 'REGISTRADA',
      channel: 'PRESENCIAL',
      version: 1,
      companyId: 'c1',
      customerId: null,
      touristUse: true,
      createdAt: '2026-09-16T00:00:00Z',
    });
    renderScreen();
    await waitForContext();

    fireEvent.change(screen.getByLabelText('Buscar cliente existente'), {
      target: { value: 'Juan' },
    });

    const result = await screen.findByText('Juan Perez');
    fireEvent.click(result);

    expect(await screen.findByText('Cliente vinculado')).toBeInTheDocument();
    expect(screen.getByText('Juan Perez')).toBeInTheDocument();

    fireEvent.change(screen.getByText('Destino').closest('label')!.querySelector('input')!, {
      target: { value: 'Ayacucho' },
    });
    fireEvent.change(screen.getByText('Fecha').closest('label')!.querySelector('input')!, {
      target: { value: '2099-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('vehiculos')).toBeInTheDocument();
    expect(createInquiryMock).toHaveBeenCalledWith(
      'fake-id-token',
      expect.objectContaining({
        customerId: 'cust-1',
      }),
    );
    expect(createInquiryMock.mock.calls[0][1]).not.toHaveProperty('prospect');
  });

  it('permite desvincular un cliente seleccionado y volver a buscar', async () => {
    listCustomersMock.mockResolvedValue({
      items: [
        {
          id: 'cust-1',
          organizationId: 'org-1',
          operatingCompanyId: 'c1',
          fullName: 'Juan Perez',
          documentType: 'DNI',
          documentNumber: '87654321',
          nationality: 'PERUANO',
          createdAt: '2026-09-01T00:00:00Z',
          updatedAt: '2026-09-01T00:00:00Z',
        },
      ],
      total: 1,
    });
    renderScreen();
    await waitForContext();

    fireEvent.change(screen.getByLabelText('Buscar cliente existente'), {
      target: { value: 'Juan' },
    });
    fireEvent.click(await screen.findByText('Juan Perez'));
    expect(await screen.findByText('Cliente vinculado')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Desvincular cliente' }));

    expect(screen.queryByText('Cliente vinculado')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Buscar cliente existente')).toBeInTheDocument();
  });

  it('el error del cliente anterior (p. ej. estado ROJO) desaparece al desvincularlo', async () => {
    createInquiryMock.mockRejectedValue(new Error('El cliente está en estado ROJO y no se atiende.'));
    renderScreen();
    await waitForContext();

    await fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(/estado ROJO y no se atiende/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Desvincular cliente' }));
    expect(screen.queryByText(/estado ROJO y no se atiende/)).not.toBeInTheDocument();
  });

  // Registrar un cliente nuevo desde el modal debe vincularlo automaticamente
  // y usar customerId al enviar la consulta.
  it('registra un cliente nuevo desde el modal, lo vincula y envia customerId', async () => {
    createCustomerMock.mockResolvedValue({
      id: 'cust-2',
      organizationId: 'org-1',
      operatingCompanyId: 'c1',
      fullName: 'Ana Torres',
      documentType: 'DNI',
      documentNumber: '11223344',
      nationality: 'PERUANO',
      createdAt: '2026-09-20T00:00:00Z',
      updatedAt: '2026-09-20T00:00:00Z',
    });
    createInquiryMock.mockResolvedValue({
      id: 'con-4',
      status: 'REGISTRADA',
      channel: 'PRESENCIAL',
      version: 1,
      companyId: 'c1',
      customerId: null,
      touristUse: true,
      createdAt: '2026-09-16T00:00:00Z',
    });
    renderScreen();
    await waitForContext();

    fireEvent.click(screen.getByRole('button', { name: '+ Registrar nuevo cliente' }));

    const modal = within(await screen.findByRole('dialog'));
    fireEvent.change(modal.getByLabelText(/Nombre completo/i), { target: { value: 'Ana Torres' } });
    fireEvent.change(modal.getByLabelText(/Número de documento/i), { target: { value: '11223344' } });

    fireEvent.click(modal.getByRole('button', { name: /Registrar cliente/i }));

    expect(await screen.findByText('Cliente vinculado')).toBeInTheDocument();
    expect(createCustomerMock).toHaveBeenCalledWith(
      'fake-id-token',
      expect.objectContaining({ companyId: 'c1', branchId: 'b1', fullName: 'Ana Torres', documentNumber: '11223344' }),
    );

    fireEvent.change(screen.getByText('Destino').closest('label')!.querySelector('input')!, {
      target: { value: 'Ayacucho' },
    });
    fireEvent.change(screen.getByText('Fecha').closest('label')!.querySelector('input')!, {
      target: { value: '2099-01-01' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('vehiculos')).toBeInTheDocument();
    expect(createInquiryMock).toHaveBeenCalledWith(
      'fake-id-token',
      expect.objectContaining({ customerId: 'cust-2' }),
    );
    expect(createInquiryMock.mock.calls[0][1]).not.toHaveProperty('prospect');
  });

  it('muestra el error del modal si createCustomer falla y no cierra el modal', async () => {
    const { CustomerCommandError } = await import('../customers/customers-client');
    createCustomerMock.mockRejectedValue(new CustomerCommandError(409, { code: 'CUSTOMER_DOCUMENT_ALREADY_EXISTS', detail: 'Ya existe un cliente con ese documento.' }));
    renderScreen();
    await waitForContext();

    fireEvent.click(screen.getByRole('button', { name: '+ Registrar nuevo cliente' }));
    const modal = within(await screen.findByRole('dialog'));
    fireEvent.change(modal.getByLabelText(/Nombre completo/i), { target: { value: 'Ana Torres' } });
    fireEvent.change(modal.getByLabelText(/Número de documento/i), { target: { value: '11223344' } });
    fireEvent.click(modal.getByRole('button', { name: /Registrar cliente/i }));

    expect(await screen.findByText('Ya existe un cliente con ese documento.')).toBeInTheDocument();
    expect(screen.queryByText('Cliente vinculado')).not.toBeInTheDocument();
  });
  it('Fiorella 18-dic: las preguntas van en orden fijo (cliente, días, personas, destino, fecha, transmisión) y se conserva el plan tarifario', async () => {
    renderScreen();
    await waitForContext();

    const labels = [
      'Buscar cliente registrado',
      'Días estimados',
      'Número de personas',
      'Destino',
      'Fecha',
      '¿Transmisión? (Mecánica o Automática)',
    ].map((text) => screen.getByText(text));
    for (let index = 0; index < labels.length - 1; index += 1) {
      expect(labels[index].compareDocumentPosition(labels[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.getByRole('radiogroup', { name: 'Plan tarifario deseado' })).toBeInTheDocument();
  });

  it('envía requestedTransmission cuando se elige Automática', async () => {
    createInquiryMock.mockResolvedValue({
      id: 'con-2',
      status: 'REGISTRADA',
      channel: 'PRESENCIAL',
      version: 1,
      companyId: 'c1',
      customerId: null,
      touristUse: true,
      createdAt: '2026-09-16T00:00:00Z',
    });
    renderScreen();
    await waitForContext();

    await fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Automática' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('vehiculos')).toBeInTheDocument();
    expect(createInquiryMock).toHaveBeenCalledWith(
      'fake-id-token',
      expect.objectContaining({ requestedTransmission: 'AUTOMATIC' }),
    );
  });

  it('sin transmisión elegida no envía requestedTransmission', async () => {
    createInquiryMock.mockResolvedValue({
      id: 'con-3',
      status: 'REGISTRADA',
      channel: 'PRESENCIAL',
      version: 1,
      companyId: 'c1',
      customerId: null,
      touristUse: true,
      createdAt: '2026-09-16T00:00:00Z',
    });
    renderScreen();
    await waitForContext();

    await fillRequiredFields();
    fireEvent.click(screen.getByRole('button', { name: 'Sí' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('vehiculos')).toBeInTheDocument();
    expect(createInquiryMock.mock.calls[0][1]).not.toHaveProperty('requestedTransmission');
  });
});
