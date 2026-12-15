import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Stage1DocumentsScreen } from './Stage1DocumentsScreen';

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));

const getRentalMock = vi.fn();
const validateDocumentsMock = vi.fn();
const requestUploadSessionMock = vi.fn();
const uploadFileToGcsMock = vi.fn();
const recordRentalDocumentMock = vi.fn();
const listRentalDocumentsMock = vi.fn();

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('./rentals-client', async () => {
  const actual = await vi.importActual<typeof import('./rentals-client')>('./rentals-client');
  return {
    ...actual,
    getRental: (...args: unknown[]) => getRentalMock(...args),
    validateDocuments: (...args: unknown[]) => validateDocumentsMock(...args),
    requestRentalDocumentUploadSession: (...args: unknown[]) => requestUploadSessionMock(...args),
    uploadFileToGcs: (...args: unknown[]) => uploadFileToGcsMock(...args),
    recordRentalDocument: (...args: unknown[]) => recordRentalDocumentMock(...args),
    listRentalDocuments: (...args: unknown[]) => listRentalDocumentsMock(...args),
  };
});

const baseRental = {
  id: 'rent-1',
  status: 'DRAFT',
  customerName: 'Maria Quispe',
  customerDocNumber: '12345678',
  vehicleBrand: 'Toyota',
  vehicleModel: 'Hilux',
  vehiclePlate: 'D0Y-704',
  version: 1,
};

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/alquileres/rent-1/entrega-01', state: { companyId: 'c1', companyName: 'VeloxRent', branchId: 'b1', branchName: 'Sede Central' } },
      ]}
    >
      <Routes>
        <Route path="/alquileres/:id/entrega-01" element={<Stage1DocumentsScreen />} />
        <Route path="/alquileres/:id/entrega-02" element={<div>etapa 2</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('Stage1DocumentsScreen (ENTREGA-01)', () => {
  beforeEach(() => {
    getRentalMock.mockReset();
    validateDocumentsMock.mockReset();
    requestUploadSessionMock.mockReset();
    uploadFileToGcsMock.mockReset();
    recordRentalDocumentMock.mockReset();
    listRentalDocumentsMock.mockReset().mockResolvedValue([]);

    requestUploadSessionMock.mockResolvedValue({ uploadUrl: 'https://gcs.example/upload', objectUrl: 'https://gcs.example/obj' });
    uploadFileToGcsMock.mockResolvedValue(undefined);
    recordRentalDocumentMock.mockResolvedValue({});
  });

  async function upload(container: HTMLElement, rowLabel: RegExp, n: number) {
    const row = screen.getByText(rowLabel).closest('div') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Subir' }));
    const file = new File(['content'], 'doc.pdf', { type: 'application/pdf' });
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(recordRentalDocumentMock).toHaveBeenCalledTimes(n));
  }

  it('peruano: exige licencia, DNI y recibo (los tres obligatorios) y envia los booleanos por campo', async () => {
    getRentalMock.mockResolvedValue(baseRental);
    validateDocumentsMock.mockResolvedValue({ ...baseRental, status: 'VALIDATION', version: 2 });

    const { container } = renderScreen();

    expect(await screen.findByText(/Maria Quispe/)).toBeInTheDocument();
    expect(screen.getByText('Recibo de servicio: agua, luz o gas')).toBeInTheDocument();
    expect(screen.queryByText(/opcional/i)).not.toBeInTheDocument();
    const continueButton = screen.getByRole('button', { name: 'Continuar' });
    expect(continueButton).toBeDisabled();

    await upload(container, /Licencia de conducir vigente \(anverso\)/, 1);
    expect(requestUploadSessionMock).toHaveBeenCalledWith(
      'fake-id-token', 'rent-1', 'c1', 'b1', 'LICENSE_FRONT', 'application/pdf', expect.any(Number),
    );
    expect(continueButton).toBeDisabled(); // falta el reverso de la licencia
    await upload(container, /Licencia de conducir vigente \(reverso\)/, 2);
    expect(requestUploadSessionMock).toHaveBeenCalledWith(
      'fake-id-token', 'rent-1', 'c1', 'b1', 'LICENSE_BACK', 'application/pdf', expect.any(Number),
    );
    await upload(container, /^DNI \(anverso\)$/, 3);
    expect(requestUploadSessionMock).toHaveBeenCalledWith(
      'fake-id-token', 'rent-1', 'c1', 'b1', 'DNI_FRONT', 'application/pdf', expect.any(Number),
    );
    expect(continueButton).toBeDisabled(); // falta el reverso del DNI y el comprobante de domicilio
    await upload(container, /^DNI \(reverso\)$/, 4);
    expect(requestUploadSessionMock).toHaveBeenCalledWith(
      'fake-id-token', 'rent-1', 'c1', 'b1', 'DNI_BACK', 'application/pdf', expect.any(Number),
    );
    expect(continueButton).toBeDisabled(); // aun falta el comprobante de domicilio

    await upload(container, /Recibo de servicio: agua, luz o gas/, 5);
    expect(requestUploadSessionMock).toHaveBeenCalledWith(
      'fake-id-token', 'rent-1', 'c1', 'b1', 'UTILITY_BILL', 'application/pdf', expect.any(Number),
    );
    await waitFor(() => expect(continueButton).not.toBeDisabled());

    fireEvent.click(continueButton);

    expect(await screen.findByText('etapa 2')).toBeInTheDocument();
    expect(validateDocumentsMock).toHaveBeenCalledWith('fake-id-token', 'rent-1', 'c1', 'b1', 1, {
      identityDocumentValid: true,
      driverLicenseValid: true,
      addressOrStayProofValid: true,
    });
  });

  it('extranjero: pasaporte + CE + licencia + constancia de hospedaje, y la fecha de ingreso como dato informativo', async () => {
    const foreign = {
      ...baseRental,
      customerDocNumber: 'X1234567',
      customerNationality: 'EXTRANJERO',
      requiredDocuments: [
        { code: 'PASAPORTE', label: 'Pasaporte', kind: 'DOCUMENT', field: 'passportValid' },
        { code: 'CARNE_EXTRANJERIA', label: 'Carné de extranjería (CE)', kind: 'DOCUMENT', field: 'foreignerCardValid' },
        { code: 'LICENCIA_CONDUCIR', label: 'Licencia de conducir vigente', kind: 'DOCUMENT', field: 'driverLicenseValid' },
        { code: 'CONSTANCIA_HOSPEDAJE', label: 'Constancia de hospedaje', kind: 'DOCUMENT', field: 'addressOrStayProofValid' },
        { code: 'FECHA_INGRESO', label: 'Fecha de ingreso al país', kind: 'DATA', field: null },
      ],
    };
    getRentalMock.mockResolvedValue(foreign);
    validateDocumentsMock.mockResolvedValue({ ...foreign, status: 'VALIDATION', version: 2 });

    const { container } = renderScreen();
    expect(await screen.findByText(/Maria Quispe/)).toBeInTheDocument();
    expect(screen.getByTestId('doc-data-FECHA_INGRESO')).toBeInTheDocument();
    expect(screen.queryByText(/^DNI/)).not.toBeInTheDocument();

    await upload(container, /Licencia de conducir vigente \(anverso\)/, 1);
    await upload(container, /Licencia de conducir vigente \(reverso\)/, 2);
    await upload(container, /^Pasaporte \*$/, 3);
    // CR-08: basta pasaporte O CE; aún falta la constancia de hospedaje.
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    await upload(container, /Constancia de hospedaje/, 4);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText('etapa 2');
    expect(validateDocumentsMock.mock.calls[0][5]).toEqual({
      passportValid: true,
      foreignerCardValid: false,
      driverLicenseValid: true,
      addressOrStayProofValid: true,
    });
  });

  it('pedido 2.2: DNI y licencia piden anverso y reverso; el recibo un solo archivo; Continuar solo con todo subido', async () => {
    getRentalMock.mockResolvedValue(baseRental);
    renderScreen();
    await screen.findByText(/Maria Quispe/);
    expect(screen.getByText('DNI (anverso)')).toBeInTheDocument();
    expect(screen.getByText('DNI (reverso)')).toBeInTheDocument();
    expect(screen.getByText('Licencia de conducir vigente (anverso)')).toBeInTheDocument();
    expect(screen.getByText('Licencia de conducir vigente (reverso)')).toBeInTheDocument();
    expect(screen.getByText('Recibo de servicio: agua, luz o gas')).toBeInTheDocument();
    expect(screen.getByText(/DNI azul o electrónico/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Subir' })).toHaveLength(5);
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });

  it('muestra los documentos faltantes cuando el back responde 422 DOCUMENTS_INCOMPLETE', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    getRentalMock.mockResolvedValue(baseRental);
    validateDocumentsMock.mockRejectedValue(
      new RentalCommandError(422, { code: 'DOCUMENTS_INCOMPLETE', missingDocuments: ['RECIBO_AGUA_LUZ'] }),
    );
    const { container } = renderScreen();
    await screen.findByText(/Maria Quispe/);
    await upload(container, /Licencia de conducir vigente \(anverso\)/, 1);
    await upload(container, /Licencia de conducir vigente \(reverso\)/, 2);
    await upload(container, /^DNI \(anverso\)$/, 3);
    await upload(container, /^DNI \(reverso\)$/, 4);
    await upload(container, /Recibo de servicio: agua, luz o gas/, 5);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(/Faltan documentos requeridos: Recibo de servicio: agua, luz o gas/)).toBeInTheDocument();
  });

  it('O-49: para persona natural, el chip de Persona jurídica está deshabilitado y muestra tooltip y explicación', async () => {
    getRentalMock.mockResolvedValue({
      ...baseRental,
      customerDocumentType: 'DNI',
    });
    renderScreen();
    await screen.findByText(/Maria Quispe/);
    const juridicaChip = screen.getByTestId('driver-type-juridica');
    expect(juridicaChip).toBeDisabled();
    expect(juridicaChip).toHaveAttribute('title', 'Solo para clientes con RUC (persona jurídica)');
    expect(screen.getByTestId('natural-no-own-driver')).toHaveTextContent(/Solo para clientes con RUC/i);
  });

  it('O-54: para persona jurídica (RUC), no pisa la elección del operador y muestra el set jurídico', async () => {
    const legalRental = {
      ...baseRental,
      customerName: 'Empresa Prueba SAC',
      customerDocNumber: '20999999991',
      customerDocumentType: 'RUC',
      requiredDocuments: [
        { code: 'FICHA_RUC', label: 'Ficha RUC o vigencia de poder', kind: 'DOCUMENT', field: 'rucSheetValid' },
        { code: 'DNI_CONDUCTOR', label: 'DNI del conductor', kind: 'DOCUMENT', field: 'driverIdentityValid' },
        { code: 'LICENCIA_CONDUCIR', label: 'Licencia del conductor', kind: 'DOCUMENT', field: 'driverLicenseValid' },
        { code: 'ADENDA', label: 'Adenda de persona jurídica', kind: 'DOCUMENT', field: 'addendumValid' },
      ],
    };
    getRentalMock.mockResolvedValue(legalRental);
    renderScreen();
    await screen.findByText(/Empresa Prueba SAC/);
    const juridicaChip = screen.getByTestId('driver-type-juridica');
    expect(juridicaChip).not.toBeDisabled();
    const titularChip = screen.getByTestId('driver-type-titular');
    expect(titularChip).not.toBeDisabled();

    // El operador puede hacer click en Titular sin que un useEffect lo fuerce a JURIDICA
    fireEvent.click(titularChip);
    expect(titularChip).toHaveAttribute('aria-pressed', 'true');
    expect(juridicaChip).toHaveAttribute('aria-pressed', 'false');

    // El operador puede elegir Persona jurídica
    fireEvent.click(juridicaChip);
    expect(juridicaChip).toHaveAttribute('aria-pressed', 'true');
    expect(titularChip).toHaveAttribute('aria-pressed', 'false');

    // Muestra los 4 documentos del set jurídico
    expect(screen.getByText(/Ficha RUC o vigencia de poder/i)).toBeInTheDocument();
    // DNI y licencia llevan un casillero por lado (pedido 2.2).
    expect(screen.getByText('DNI del conductor (anverso)')).toBeInTheDocument();
    expect(screen.getByText('DNI del conductor (reverso)')).toBeInTheDocument();
    expect(screen.getByText('Licencia del conductor (anverso)')).toBeInTheDocument();
    expect(screen.getByText('Licencia del conductor (reverso)')).toBeInTheDocument();
    expect(screen.getByText(/Adenda de persona jurídica/i)).toBeInTheDocument();
  });

  it('B1 / O-17: fallo de red al continuar no avanza a etapa 2, muestra mensaje con reintento y conserva los documentos subidos', async () => {
    getRentalMock.mockResolvedValue(baseRental);
    validateDocumentsMock.mockRejectedValue(new Error('Network error'));

    const { container } = renderScreen();
    await screen.findByText(/Maria Quispe/);
    await upload(container, /Licencia de conducir vigente \(anverso\)/, 1);
    await upload(container, /Licencia de conducir vigente \(reverso\)/, 2);
    await upload(container, /^DNI \(anverso\)$/, 3);
    await upload(container, /^DNI \(reverso\)$/, 4);
    await upload(container, /Recibo de servicio: agua, luz o gas/, 5);

    const continueBtn = screen.getByRole('button', { name: 'Continuar' });
    expect(continueBtn).not.toBeDisabled();
    fireEvent.click(continueBtn);

    // No navega a la siguiente etapa
    expect(screen.queryByText('etapa 2')).not.toBeInTheDocument();

    // Muestra mensaje de error y botón de reintento
    expect(await screen.findByText('No se pudo guardar, intenta de nuevo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();

    // Conserva los documentos subidos
    expect(container.querySelectorAll('svg[class*="checkDone"]')).toHaveLength(5);
  });

  it('A1 + B: muestra UploadHint, valida formato antes de pedir upload-url y muestra como Presente los 5 docs reutilizados desde Reserva', async () => {
    getRentalMock.mockResolvedValue(baseRental);
    listRentalDocumentsMock.mockResolvedValue([
      { id: 'd1', rentalId: 'rent-1', documentType: 'DNI_FRONT', objectUrl: 'gs://b/1.pdf', createdAt: '' },
      { id: 'd2', rentalId: 'rent-1', documentType: 'DNI_BACK', objectUrl: 'gs://b/2.pdf', createdAt: '' },
      { id: 'd3', rentalId: 'rent-1', documentType: 'LICENSE_FRONT', objectUrl: 'gs://b/3.pdf', createdAt: '' },
      { id: 'd4', rentalId: 'rent-1', documentType: 'LICENSE_BACK', objectUrl: 'gs://b/4.pdf', createdAt: '' },
      { id: 'd5', rentalId: 'rent-1', documentType: 'UTILITY_BILL', objectUrl: 'gs://b/5.pdf', createdAt: '' },
    ]);

    renderScreen();
    await screen.findByText(/Maria Quispe/);

    expect(screen.getByTestId('upload-hint-CUSTOMER_DOCUMENT')).toHaveTextContent('(PDF, JPG, PNG o WebP · máx. 20 MB)');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continuar' })).toBeEnabled());
    expect(screen.queryAllByRole('button', { name: 'Subir' })).toHaveLength(0);
    expect(screen.getByTestId('doc-status-DNI:FRONT')).toHaveTextContent('Presente');
    expect(screen.getByTestId('doc-status-DNI:BACK')).toHaveTextContent('Presente');
    expect(screen.getByTestId('doc-status-LICENCIA_CONDUCIR:FRONT')).toHaveTextContent('Presente');
    expect(screen.getByTestId('doc-status-LICENCIA_CONDUCIR:BACK')).toHaveTextContent('Presente');
    expect(screen.getByTestId('doc-status-RECIBO_AGUA_LUZ')).toHaveTextContent('Presente');
  });

  it('B: rechaza archivos de formato no permitido antes de llamar a upload-url', async () => {
    getRentalMock.mockResolvedValue(baseRental);
    const { container } = renderScreen();
    await screen.findByText(/Maria Quispe/);

    const row = screen.getByText(/^DNI \(anverso\)$/).closest('div') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Subir' }));
    const badFile = new File(['zip'], 'archivo.zip', { type: 'application/zip' });
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [badFile] } });

    expect(await screen.findByText(/Formato no admitido/)).toBeInTheDocument();
    expect(requestUploadSessionMock).not.toHaveBeenCalled();
  });
});
