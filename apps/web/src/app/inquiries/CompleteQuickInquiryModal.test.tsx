import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CompleteQuickInquiryModal } from './CompleteQuickInquiryModal';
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

describe('CompleteQuickInquiryModal (Defecto 1)', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('obtiene el token de Firebase cuando no se pasa como prop y completa la consulta', async () => {
    getIdTokenMock.mockResolvedValueOnce('mock-firebase-id-token');
    vi.spyOn(inquiriesClient, 'completeQuickInquiry').mockResolvedValue({
      id: 'inq-quick-1',
      status: 'REGISTRADA',
      channel: 'WHATSAPP',
      version: 2,
      companyId: 'comp-1',
      customerId: 'cust-1',
      touristUse: true,
      destination: null,
      estimatedDays: null,
      travelStartDate: null,
      createdAt: new Date().toISOString(),
    });

    render(
      <CompleteQuickInquiryModal
        inquiryId="inq-quick-1"
        version={1}
        companyId="comp-1"
        branchId="branch-1"
        initialPhone="+51999888777"
        initialName="María López"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Destino del viaje/i), { target: { value: 'Cusco' } });
    fireEvent.change(screen.getByLabelText(/Número documento/i), { target: { value: '44556677' } });

    fireEvent.click(screen.getByRole('button', { name: /Completar y pasar a Registrada/i }));

    await waitFor(() => {
      expect(inquiriesClient.completeQuickInquiry).toHaveBeenCalledWith(
        'mock-firebase-id-token',
        'inq-quick-1',
        1,
        expect.objectContaining({
          companyId: 'comp-1',
          branchId: 'branch-1',
          destination: 'Cusco',
          prospect: expect.objectContaining({
            fullName: 'María López',
            documentNumber: '44556677',
          }),
        }),
      );
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('muestra mensaje de alerta claro si el backend responde con error 401', async () => {
    vi.spyOn(inquiriesClient, 'completeQuickInquiry').mockRejectedValue(
      new inquiriesClient.InquiryCommandError(401, {
        code: 'UNAUTHORIZED',
        detail: 'Sesión no válida',
      }),
    );

    render(
      <CompleteQuickInquiryModal
        idToken="token-invalido"
        inquiryId="inq-quick-1"
        version={1}
        companyId="comp-1"
        branchId="branch-1"
        initialPhone="+51999888777"
        initialName="María López"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());

    fireEvent.change(screen.getByLabelText(/Destino del viaje/i), { target: { value: 'Cusco' } });
    fireEvent.change(screen.getByLabelText(/Número documento/i), { target: { value: '44556677' } });

    fireEvent.click(screen.getByRole('button', { name: /Completar y pasar a Registrada/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Sesión no válida|401/i);
    });
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('Fiorella 18-dic: orden cliente, días, destino, transmisión y envía requestedTransmission', async () => {
    vi.spyOn(inquiriesClient, 'completeQuickInquiry').mockResolvedValue({
      id: 'inq-quick-2',
      status: 'REGISTRADA',
      channel: 'WHATSAPP',
      version: 2,
      companyId: 'comp-1',
      customerId: 'cust-1',
      touristUse: true,
      destination: null,
      estimatedDays: null,
      travelStartDate: null,
      createdAt: new Date().toISOString(),
    });
    render(
      <CompleteQuickInquiryModal
        inquiryId="inq-quick-2"
        version={1}
        companyId="comp-1"
        branchId="branch-1"
        initialName="María López"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());

    const ordered = [
      screen.getByLabelText(/Nombre completo del cliente/i),
      screen.getByLabelText(/Días estimados/i),
      screen.getByLabelText(/Destino del viaje/i),
      screen.getByLabelText(/¿Transmisión\?/i),
    ];
    for (let index = 0; index < ordered.length - 1; index += 1) {
      expect(ordered[index].compareDocumentPosition(ordered[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }

    fireEvent.change(screen.getByLabelText(/Destino del viaje/i), { target: { value: 'Cusco' } });
    fireEvent.change(screen.getByLabelText(/Número documento/i), { target: { value: '44556677' } });
    fireEvent.change(screen.getByLabelText(/¿Transmisión\?/i), { target: { value: 'MANUAL' } });
    fireEvent.click(screen.getByRole('button', { name: /Completar y pasar a Registrada/i }));

    await waitFor(() =>
      expect(inquiriesClient.completeQuickInquiry).toHaveBeenCalledWith(
        'mock-firebase-id-token',
        'inq-quick-2',
        1,
        expect.objectContaining({ requestedTransmission: 'MANUAL' }),
      ),
    );
  });
});
