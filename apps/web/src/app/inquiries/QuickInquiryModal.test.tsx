import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QuickInquiryModal } from './QuickInquiryModal';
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
    expect(screen.queryByLabelText(/Fecha de la consulta/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-date-auto')).toHaveTextContent(/se registran solas/i);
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

describe('QuickInquiryModal — fecha y hora automáticas (18-dic)', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no pide la fecha y guarda SIN inquiryDate para que el API registre la hora real', async () => {
    const spy = vi.spyOn(inquiriesClient, 'createQuickInquiry').mockResolvedValue({
      id: 'inq-auto',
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

    expect(screen.queryByLabelText(/Fecha de la consulta/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Teléfono de contacto/i), { target: { value: '999888777' } });
    fireEvent.change(screen.getByLabelText(/¿Qué preguntó\?/i), { target: { value: 'Precio Toyota Yaris' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar consulta rápida/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('inq-auto'));
    expect(spy.mock.calls[0]?.[1]).not.toHaveProperty('inquiryDate');
  });
});
