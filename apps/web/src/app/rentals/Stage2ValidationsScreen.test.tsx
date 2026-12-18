import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Stage2ValidationsScreen } from './Stage2ValidationsScreen';
import { clearPermissions, setPermissions } from '../../test/permissions';

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));

// ── mocks de infraestructura ────────────────────────────────────────────────

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

const useRentalWizardMock = vi.fn();
vi.mock('./useRentalWizard', () => ({
  useRentalWizard: () => useRentalWizardMock(),
}));

const optionalVideoDurationMock = vi.hoisted(() => vi.fn<() => Promise<number | null>>());
vi.mock('../shared/video-duration', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../shared/video-duration')>();
  return {
    ...actual,
    measureOptionalVideoDuration: (file: File) => actual.measureOptionalVideoDuration(file, optionalVideoDurationMock),
  };
});

const registerAlcoholTestMock = vi.fn();
const requestSessionMock = vi.fn();
const uploadGcsMock = vi.fn();
const recordEvidenceMock = vi.fn();
vi.mock('./rentals-client', async () => {
  const actual = await vi.importActual<typeof import('./rentals-client')>('./rentals-client');
  return {
    ...actual,
    registerAlcoholTest: (...args: unknown[]) => registerAlcoholTestMock(...args),
    requestEvidenceUploadSession: (...args: unknown[]) => requestSessionMock(...args),
    uploadEvidenceToGcs: (...args: unknown[]) => uploadGcsMock(...args),
    recordEvidence: (...args: unknown[]) => recordEvidenceMock(...args),
  };
});

function confirmManualChecks() {
  fireEvent.click(screen.getByLabelText('Aprobación del análisis de información de verificación manual'));
}

/** Ola 2 (T3): el video de la prueba es obligatorio con cualquier resultado. */
function attachVideo(file = new File(['v'], 'prueba.mp4', { type: 'video/mp4' })) {
  fireEvent.change(screen.getByLabelText(/Video de la prueba del alcoholímetro/), { target: { files: [file] } });
}

/** Ola 2 (T3): con resultado favorable el documento del MTC es obligatorio. */
function attachMtcDocument(file = new File(['m'], 'consulta-mtc.pdf', { type: 'application/pdf' })) {
  fireEvent.change(screen.getByLabelText(/Documento de la consulta al MTC/), { target: { files: [file] } });
}

/** Deja el formulario favorable completo: resultado, hora, MTC confirmado, documento MTC y video. */
function fillFavorable() {
  fireEvent.click(screen.getByLabelText('Favorable'));
  fireEvent.change(screen.getByLabelText(/Fecha y hora de la prueba/), { target: { value: '2024-01-01T10:30' } });
  confirmManualChecks();
  attachMtcDocument();
  attachVideo();
}

