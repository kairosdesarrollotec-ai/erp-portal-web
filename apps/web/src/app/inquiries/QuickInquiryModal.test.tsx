import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll, afterEach } from 'vitest';
import { QuickInquiryModal } from './QuickInquiryModal';
import { buildInquiryDatePayload, toLocalDateString } from './quick-inquiry-date';
import * as inquiriesClient from './inquiries-client';

const getIdTokenMock = vi.fn().mockResolvedValue('mock-firebase-id-token');

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: {
      email: 'asesor@veloxrent.pe',
      getIdToken: () => getIdTokenMock(),
    },
  }),
}));

describe('QuickInquiryModal (Fase 2 Ítem F)', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renderiza campos obligatorios y opcionales', () => {
    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(screen.getByLabelText(/Canal de contacto/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Teléfono de contacto/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre del prospecto/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Fecha de la consulta/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/¿Qué preguntó\?/i)).toBeInTheDocument();
  });

  it('valida que teléfono y qué preguntó son obligatorios', async () => {
    const { container } = render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/El teléfono de contacto es obligatorio/i);
    });
  });

  it('crea la consulta rápida exitosamente y llama onSuccess', async () => {
    vi.spyOn(inquiriesClient, 'createQuickInquiry').mockResolvedValue({
      id: 'inq-quick-1',
      status: 'SOLO_PRECIO',
      channel: 'WHATSAPP',
      version: 1,
      companyId: 'comp-1',
      customerId: null,
      touristUse: true,
      destination: null,
      estimatedDays: null,
      travelStartDate: null,
      createdAt: new Date().toISOString(),
    });

    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/Nombre del prospecto/i), { target: { value: 'Juan Pérez' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), {
      target: { value: 'Precio de camioneta Hilux por 3 días' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => {
      expect(inquiriesClient.createQuickInquiry).toHaveBeenCalledWith(
        'token-123',
        expect.objectContaining({
          companyId: 'comp-1',
          branchId: 'branch-1',
          contactPhone: '999888777',
          contactName: 'Juan Pérez',
          inquiryDetails: 'Precio de camioneta Hilux por 3 días',
        }),
      );
      expect(onSuccess).toHaveBeenCalledWith('inq-quick-1');
    });
  });

  it('muestra mensaje de alerta claro cuando el cliente está en semáforo ROJO', async () => {
    vi.spyOn(inquiriesClient, 'createQuickInquiry').mockRejectedValue(
      new inquiriesClient.InquiryCommandError(422, {
        code: 'CUSTOMER_BLOCKED',
        detail: 'El cliente está en estado ROJO',
      }),
    );

    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999111222' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Preguntó precios' } });

    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Semáforo ROJO/i);
    });
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('obtiene el token de Firebase cuando no se pasa como prop y lo envía al crear (Defecto 1)', async () => {
    getIdTokenMock.mockResolvedValueOnce('mock-firebase-id-token');
    vi.spyOn(inquiriesClient, 'createQuickInquiry').mockResolvedValue({
      id: 'inq-quick-2',
      status: 'SOLO_PRECIO',
      channel: 'WHATSAPP',
      version: 1,
      companyId: 'comp-1',
      customerId: null,
      touristUse: true,
      destination: null,
      estimatedDays: null,
      travelStartDate: null,
      createdAt: new Date().toISOString(),
    });

    render(
      <QuickInquiryModal
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), {
      target: { value: 'Precio de Yaris' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => {
      expect(inquiriesClient.createQuickInquiry).toHaveBeenCalledWith(
        'mock-firebase-id-token',
        expect.objectContaining({
          contactPhone: '999888777',
          inquiryDetails: 'Precio de Yaris',
        }),
      );
      expect(onSuccess).toHaveBeenCalledWith('inq-quick-2');
    });
  });

  it('un error 401 real en consulta rápida no se muestra como éxito y muestra alerta de error', async () => {
    vi.spyOn(inquiriesClient, 'createQuickInquiry').mockRejectedValue(
      new inquiriesClient.InquiryCommandError(401, {
        code: 'UNAUTHORIZED',
        detail: 'Token inválido o expirado',
      }),
    );

    render(
      <QuickInquiryModal
        idToken="token-expirado"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), {
      target: { value: 'Precio de Corolla' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Token inválido o expirado|401/i);
    });
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('ofrece exactamente WhatsApp, Llamada telefónica, Oficina, TikTok, Instagram y Facebook (sin Presencial, Web ni Redes sociales)', () => {
    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    const select = screen.getByLabelText(/Canal de contacto/i) as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => ({ value: o.value, label: o.text }));

    expect(options).toEqual([
      { value: 'WHATSAPP', label: 'WhatsApp' },
      { value: 'LLAMADA', label: 'Llamada telefónica' },
      { value: 'OFICINA', label: 'Oficina (llegó directo)' },
      { value: 'TIKTOK', label: 'TikTok' },
      { value: 'INSTAGRAM', label: 'Instagram' },
      { value: 'FACEBOOK', label: 'Facebook' },
    ]);
  });

  it('envía un canal nuevo (OFICINA) al crear la consulta rápida', async () => {
    vi.spyOn(inquiriesClient, 'createQuickInquiry').mockResolvedValue({
      id: 'inq-quick-oficina',
      status: 'SOLO_PRECIO',
      channel: 'OFICINA',
      version: 1,
      companyId: 'comp-1',
      customerId: null,
      touristUse: true,
      destination: null,
      estimatedDays: null,
      travelStartDate: null,
      createdAt: new Date().toISOString(),
    });

    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Canal de contacto/i), { target: { value: 'OFICINA' } });
    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Llegó directo a oficina por SUV' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => {
      expect(inquiriesClient.createQuickInquiry).toHaveBeenCalledWith(
        'token-123',
        expect.objectContaining({
          channel: 'OFICINA',
        }),
      );
      expect(onSuccess).toHaveBeenCalledWith('inq-quick-oficina');
    });
  });
});

