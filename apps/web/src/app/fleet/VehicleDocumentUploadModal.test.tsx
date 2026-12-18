import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VehicleDocumentUploadModal } from './VehicleDocumentUploadModal';

const sessionMock = vi.fn();
const saveMock = vi.fn();
const gcsMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({ currentUser: { getIdToken: vi.fn().mockResolvedValue('tok') } }),
}));
vi.mock('./fleet-client', async () => {
  const actual = await vi.importActual<typeof import('./fleet-client')>('./fleet-client');
  return { ...actual, uploadPhotoToGcs: (...args: unknown[]) => gcsMock(...args) };
});
vi.mock('./vehicle-documents-client', async () => {
  const actual = await vi.importActual<typeof import('./vehicle-documents-client')>('./vehicle-documents-client');
  return {
    ...actual,
    requestVehicleDocumentUploadSession: (...args: unknown[]) => sessionMock(...args),
    saveVehicleDocument: (...args: unknown[]) => saveMock(...args),
  };
});

function makeFile(type: string, size = 100) {
  const file = new File(['x'], 'doc.bin', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function setup(type: 'SOAT' | 'PROPERTY_CARD' = 'SOAT') {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(<VehicleDocumentUploadModal vehicleId="veh-1" companyId="co-1" branchId="br-1" type={type} replacing={false} onClose={onClose} onSaved={onSaved} />);
  return { onClose, onSaved };
}

function pick(file: File) {
  fireEvent.change(screen.getByTestId('vehicle-doc-file'), { target: { files: [file] } });
}

describe('VehicleDocumentUploadModal', () => {
  beforeEach(() => {
    sessionMock.mockReset().mockResolvedValue({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
    saveMock.mockReset().mockResolvedValue(undefined);
    gcsMock.mockReset().mockResolvedValue(undefined);
  });

  it('muestra la leyenda de formato y peso máximo', () => {
    setup();
    expect(screen.getByText('(PDF, JPG, PNG o WEBP, máx. 10 MB)')).toBeInTheDocument();
  });

  it('exige archivo', () => {
    setup();
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    expect(screen.getByTestId('vehicle-doc-error')).toHaveTextContent('Selecciona el archivo');
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('exige la fecha de vencimiento para el SOAT', () => {
    setup('SOAT');
    pick(makeFile('application/pdf'));
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    expect(screen.getByTestId('vehicle-doc-error')).toHaveTextContent('fecha de vencimiento es obligatoria');
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('rechaza un tipo de archivo no permitido sin pedir la sesión', () => {
    setup('PROPERTY_CARD');
    pick(makeFile('image/gif'));
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    expect(screen.getByTestId('vehicle-doc-error')).toHaveTextContent('PDF, JPG, PNG o WEBP');
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('rechaza un archivo de más de 10 MB sin pedir la sesión', () => {
    setup('PROPERTY_CARD');
    pick(makeFile('application/pdf', 10 * 1024 * 1024 + 1));
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    expect(screen.getByTestId('vehicle-doc-error')).toHaveTextContent('10 MB');
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('la tarjeta de propiedad se sube sin fecha de vencimiento', async () => {
    const { onSaved, onClose } = setup('PROPERTY_CARD');
    pick(makeFile('application/pdf'));
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(saveMock.mock.calls[0][3]).not.toHaveProperty('expiresAt');
    expect(onSaved).toHaveBeenCalled();
  });

  it('sube el SOAT: sesión, PUT a GCS y registro con la fecha', async () => {
    const { onSaved, onClose } = setup('SOAT');
    pick(makeFile('application/pdf', 500));
    fireEvent.change(screen.getByTestId('vehicle-doc-expires'), { target: { value: '2027-05-10' } });
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sessionMock).toHaveBeenCalledWith('tok', 'veh-1', {
      companyId: 'co-1',
      branchId: 'br-1',
      type: 'SOAT',
      contentType: 'application/pdf',
      sizeBytes: 500,
    });
    expect(gcsMock).toHaveBeenCalledWith('https://gcs/up', expect.any(File));
    expect(saveMock).toHaveBeenCalledWith('tok', 'veh-1', 'SOAT', {
      companyId: 'co-1',
      branchId: 'br-1',
      objectUrl: 'https://gcs/obj',
      contentType: 'application/pdf',
      fileName: 'doc.bin',
      expiresAt: '2027-05-10',
    });
    expect(onSaved).toHaveBeenCalled();
  });

  it('muestra el error del API y no cierra el modal', async () => {
    saveMock.mockRejectedValue(new Error('Indica la fecha de vencimiento del documento.'));
    const { onClose } = setup('SOAT');
    pick(makeFile('application/pdf'));
    fireEvent.change(screen.getByTestId('vehicle-doc-expires'), { target: { value: '2027-05-10' } });
    fireEvent.click(screen.getByTestId('vehicle-doc-submit'));
    expect(await screen.findByTestId('vehicle-doc-error')).toHaveTextContent('Indica la fecha');
    expect(onClose).not.toHaveBeenCalled();
  });
});
