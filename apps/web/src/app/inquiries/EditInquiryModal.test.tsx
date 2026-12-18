import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EditInquiryModal } from './EditInquiryModal';
import { buildInquiryChanges } from './inquiries-edit-client';
import { InquiryCommandError, type InquirySummary } from './inquiries-client';

const updateInquiryMock = vi.fn();
vi.mock('./inquiries-edit-client', async () => ({
  ...(await vi.importActual<typeof import('./inquiries-edit-client')>('./inquiries-edit-client')),
  updateInquiry: (...args: unknown[]) => updateInquiryMock(...args),
}));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));

const inquiry: InquirySummary = {
  id: 'con-1',
  status: 'REGISTRADA',
  channel: 'WHATSAPP',
  version: 7,
  companyId: 'c1',
  branchId: 'b1',
  customerId: 'cust-1',
  touristUse: true,
  createdAt: '2026-09-16T00:00:00Z',
  destination: 'Ayacucho',
  estimatedDays: 3,
  travelStartDate: '2099-10-10',
  partySize: 2,
  isDirtRoad: false,
  contactName: 'Maria',
  contactPhone: '999111222',
  inquiryDetails: 'Pide cotización',
};

const onClose = vi.fn();
const onSuccess = vi.fn();
const renderModal = () =>
  render(<EditInquiryModal inquiry={inquiry} companyId="c1" branchId="b1" onClose={onClose} onSuccess={onSuccess} />);