function mockUploadsOk() {
  requestSessionMock.mockResolvedValue({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
  uploadGcsMock.mockResolvedValue(undefined);
  recordEvidenceMock.mockResolvedValue({});
}

// ── fixtures ────────────────────────────────────────────────────────────────

const baseRental = {
  id: 'rent-1',
  status: 'VALIDATION',
  customerName: 'Maria Quispe',
  customerDocNumber: '12345678',
  vehicleBrand: 'Toyota',
  vehicleModel: 'Hilux',
  vehiclePlate: 'D0Y-704',
  alcoholTestResult: null,
  version: 2,
};

const baseContext = {
  companyId: 'c1',
  companyName: 'VeloxRent',
  branchId: 'b1',
  branchName: 'Sede Central',
};

function makeWizard(overrides?: Record<string, unknown>) {
  return {
    id: 'rent-1',
    state: 'READY' as const,
    rental: baseRental,
    context: baseContext,
    getIdToken: vi.fn().mockResolvedValue('tok'),
    setRental: vi.fn(),
    reload: vi.fn(),
    ...overrides,
  };
}

function renderScreen() {
  return render(
    <MemoryRouter
      initialEntries={[
        { pathname: '/alquileres/rent-1/entrega-02', state: baseContext },
      ]}
    >
      <Routes>
        <Route path="/alquileres/:id/entrega-02" element={<Stage2ValidationsScreen />} />
        <Route path="/alquileres/:id/entrega-03" element={<div>etapa 3</div>} />
        <Route path="/alquileres" element={<div>bandeja</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

// ── suite ───────────────────────────────────────────────────────────────────

describe('Stage2ValidationsScreen (ENTREGA-02 / ALQ-04)', () => {
  beforeEach(() => {
    clearPermissions();
    registerAlcoholTestMock.mockReset();
    requestSessionMock.mockReset();
    uploadGcsMock.mockReset();
    recordEvidenceMock.mockReset();
    optionalVideoDurationMock.mockReset();
    optionalVideoDurationMock.mockResolvedValue(null);
    useRentalWizardMock.mockReset();
  });

  // ── estado: carga ─────────────────────────────────────────────────────────

  it('muestra mensaje de carga cuando state es LOADING', () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ state: 'LOADING', rental: null, context: null }));
    renderScreen();
    expect(screen.getByText(/Cargando expediente/)).toBeInTheDocument();
  });

  // ── estado: error ─────────────────────────────────────────────────────────

  it('muestra mensaje de error cuando state es RECOVERABLE_ERROR', () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ state: 'RECOVERABLE_ERROR', rental: null, context: null }));
    renderScreen();
    expect(screen.getByText(/No pudimos cargar el expediente/)).toBeInTheDocument();
  });

  it('muestra mensaje de error cuando state es NOT_FOUND (sesión vencida o recurso ausente)', () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ state: 'NOT_FOUND', rental: null, context: null }));
    renderScreen();
    expect(screen.getByText(/No pudimos cargar el expediente/)).toBeInTheDocument();
  });

  // ── estado: nominal ───────────────────────────────────────────────────────

  it('renderiza el formulario de alcoholímetro en estado READY', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(screen.getByText(/Resultado del alcoholímetro/)).toBeInTheDocument();
    expect(screen.getByLabelText('Favorable')).toBeInTheDocument();
    expect(screen.getByLabelText('Desfavorable')).toBeInTheDocument();
  });

  it('aclara los umbrales del alcoholímetro y llama «Observaciones» al campo de notas', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(screen.getByTestId('alcohol-thresholds-hint')).toHaveTextContent(/menor o igual a 0,5 g\/L/);
    expect(screen.getByTestId('alcohol-thresholds-hint')).toHaveTextContent(/mayor a 0,5 g\/L/);
    expect(screen.getByLabelText('Observaciones')).toBeInTheDocument();
  });

  it('Continuar está deshabilitado sin resultado ni hora', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });

  // ── validación: resultado + hora habilitan Continuar ─────────────────────

  it('Continuar se habilita solo cuando el resultado es FAVORABLE, hay hora, MTC confirmado, documento MTC y video', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();

    fireEvent.click(screen.getByLabelText('Favorable'));
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled(); // aún falta la hora

    fireEvent.change(screen.getByLabelText(/Fecha y hora de la prueba/), { target: { value: '2024-01-01T10:30' } });
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled(); // falta MTC

    confirmManualChecks();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled(); // falta el documento MTC y el video

    attachMtcDocument();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled(); // falta el video

    attachVideo();
    expect(screen.getByRole('button', { name: 'Continuar' })).not.toBeDisabled();
  });

  it('Ola 2: la casilla de MTC sin el documento adjunto no alcanza para continuar', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fireEvent.click(screen.getByLabelText('Favorable'));
    fireEvent.change(screen.getByLabelText(/Fecha y hora de la prueba/), { target: { value: '2024-01-01T10:30' } });
    confirmManualChecks();
    attachVideo();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    expect(screen.getByTestId('validations-pending-hint')).toHaveTextContent(/documento de la consulta/);
  });

  it('Ola 2: el paso 2 ya no pide RENIEC ni su excepción (pasó a la evaluación notarial del paso 3)', () => {
    setPermissions(['RENTAL.APPROVE_NOTARY_EXCEPTION']);
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(screen.queryByText(/Consulta RENIEC/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Excepción de Gerencia/)).not.toBeInTheDocument();
    clearPermissions();
  });

  it.each([['Desfavorable'], ['Se negó']])(
    'con «%s» pide la foto (obligatoria) y el video del alcoholímetro, sin hora, y bloquea el botón hasta adjuntarlos',
    (label) => {
      useRentalWizardMock.mockReturnValue(makeWizard());
      renderScreen();

      fireEvent.click(screen.getByLabelText(label));
      expect(screen.queryByLabelText(/Fecha y hora de la prueba/)).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Foto de la prueba del alcoholímetro/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' })).toBeDisabled();

      const file = new File(['x'], 'prueba.jpg', { type: 'image/jpeg' });
      fireEvent.change(screen.getByLabelText(/Foto de la prueba del alcoholímetro/), { target: { files: [file] } });
      expect(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' })).toBeDisabled(); // falta el video

      attachVideo();
      expect(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' })).not.toBeDisabled();
    },
  );

  it('sube el video y la foto con la zona ALCOHOL_TEST y luego registra el resultado desfavorable (sin hora)', async () => {
    const setRentalMock = vi.fn();
    useRentalWizardMock.mockReturnValue(makeWizard({ setRental: setRentalMock }));
    mockUploadsOk();
    registerAlcoholTestMock.mockResolvedValue({ ...baseRental, status: 'CANCELLED', version: 3 });
    renderScreen();

    fireEvent.click(screen.getByLabelText('Desfavorable'));
    const file = new File(['x'], 'prueba.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText(/Foto de la prueba del alcoholímetro/), { target: { files: [file] } });
    attachVideo();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' }));

    await waitFor(() => expect(registerAlcoholTestMock).toHaveBeenCalled());
    expect(requestSessionMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'VIDEO', 'ALCOHOL_TEST', 'video/mp4', 1);
    expect(requestSessionMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'ALCOHOL_TEST', 'image/jpeg', 1);
    expect(recordEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'VIDEO', 'ALCOHOL_TEST', 'https://gcs/obj');
    expect(recordEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'ALCOHOL_TEST', 'https://gcs/obj');
    expect(registerAlcoholTestMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 2, 'DESFAVORABLE', undefined, undefined);
    expect(setRentalMock).toHaveBeenCalled();
  });

  it('H13: acepta una foto PNG del alcoholímetro y muestra UploadHint', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock.mockResolvedValue({ ...baseRental, status: 'CANCELLED', version: 3 });
    renderScreen();
    fireEvent.click(screen.getByLabelText('Se negó'));
    expect(screen.getByTestId('upload-hint-RENTAL_EVIDENCE_PHOTO')).toHaveTextContent('(JPG, PNG o WebP · máx. 12 MB)');
    expect(screen.getByTestId('upload-hint-ALCOHOL_TEST_VIDEO')).toHaveTextContent('(MP4 o WebM · máx. 200 MB)');
    const file = new File(['x'], 'prueba.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText(/Foto de la prueba del alcoholímetro/), { target: { files: [file] } });
    attachVideo();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' }));
    await waitFor(() =>
      expect(requestSessionMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'ALCOHOL_TEST', 'image/png', 1),
    );
  });

  it('rechaza una foto que no es JPG/PNG/WebP sin llamar al API', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fireEvent.click(screen.getByLabelText('Se negó'));
    const file = new File(['x'], 'prueba.gif', { type: 'image/gif' });
    fireEvent.change(screen.getByLabelText(/Foto de la prueba del alcoholímetro/), { target: { files: [file] } });
    attachVideo();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' }));
    expect(await screen.findByText('Formato no admitido (image/gif); se permiten JPG, PNG o WebP.')).toBeInTheDocument();
    expect(requestSessionMock).not.toHaveBeenCalled();
  });

  it('rechaza un video que no es MP4/WebM sin llamar al API', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fillFavorable();
    attachVideo(new File(['v'], 'prueba.avi', { type: 'video/x-msvideo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Formato no admitido (video/x-msvideo); se permiten MP4 o WebM.')).toBeInTheDocument();
    expect(requestSessionMock).not.toHaveBeenCalled();
    expect(registerAlcoholTestMock).not.toHaveBeenCalled();
  });

  it('rechaza un video de más de 200 MB sin llamar al API', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fillFavorable();
    const big = new File(['v'], 'prueba.mp4', { type: 'video/mp4' });
    Object.defineProperty(big, 'size', { value: 200 * 1024 * 1024 + 1 });
    attachVideo(big);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Pesa 200.0 MB; el máximo es 200 MB.')).toBeInTheDocument();
    expect(requestSessionMock).not.toHaveBeenCalled();
  });

  it('rechaza un documento MTC con un formato no admitido sin llamar al API', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fillFavorable();
    expect(screen.getByTestId('upload-hint-MTC_DOCUMENT')).toHaveTextContent('(PDF, JPG, PNG o WebP · máx. 12 MB)');
    attachMtcDocument(new File(['m'], 'consulta.docx', { type: 'application/msword' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(
      await screen.findByText('Formato no admitido (application/msword); se permiten PDF, JPG, PNG o WebP.'),
    ).toBeInTheDocument();
    expect(requestSessionMock).not.toHaveBeenCalled();
  });

  it('traduce ALCOHOL_TEST_PHOTO_REQUIRED a un mensaje de negocio', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    requestSessionMock.mockResolvedValue({ uploadUrl: 'u', objectUrl: 'o' });
    uploadGcsMock.mockResolvedValue(undefined);
    recordEvidenceMock.mockResolvedValue({});
    registerAlcoholTestMock.mockRejectedValue(new RentalCommandError(422, { code: 'ALCOHOL_TEST_PHOTO_REQUIRED', detail: 'raw' }));
    renderScreen();
    fireEvent.click(screen.getByLabelText('Desfavorable'));
    fireEvent.change(screen.getByLabelText(/Foto de la prueba del alcoholímetro/), {
      target: { files: [new File(['x'], 'p.jpg', { type: 'image/jpeg' })] },
    });
    attachVideo();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar y cancelar el alquiler' }));
    expect(await screen.findByText(/Falta la foto de la prueba del alcoholímetro/)).toBeInTheDocument();
  });

  it.each([
    ['ALCOHOL_TEST_VIDEO_REQUIRED', /Falta el video de la prueba del alcoholímetro/],
    ['MTC_ATTACHMENT_REQUIRED', /Falta el documento de la consulta al MTC/],
  ])('traduce %s a un mensaje de negocio', async (code, expected) => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock.mockRejectedValue(new RentalCommandError(422, { code, detail: 'raw' }));
    renderScreen();
    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(expected)).toBeInTheDocument();
  });

  it('favorable: sube el video y el documento MTC (zona MTC) y registra solo la confirmación de MTC', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock.mockResolvedValue({ ...baseRental, status: 'NOTARY_EVALUATION', version: 3 });
    renderScreen();
    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('etapa 3')).toBeInTheDocument();
    expect(requestSessionMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'VIDEO', 'ALCOHOL_TEST', 'video/mp4', 1);
    expect(requestSessionMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'MTC', 'application/pdf', 1);
    expect(recordEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'VIDEO', 'ALCOHOL_TEST', 'https://gcs/obj');
    expect(recordEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'MTC', 'https://gcs/obj');
    // La foto de la prueba solo se pide con resultado desfavorable.
    expect(requestSessionMock).not.toHaveBeenCalledWith(
      'tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'ALCOHOL_TEST', expect.anything(), expect.anything(),
    );
  });

  it('si el registro falla después de subir, el reintento no vuelve a subir los adjuntos', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock
      .mockRejectedValueOnce(new RentalCommandError(409, { code: 'RENTAL_VERSION_CONFLICT', detail: 'x' }))
      .mockResolvedValueOnce({ ...baseRental, status: 'NOTARY_EVALUATION', version: 3 });
    renderScreen();
    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText(/El alquiler cambió mientras lo editabas/)).toBeInTheDocument();
    expect(requestSessionMock).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('etapa 3')).toBeInTheDocument();
    expect(requestSessionMock).toHaveBeenCalledTimes(2);
  });

  // ── guardado: submit exitoso ──────────────────────────────────────────────

  it('navega a etapa 3 y llama a setRental cuando registerAlcoholTest resuelve', async () => {
    const setRentalMock = vi.fn();
    useRentalWizardMock.mockReturnValue(makeWizard({ setRental: setRentalMock }));
    mockUploadsOk();
    registerAlcoholTestMock.mockResolvedValue({ ...baseRental, status: 'NOTARY_EVALUATION', version: 3 });

    renderScreen();

    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('etapa 3')).toBeInTheDocument();
    expect(setRentalMock).toHaveBeenCalled();
    expect(registerAlcoholTestMock).toHaveBeenCalledWith(
      'tok',
      'rent-1',
      'c1',
      'b1',
      2,
      'FAVORABLE',
      expect.stringContaining('10:30'),
      { mtcVerified: true },
    );
  });

  // ── error de API ──────────────────────────────────────────────────────────

  it('muestra el mensaje del RentalCommandError cuando el comando rechaza', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock.mockRejectedValue(
      new RentalCommandError(409, { code: 'VERSION_MISMATCH', detail: 'Conflicto de versión detectado' }),
    );

    renderScreen();

    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('Conflicto de versión detectado')).toBeInTheDocument();
  });

  it('muestra mensaje genérico cuando el error no es RentalCommandError', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock.mockRejectedValue(new Error('Network error'));

    renderScreen();

    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText(/No pudimos registrar la validación/)).toBeInTheDocument();
  });

  it('W7: el video del alcoholímetro envía durationSeconds (p. ej. 30 s) y sigue exento del mínimo de 5 min', async () => {
    optionalVideoDurationMock.mockResolvedValue(29.8);
    useRentalWizardMock.mockReturnValue(makeWizard());
    mockUploadsOk();
    registerAlcoholTestMock.mockResolvedValue({});

    renderScreen();

    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() =>
      expect(recordEvidenceMock).toHaveBeenCalledWith(
        'tok',
        'rent-1',
        'c1',
        'b1',
        'VIDEO',
        'ALCOHOL_TEST',
        'https://gcs/obj',
        undefined,
        30,
      ),
    );
    expect(await screen.findByText('etapa 3')).toBeInTheDocument();
  });

  it('W9: muestra «Guardando…» deshabilitado y estado de progreso mientras Continuar sube archivos y guarda', async () => {
    let resolveUpload!: () => void;
    requestSessionMock.mockResolvedValue({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
    uploadGcsMock.mockImplementation(() => new Promise<void>((resolve) => { resolveUpload = resolve; }));
    recordEvidenceMock.mockResolvedValue({});
    registerAlcoholTestMock.mockResolvedValue({ ...baseRental, status: 'NOTARY_EVALUATION', version: 3 });

    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();

    fillFavorable();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    const savingBtn = await screen.findByRole('button', { name: 'Guardando…' });
    expect(savingBtn).toBeDisabled();
    expect(screen.getByTestId('stage2-saving-progress')).toHaveTextContent(/Subiendo video/);

    uploadGcsMock.mockResolvedValue(undefined);
    resolveUpload();
    expect(await screen.findByText('etapa 3')).toBeInTheDocument();
  });

  it('W10: aclara que la identidad (biométrico con notaría, o RENIEC sin notaría) se completa en el paso 3', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    confirmManualChecks();
    expect(screen.getByTestId('stage2-identity-step3-hint')).toHaveTextContent(
      'La verificación de identidad (biométrico con notaría, o RENIEC sin notaría) se completa en el paso 3.',
    );
    fireEvent.click(screen.getByLabelText('Favorable'));
    expect(screen.getByTestId('validations-pending-hint')).toHaveTextContent(
      /identidad \(biométrico con notaría, o RENIEC sin notaría\) se completa en el paso 3/,
    );
  });

});