describe('QuickInquiryModal — fecha local y hora real (TZ=America/Lima)', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  let originalTz: string | undefined;

  beforeAll(() => {
    originalTz = process.env.TZ;
    process.env.TZ = 'America/Lima';
  });

  afterAll(() => {
    if (originalTz === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTz;
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function mockCreatedInquiry(id = 'inq-date-1') {
    return vi.spyOn(inquiriesClient, 'createQuickInquiry').mockResolvedValue({
      id,
      status: 'SOLO_PRECIO',
      channel: 'WHATSAPP',
      version: 1,
      companyId: 'comp-1',
      customerId: null,
      touristUse: true,
      destination: null,
      estimatedDays: null,
      travelStartDate: null,
      createdAt: new Date().toISOString(),
    });
  }

  it('al elegir hoy llama a createQuickInquiry SIN inquiryDate para conservar la hora real', async () => {
    vi.setSystemTime(new Date('2026-12-14T15:45:00.000Z')); // 10:45 Lima
    const spy = mockCreatedInquiry('inq-hoy');

    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(screen.getByLabelText(/Fecha de la consulta/i)).toHaveValue('2026-12-14');
    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Precio Toyota Yaris' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('inq-hoy'));
    const payload = spy.mock.calls[0]?.[1];
    expect(payload).not.toHaveProperty('inquiryDate');
    expect(payload?.inquiryDate).toBeUndefined();
  });

  it('al elegir ayer envía inquiryDate como las 12:00 locales de ayer (17:00Z en Lima)', async () => {
    vi.setSystemTime(new Date('2026-12-14T15:45:00.000Z')); // 10:45 Lima
    const spy = mockCreatedInquiry('inq-ayer');

    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Fecha de la consulta/i), { target: { value: '2026-12-13' } });
    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Consultó ayer por Hilux' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('inq-ayer'));
    expect(spy).toHaveBeenCalledWith(
      'token-123',
      expect.objectContaining({
        inquiryDate: '2026-12-13T17:00:00.000Z',
      }),
    );
  });

  it('a las 21:30 de Lima (02:30Z del día siguiente) propone hoy local, deja guardar sin error y no envía inquiryDate', async () => {
    vi.setSystemTime(new Date('2026-12-15T02:30:00.000Z')); // 21:30 del 14-dic en Lima
    const spy = mockCreatedInquiry('inq-noche');

    render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    const dateInput = screen.getByLabelText(/Fecha de la consulta/i) as HTMLInputElement;
    expect(dateInput.value).toBe('2026-12-14');
    expect(dateInput.max).toBe('2026-12-14');

    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Consulta nocturna' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('inq-noche'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(spy.mock.calls[0]?.[1]).not.toHaveProperty('inquiryDate');
  });

  it('al elegir una fecha posterior a hoy muestra el error de fecha futura y no llama al API', async () => {
    vi.setSystemTime(new Date('2026-12-15T02:30:00.000Z')); // 21:30 del 14-dic en Lima
    const spy = mockCreatedInquiry();

    const { container } = render(
      <QuickInquiryModal
        idToken="token-123"
        companyId="comp-1"
        branchId="branch-1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Fecha de la consulta/i), { target: { value: '2026-12-15' } });
    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Fecha futura' } });
    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('La fecha de la consulta no puede ser futura.');
    });
    expect(spy).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  describe('helpers puros toLocalDateString y buildInquiryDatePayload (casos de borde)', () => {
    it('maneja fin de mes en hora local sin saltar al mes siguiente por UTC', () => {
      const jan31LateLima = new Date('2026-02-01T04:30:00.000Z'); // 23:30 del 31-ene en Lima
      expect(toLocalDateString(jan31LateLima)).toBe('2026-01-31');
      expect(buildInquiryDatePayload('2026-01-31', jan31LateLima)).toBeUndefined();
      expect(buildInquiryDatePayload('2026-01-30', jan31LateLima)).toBe('2026-01-30T17:00:00.000Z');
    });

    it('maneja transición 31-dic 23:59 a 1-ene 00:00 en hora local', () => {
      const dec31At2359Lima = new Date('2027-01-01T04:59:00.000Z'); // 31-dic 23:59 Lima
      const jan01At0000Lima = new Date('2027-01-01T05:00:00.000Z'); // 01-ene 00:00 Lima

      expect(toLocalDateString(dec31At2359Lima)).toBe('2026-12-31');
      expect(buildInquiryDatePayload('2026-12-31', dec31At2359Lima)).toBeUndefined();

      expect(toLocalDateString(jan01At0000Lima)).toBe('2027-01-01');
      expect(buildInquiryDatePayload('2027-01-01', jan01At0000Lima)).toBeUndefined();
      expect(buildInquiryDatePayload('2026-12-31', jan01At0000Lima)).toBe('2026-12-31T17:00:00.000Z');
    });

    it('maneja 23:59 y 00:00 locales en un cambio de día normal y cadena vacía', () => {
      const apr30At2359Lima = new Date('2026-05-01T04:59:59.000Z');
      const may01At0000Lima = new Date('2026-05-01T05:00:00.000Z');

      expect(toLocalDateString(apr30At2359Lima)).toBe('2026-04-30');
      expect(toLocalDateString(may01At0000Lima)).toBe('2026-05-01');
      expect(buildInquiryDatePayload('2026-04-30', may01At0000Lima)).toBe('2026-04-30T17:00:00.000Z');
      expect(buildInquiryDatePayload('', may01At0000Lima)).toBeUndefined();
    });
  });
});