describe('EditInquiryModal (T11)', () => {
  beforeEach(() => {
    updateInquiryMock.mockReset();
    onClose.mockReset();
    onSuccess.mockReset();
  });

  it('precarga los valores y envía solo los campos modificados con la versión cargada', async () => {
    updateInquiryMock.mockResolvedValue({ ...inquiry, version: 8 });
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Destino del viaje *')).toHaveValue('Ayacucho');
    fireEvent.change(screen.getByLabelText('Destino del viaje *'), { target: { value: '  Cusco ' } });
    fireEvent.change(screen.getByLabelText('Días estimados'), { target: { value: '5' } });
    fireEvent.click(screen.getByLabelText('Ruta incluye trocha'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(updateInquiryMock).toHaveBeenCalledWith('tok', 'con-1', 7, 'c1', 'b1', {
      destination: 'Cusco',
      estimatedDays: 5,
      isDirtRoad: true,
    });
  });

  it('no permite guardar con el destino vacío ni sin cambios', async () => {
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay cambios para guardar.');
    fireEvent.change(screen.getByLabelText('Destino del viaje *'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('El destino del viaje es obligatorio.')).toBeInTheDocument();
    expect(updateInquiryMock).not.toHaveBeenCalled();
  });

  it('rechaza días no enteros o menores que 1 antes de llamar al API', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Días estimados'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText(/días estimados deben ser un entero/)).toBeInTheDocument();
    expect(updateInquiryMock).not.toHaveBeenCalled();
  });

  it('muestra el mensaje traducido si el API rechaza (422 INQUIRY_NOT_TRANSITIONABLE) y no cierra', async () => {
    updateInquiryMock.mockRejectedValue(new InquiryCommandError(422, { code: 'INQUIRY_NOT_TRANSITIONABLE' }));
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Destino del viaje *'), { target: { value: 'Cusco' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText(/ya no se puede editar/)).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('buildInquiryChanges ignora lo que no cambió', () => {
    const form = {
      channel: 'WHATSAPP', destination: 'Ayacucho', estimatedDays: '3', travelStartDate: '2099-10-10', partySize: '2',
      touristUse: true, isDirtRoad: false, contactName: 'Maria', contactPhone: '999111222', inquiryDetails: 'Pide cotización',
    };
    expect(buildInquiryChanges(inquiry, form)).toEqual({});
    expect(buildInquiryChanges(inquiry, { ...form, channel: 'LLAMADA', contactPhone: '988' })).toEqual({
      channel: 'LLAMADA',
      contactPhone: '988',
    });
  });
  it('buildInquiryChanges envía null al vaciar un campo opcional y omite el que no se toca', () => {
    const form = {
      channel: 'WHATSAPP', destination: 'Ayacucho', estimatedDays: '3', travelStartDate: '2099-10-10', partySize: '2',
      touristUse: true, isDirtRoad: false, contactName: 'Maria', contactPhone: '999111222', inquiryDetails: 'Pide cotización',
    };
    expect(
      buildInquiryChanges(inquiry, {
        ...form, contactPhone: '  ', inquiryDetails: '', travelStartDate: '', partySize: '',
      }),
    ).toEqual({ contactPhone: null, inquiryDetails: null, travelStartDate: null, partySize: null });
    expect(buildInquiryChanges(inquiry, { ...form, contactName: '' })).toEqual({ contactName: null });
  });

  it('ofrece los canales nuevos (Oficina, TikTok, Instagram, Facebook), oculta REDES en consultas nuevas y lo conserva si es legado', async () => {
    updateInquiryMock.mockResolvedValue({ ...inquiry, channel: 'TIKTOK', version: 8 });
    const { unmount } = renderModal();

    const select = screen.getByLabelText('Canal de contacto') as HTMLSelectElement;
    const values = Array.from(select.options).map((o) => o.value);
    expect(values).toEqual(expect.arrayContaining(['WHATSAPP', 'LLAMADA', 'OFICINA', 'TIKTOK', 'INSTAGRAM', 'FACEBOOK', 'PRESENCIAL', 'WEB']));
    expect(values).not.toContain('REDES');

    fireEvent.change(select, { target: { value: 'TIKTOK' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(updateInquiryMock).toHaveBeenCalledWith('tok', 'con-1', 7, 'c1', 'b1', { channel: 'TIKTOK' }));

    unmount();
    render(
      <EditInquiryModal
        inquiry={{ ...inquiry, channel: 'REDES' }}
        companyId="c1"
        branchId="b1"
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );
    const legacySelect = screen.getByLabelText('Canal de contacto') as HTMLSelectElement;
    expect(legacySelect.value).toBe('REDES');
    expect(Array.from(legacySelect.options).map((o) => o.value)).toContain('REDES');
  });

  it('Fiorella 18-dic: el orden es contacto, días, personas, destino, fecha y transmisión', async () => {
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());
    const ordered = [
      screen.getByLabelText('Nombre de contacto'),
      screen.getByLabelText('Días estimados'),
      screen.getByLabelText('Personas'),
      screen.getByLabelText('Destino del viaje *'),
      screen.getByLabelText('Fecha de viaje'),
      screen.getByLabelText('¿Transmisión? (Mecánica o Automática)'),
    ];
    for (let index = 0; index < ordered.length - 1; index += 1) {
      expect(ordered[index].compareDocumentPosition(ordered[index + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('envía requestedTransmission al elegir la transmisión y null al volver a «Sin preferencia»', async () => {
    updateInquiryMock.mockResolvedValue({ ...inquiry, version: 8 });
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('destination-loading')).not.toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('¿Transmisión? (Mecánica o Automática)'), { target: { value: 'MANUAL' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(updateInquiryMock).toHaveBeenCalledWith('tok', 'con-1', 7, 'c1', 'b1', { requestedTransmission: 'MANUAL' });
  });

  it('buildInquiryChanges compara la transmisión pedida', () => {
    const form = {
      channel: 'WHATSAPP', destination: 'Ayacucho', estimatedDays: '3', travelStartDate: '2099-10-10', partySize: '2',
      touristUse: true, isDirtRoad: false, contactName: 'Maria', contactPhone: '999111222', inquiryDetails: 'Pide cotización',
    };
    const withAuto = { ...inquiry, requestedTransmission: 'AUTOMATIC' as const };
    expect(buildInquiryChanges(withAuto, { ...form, requestedTransmission: 'AUTOMATIC' })).toEqual({});
    expect(buildInquiryChanges(withAuto, { ...form, requestedTransmission: '' })).toEqual({ requestedTransmission: null });
    expect(buildInquiryChanges(inquiry, { ...form, requestedTransmission: 'MANUAL' })).toEqual({ requestedTransmission: 'MANUAL' });
  });
});
