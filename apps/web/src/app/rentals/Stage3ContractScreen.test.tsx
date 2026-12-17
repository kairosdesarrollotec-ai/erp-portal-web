import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Stage3ContractScreen } from './Stage3ContractScreen';
import { RentalCommandError } from './rentals-client';
import { clearPermissions, setPermissions } from '../../test/permissions';

// ── mocks de infraestructura ────────────────────────────────────────────────

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'user@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('fake-id-token') },
  }),
}));

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));

const useRentalWizardMock = vi.fn();
vi.mock('./useRentalWizard', () => ({
  useRentalWizard: () => useRentalWizardMock(),
}));

const mfaRequestMock = vi.fn();
vi.mock('../auth/useMfaStepUp', async () => {
  const actual = await vi.importActual<typeof import('../auth/useMfaStepUp')>('../auth/useMfaStepUp');
  return {
    ...actual,
    useMfaStepUp: () => ({
      request: (...args: unknown[]) => mfaRequestMock(...args),
      challenge: { isOpen: false, state: 'READY' as const, requirePassword: true, onConfirm: vi.fn(), onCancel: vi.fn() },
    }),
  };
});

const evaluateNotaryMock = vi.fn();
const approveNotaryExceptionMock = vi.fn();
const formalizeContractMock = vi.fn();
const getContractTemplateMock = vi.fn();
const setCompanyDriverDailyRateMock = vi.fn();
const requestUploadSessionMock = vi.fn();
const uploadFileToGcsMock = vi.fn();
const recordRentalDocumentMock = vi.fn();
const listCompanyBankAccountsMock = vi.fn();
const getRentalFileMock = vi.fn();
const getNotaryScheduleMock = vi.fn();
// Adjuntos del paso 3: el servidor falso guarda lo que se registra y lo devuelve en el listado.
const listRentalEvidenceMock = vi.fn();
const requestEvidenceUploadSessionMock = vi.fn();
const uploadEvidenceToGcsMock = vi.fn();
const recordEvidenceMock = vi.fn();
const deleteRentalEvidenceMock = vi.fn();
let evidenceStore: { id: string; type: string; zone: string; uploadedAt: string }[] = [];

vi.mock('./rentals-client', async () => {
  const actual = await vi.importActual<typeof import('./rentals-client')>('./rentals-client');
  return {
    ...actual,
    evaluateNotary: (...args: unknown[]) => evaluateNotaryMock(...args),
    approveNotaryException: (...args: unknown[]) => approveNotaryExceptionMock(...args),
    formalizeContract: (...args: unknown[]) => formalizeContractMock(...args),
    getContractTemplate: (...args: unknown[]) => getContractTemplateMock(...args),
    setCompanyDriverDailyRate: (...args: unknown[]) => setCompanyDriverDailyRateMock(...args),
    requestRentalDocumentUploadSession: (...args: unknown[]) => requestUploadSessionMock(...args),
    uploadFileToGcs: (...args: unknown[]) => uploadFileToGcsMock(...args),
    recordRentalDocument: (...args: unknown[]) => recordRentalDocumentMock(...args),
    listCompanyBankAccounts: (...args: unknown[]) => listCompanyBankAccountsMock(...args),
    getRentalFile: (...args: unknown[]) => getRentalFileMock(...args),
    getNotarySchedule: (...args: unknown[]) => getNotaryScheduleMock(...args),
    listRentalEvidence: (...args: unknown[]) => listRentalEvidenceMock(...args),
    requestEvidenceUploadSession: (...args: unknown[]) => requestEvidenceUploadSessionMock(...args),
    uploadEvidenceToGcs: (...args: unknown[]) => uploadEvidenceToGcsMock(...args),
    recordEvidence: (...args: unknown[]) => recordEvidenceMock(...args),
    deleteRentalEvidence: (...args: unknown[]) => deleteRentalEvidenceMock(...args),
  };
});

// ── fixtures ────────────────────────────────────────────────────────────────

const mandatoryEvaluation = {
  id: 'ne-1',
  policyVersion: 1,
  result: 'MANDATORY' as const,
  reason: 'Modelo Hilux requiere notaría obligatoria (BR-ALQ-003)',
  evaluatedAt: '2024-01-01T00:00:00Z',
  approvedBy: null,
  justification: null,
};

const thirdPathEvaluation = {
  id: 'ne-2',
  policyVersion: 1,
  result: 'THIRD_PATH_ELIGIBLE' as const,
  reason: 'Elegible para tercer camino pendiente de aprobación',
  evaluatedAt: '2024-01-01T00:00:00Z',
  approvedBy: null,
  justification: null,
};

const baseRental = {
  id: 'rent-1',
  status: 'NOTARY_EVALUATION',
  customerName: 'Carlos Vega',
  customerDocNumber: '87654321',
  vehicleBrand: 'Chevrolet',
  vehicleModel: 'Colorado',
  vehiclePlate: 'A1B-234',
  alcoholTestResult: 'FAVORABLE',
  version: 3,
  notaryEvaluation: mandatoryEvaluation,
  contract: null,
  deposit: null,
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
        { pathname: '/alquileres/rent-1/entrega-03', state: baseContext },
      ]}
    >
      <Routes>
        <Route path="/alquileres/:id/entrega-03" element={<Stage3ContractScreen />} />
        <Route path="/alquileres/:id/entrega-04" element={<div>etapa 4</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function templateSelection(overrides?: Record<string, unknown>) {
  return {
    variant: { holderType: 'NATURAL', withCompanyDriver: false },
    requestedType: 'RENTAL_CONTRACT_NATURAL',
    fallbackUsed: false,
    template: { id: 't1', type: 'RENTAL_CONTRACT_NATURAL', name: 'Contrato persona natural' },
    ...overrides,
  };
}

const bankAccounts = [
  { id: 'acc-1', bankName: 'BCP', accountNumber: '191-0000001-0-11', cci: null },
  { id: 'acc-2', bankName: 'BBVA', accountNumber: '0011-0000-02', cci: null },
];

/** Ola 2: cuentas destino de la empresa y monto de alquiler del expediente (450) que usa el paso 3. */
/** Bloque F4: horario de la notaría (Lun–Vie 08:30–13:00 y 15:00–19:00, Sáb 09:00–13:00) con la notaría abierta o cerrada. */
function notaryScheduleResponse(closed = false) {
  return {
    notaryName: 'Notaría Carmen Vilchez',
    timezone: 'America/Lima',
    summary: 'Lun–Vie 08:30–13:00 y 15:00–19:00 · Sáb 09:00–13:00',
    windows: [1, 2, 3, 4, 5].flatMap((dayOfWeek) => [
      { dayOfWeek, startTime: '08:30', endTime: '13:00' },
      { dayOfWeek, startTime: '15:00', endTime: '19:00' },
    ]).concat([{ dayOfWeek: 6, startTime: '09:00', endTime: '13:00' }]),
    evaluation: {
      evaluatedAt: '2026-12-16T15:00:00.000Z',
      isOpen: !closed,
      reasonCode: closed ? ('HORARIO_NOTARIA_NO_COINCIDE' as const) : ('OPEN' as const),
      closedReason: closed ? 'refrigerio' : null,
      holidayDescription: null,
      nextAvailableSlot: closed ? '2026-12-16T20:00:00.000Z' : null,
      nextAvailableSlotLabel: closed ? 'miércoles 16 de diciembre, 15:00' : null,
    },
  };
}

function setupCollectionMocks() {
  getNotaryScheduleMock.mockReset();
  getNotaryScheduleMock.mockResolvedValue(notaryScheduleResponse(false));
  listCompanyBankAccountsMock.mockReset();
  getRentalFileMock.mockReset();
  listCompanyBankAccountsMock.mockResolvedValue(bankAccounts);
  getRentalFileMock.mockResolvedValue({ costs: { rentalTotal: 450 } });
  setupEvidenceMocks();
}

function setupEvidenceMocks(initial: typeof evidenceStore = []) {
  evidenceStore = [...initial];
  listRentalEvidenceMock.mockReset();
  requestEvidenceUploadSessionMock.mockReset();
  uploadEvidenceToGcsMock.mockReset();
  recordEvidenceMock.mockReset();
  deleteRentalEvidenceMock.mockReset();
  listRentalEvidenceMock.mockImplementation(async () => [...evidenceStore]);
  requestEvidenceUploadSessionMock.mockResolvedValue({ uploadUrl: 'https://gcs/ev', objectUrl: 'gs://bucket/ev' });
  uploadEvidenceToGcsMock.mockResolvedValue(undefined);
  recordEvidenceMock.mockImplementation(async (_t, _id, _c, _b, type: string, zone: string) => {
    evidenceStore.push({ id: `ev-${evidenceStore.length + 1}`, type, zone, uploadedAt: '2026-12-01T15:00:00Z' });
    return {};
  });
  deleteRentalEvidenceMock.mockImplementation(async (_t, _r, evidenceId: string) => {
    evidenceStore = evidenceStore.filter((item) => item.id !== evidenceId);
  });
}

const sheetFile = () => new File(['%PDF'], 'hoja-biometrico.pdf', { type: 'application/pdf' });
const reniecFile = () => new File(['png'], 'constancia.png', { type: 'image/png' });

/** Sube un adjunto del paso 3 desde el input oculto de la zona y espera a que quede registrado. */
async function attachStep3(zone: 'BIOMETRIC_SHEET' | 'RENIEC_RECORD', file: File) {
  fireEvent.change(screen.getByTestId(`stage3-attachment-input-${zone}`), { target: { files: [file] } });
  await waitFor(() => expect(screen.getByTestId(`stage3-attachment-status-${zone}`)).toHaveTextContent('Adjunta'));
}

/** Espera a que termine la primera consulta del listado de adjuntos (sin ella el botón Evaluar sigue bloqueado). */
async function waitForAttachmentsLoaded() {
  await waitFor(() => expect(listRentalEvidenceMock).toHaveBeenCalled());
}

const voucherFile = () => new File(['v'], 'voucher.png', { type: 'image/png' });

/** Ola 2 (30-nov): el pago del alquiler es obligatorio en el paso 3 (monto, metodo y comprobante; W0: sin cuenta destino). */
async function fillRentPayment() {
  const rent = screen.getByTestId('rent-payment-proof-form');
  fireEvent.change(within(rent).getByLabelText(/Monto pagado/), { target: { value: '450.00' } });
  fireEvent.change(within(rent).getByLabelText(/Nº de operación/), { target: { value: 'OP-RENT-1' } });
  fireEvent.change(within(rent).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
}

/** Decision 22-oct #8: con diferencia a cobrar hay que registrar el comprobante de la garantia; desde la Ola 2 tambien el del alquiler. */
async function fillPaymentProof() {
  const guarantee = screen.queryByTestId('payment-proof-form');
  if (guarantee) {
    fireEvent.change(within(guarantee).getByLabelText(/Nº de operación/), { target: { value: 'OP-123' } });
    fireEvent.change(within(guarantee).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
  }
  await fillRentPayment();
}

function setupUploadMocks() {
  requestUploadSessionMock.mockReset();
  uploadFileToGcsMock.mockReset();
  recordRentalDocumentMock.mockReset();
  requestUploadSessionMock.mockResolvedValue({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
  uploadFileToGcsMock.mockResolvedValue(undefined);
  recordRentalDocumentMock.mockResolvedValue({ id: 'doc-77' });
}

// ── suite ───────────────────────────────────────────────────────────────────

describe('Stage3ContractScreen (ENTREGA-03 / ALQ-07 + ALQ-08)', () => {
  beforeEach(() => {
    window.sessionStorage.clear(); // V-15: el borrador de ENTREGA-03 no debe filtrarse entre tests
    evaluateNotaryMock.mockReset();
    approveNotaryExceptionMock.mockReset();
    formalizeContractMock.mockReset();
    mfaRequestMock.mockReset();
    setupUploadMocks();
    setupCollectionMocks();
    getContractTemplateMock.mockReset();
    getContractTemplateMock.mockResolvedValue(templateSelection());
    useRentalWizardMock.mockReset();
    clearPermissions();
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

  // ── estado: nominal con evaluación ya resuelta ────────────────────────────

  it('renderiza la evaluación notarial y el formulario de contrato cuando notaryEvaluation ya existe', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();

    expect(screen.getByText('Notaría obligatoria')).toBeInTheDocument();
    expect(screen.getByText(/BR-ALQ-003/)).toBeInTheDocument();
    // Decisión 2026-12-01: el paso 3 ya no captura firma digital (el contrato se firma en papel).
    expect(screen.queryByLabelText(/Área de firma digital/)).not.toBeInTheDocument();
    expect(screen.getByTestId('fingerprint-taken-checkbox')).toBeInTheDocument();
  });

  it('"Formalizar y continuar" está deshabilitado sin huella ni monto', () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeDisabled();
  });

  // ── estado: evaluación en curso (notaryEvaluation === null) ───────────────

  it('evalua la notaría al pulsar "Evaluar notaría" cuando notaryEvaluation no existe', async () => {
    const rentalSinEval = { ...baseRental, notaryEvaluation: null };
    evaluateNotaryMock.mockResolvedValue({
      rental: { ...rentalSinEval, notaryEvaluation: mandatoryEvaluation, version: 4 },
      evaluation: mandatoryEvaluation,
    });
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));

    renderScreen();

    // La evaluacion ya no es automatica: primero se registra (o no) la biometria y luego se evalua.
    expect(evaluateNotaryMock).not.toHaveBeenCalled();
    // A-01: sin marcar la biometría el botón está deshabilitado.
    expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
    // Paso 3 (1-dic): tampoco alcanza la casilla; falta adjuntar la hoja del biométrico.
    await waitForAttachmentsLoaded();
    expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeDisabled();
    expect(screen.getByTestId('stage3-attachment-required')).toBeInTheDocument();
    await attachStep3('BIOMETRIC_SHEET', sheetFile());
    fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
    await waitFor(() => expect(evaluateNotaryMock).toHaveBeenCalled());
    expect(await screen.findByText('Notaría obligatoria')).toBeInTheDocument();
  });

  it('muestra mensaje de error si evaluateNotary falla', async () => {
    const rentalSinEval = { ...baseRental, notaryEvaluation: null };
    evaluateNotaryMock.mockRejectedValue(new Error('Network'));
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));

    renderScreen();
    fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
    await attachStep3('BIOMETRIC_SHEET', sheetFile());
    fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));

    expect(await screen.findByText(/No pudimos evaluar la matriz notarial/)).toBeInTheDocument();
  });

  // ── excepción notarial: permisos ──────────────────────────────────────────

  it('usuario sin RENTAL.APPROVE_NOTARY_EXCEPTION ve el aviso de falta de permiso cuando el resultado requiere excepción (THIRD_PATH_ELIGIBLE)', () => {
    setPermissions(['RENTAL.READ', 'RENTAL.FORMALIZE_CONTRACT']);
    const rentalThirdPath = { ...baseRental, notaryEvaluation: thirdPathEvaluation };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalThirdPath }));

    renderScreen();

    expect(screen.getByText(/No tienes permiso para aprobar o rechazar esta excepción notarial/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Aprobar excepción' })).not.toBeInTheDocument();
  });

  it('usuario con RENTAL.APPROVE_NOTARY_EXCEPTION (cualquier rol) ve el botón "Aprobar excepción" cuando el resultado es THIRD_PATH_ELIGIBLE', () => {
    setPermissions(['RENTAL.APPROVE_NOTARY_EXCEPTION']);
    const rentalThirdPath = { ...baseRental, notaryEvaluation: thirdPathEvaluation };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalThirdPath }));

    renderScreen();

    expect(screen.getByRole('button', { name: 'Aprobar excepción' })).toBeInTheDocument();
  });

  it('mientras los permisos cargan no se ofrece "Aprobar excepción"', () => {
    clearPermissions();
    const rentalThirdPath = { ...baseRental, notaryEvaluation: thirdPathEvaluation };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalThirdPath }));

    renderScreen();

    expect(screen.queryByRole('button', { name: 'Aprobar excepción' })).not.toBeInTheDocument();
  });

  // ── validación: campos necesarios para formalizar ────────────────────────

  it('"Formalizar y continuar" se habilita con huella física y monto ingresado', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();

    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();

    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeDisabled();

    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).not.toBeDisabled();
  });

  // ── confirmación: modal de confirmación ──────────────────────────────────

  it('abre el modal de confirmación al hacer clic en "Formalizar y continuar"', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();

    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Formalizar el contrato/)).toBeInTheDocument();
  });

  // ── guardado: submit exitoso ──────────────────────────────────────────────

  it('navega a etapa 4 cuando formalizeContract resuelve', async () => {
    const setRentalMock = vi.fn();
    useRentalWizardMock.mockReturnValue(makeWizard({ setRental: setRentalMock }));
    formalizeContractMock.mockResolvedValue({
      ...baseRental,
      status: 'PENDING_DELIVERY',
      version: 4,
      contract: { id: 'ct-1', documentRef: 'CONTRATO-rent-000', status: 'SIGNED', signedAt: null, createdAt: '', templateVersionId: 'v1', fingerprintTaken: true },
    });

    renderScreen();

    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));

    expect(await screen.findByText('etapa 4')).toBeInTheDocument();
    expect(setRentalMock).toHaveBeenCalled();
    expect(formalizeContractMock.mock.calls[0][11]).toBe(true);
  });

  it('con el contrato formalizado y entrega pendiente (solo lectura) ofrece «Continuar a la entrega» y navega a la etapa 4', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: { ...baseRental, status: 'PENDING_DELIVERY' } }));

    renderScreen();

    expect(screen.getByTestId('stage3-readonly-notice')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Continuar a la entrega' });
    expect(button).not.toBeDisabled();
    fireEvent.click(button);

    expect(await screen.findByText('etapa 4')).toBeInTheDocument();
    expect(formalizeContractMock).not.toHaveBeenCalled();
  });

  // ── error de API ──────────────────────────────────────────────────────────

  it('muestra el detail del RentalCommandError cuando formalizeContract rechaza', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    formalizeContractMock.mockRejectedValue(
      new RentalCommandError(422, { code: 'INVALID_STATE', detail: 'El alquiler no está en estado válido para formalizar' }),
    );

    renderScreen();

    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));

    expect(
      await screen.findByText('El alquiler no está en estado válido para formalizar'),
    ).toBeInTheDocument();
  });
  it('V-07: con MFA_RECENT_REQUIRED muestra «Verificar MFA» y reintenta la formalización con el token renovado', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    formalizeContractMock
      .mockRejectedValueOnce(new RentalCommandError(403, { code: 'MFA_RECENT_REQUIRED', detail: 'MFA requerido' }))
      .mockResolvedValueOnce({ ...baseRental, status: 'PENDING_DELIVERY', version: 4 });
    mfaRequestMock.mockResolvedValue('fresh-token');

    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Verificar MFA' }));

    await waitFor(() => expect(formalizeContractMock).toHaveBeenCalledTimes(2));
    expect(mfaRequestMock).toHaveBeenCalledTimes(1);
    expect(formalizeContractMock.mock.calls[1][0]).toBe('fresh-token');
  });

});

describe('Stage3ContractScreen - traslado de reserva y plantilla (P0-03 a, BR-DOC-003)', () => {
  const reservationRental = {
    ...baseRental,
    reservationId: 'res-1',
    reservationCredit: { reservationId: 'res-1', applied: true, reason: 'APPLIED', creditAmount: '300.00', currency: 'PEN' },
  };

  beforeEach(() => {
    window.sessionStorage.clear(); // V-15: el borrador de ENTREGA-03 no debe filtrarse entre tests
    getContractTemplateMock.mockReset();
    getContractTemplateMock.mockResolvedValue(templateSelection());
    formalizeContractMock.mockReset();
    setupUploadMocks();
    setupCollectionMocks();
    useRentalWizardMock.mockReset();
    clearPermissions();
  });

  async function fillBasics() {
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '1000' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
  }

  it('alquiler de origen Reserva muestra el desglose: total, reserva aplicada y diferencia', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: reservationRental }));
    renderScreen();
    await fillBasics();
    const box = screen.getByTestId('guarantee-breakdown');
    expect(box).toHaveTextContent('S/ 1000.00');
    expect(box).toHaveTextContent('- S/ 300.00');
    expect(box).toHaveTextContent('S/ 700.00');
  });

  it('alquiler directo cobra la garantia completa (reserva aplicada 0)', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    await fillBasics();
    const box = screen.getByTestId('guarantee-breakdown');
    expect(box).toHaveTextContent('- S/ 0.00');
    expect(box).toHaveTextContent('S/ 1000.00');
  });

  it('reserva cancelada: avisa que no traslada monto y cobra todo', async () => {
    const cancelled = {
      ...reservationRental,
      reservationCredit: { ...reservationRental.reservationCredit, applied: false, reason: 'RESERVATION_NOT_ACTIVE', creditAmount: '0.00' },
    };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: cancelled }));
    renderScreen();
    await fillBasics();
    expect(screen.getByText(/no traslada monto/)).toBeInTheDocument();
    expect(screen.getByTestId('guarantee-breakdown')).toHaveTextContent('- S/ 0.00');
  });

  it('reserva con monto distinto (S/ 450) se descuenta tal cual', async () => {
    const r = { ...reservationRental, reservationCredit: { ...reservationRental.reservationCredit, creditAmount: '450.00' } };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: r }));
    renderScreen();
    await fillBasics();
    expect(screen.getByTestId('guarantee-breakdown')).toHaveTextContent('S/ 550.00');
  });

  it('reserva mayor que la garantia: cobro 0 y nunca se muestra saldo a favor', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: reservationRental }));
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '200' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(screen.queryByTestId('reservation-credit-excess')).not.toBeInTheDocument();
    expect(screen.getByTestId('guarantee-breakdown')).toHaveTextContent('S/ 0.00');
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeEnabled();
  });

  it('traduce 400 CONTRACT_VARIANT_DRIVER_CONFLICT', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    formalizeContractMock.mockRejectedValue(new (await import('./rentals-client')).RentalCommandError(400, { code: 'CONTRACT_VARIANT_DRIVER_CONFLICT', detail: 'x' }));
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));
    expect(await screen.findByText(/variante del contrato es inconsistente/)).toBeInTheDocument();
  });

  it('el modal de confirmacion incluye el desglose', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: reservationRental }));
    renderScreen();
    await fillBasics();
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/reserva aplicada S\/ 300\.00; a cobrar ahora S\/ 700\.00/);
  });

  it('envia holderType y withCompanyDriver elegidos a formalize-contract', async () => {
    setCompanyDriverDailyRateMock.mockResolvedValue({ ...baseRental, status: 'PENDING_DELIVERY', version: 5 });
    useRentalWizardMock.mockReturnValue(makeWizard());
    getContractTemplateMock.mockResolvedValue(
      templateSelection({ template: { id: 't2', type: 'RENTAL_CONTRACT_LEGAL_DRIVER', name: 'Contrato persona jurídica con conductor' } }),
    );
    formalizeContractMock.mockResolvedValue({ ...baseRental, status: 'PENDING_DELIVERY', version: 4 });
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: 'Persona jurídica' }));
    fireEvent.click(screen.getByLabelText(/Con conductor de la empresa/));
    fireEvent.change(screen.getByLabelText('Tarifa diaria del conductor (S/)'), { target: { value: '100' } });
    await fillRentPayment();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    await screen.findByText(/Contrato de alquiler — persona jurídica con conductor/);
    await waitFor(() =>
      expect(getContractTemplateMock).toHaveBeenLastCalledWith('tok', 'rent-1', 'c1', 'b1', { holderType: 'LEGAL', withCompanyDriver: true }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));
    await screen.findByText('etapa 4');
    expect(formalizeContractMock.mock.calls[0][9]).toEqual({ holderType: 'LEGAL', withCompanyDriver: true });
    // Con conductor de la empresa NO se envia garantia (DEC-ALQ-COMPANY-DRIVER-004).
    expect(formalizeContractMock.mock.calls[0][6]).toBeNull();
    expect(formalizeContractMock.mock.calls[0][7]).toBeNull();
    expect(formalizeContractMock.mock.calls[0][11]).toBe(true);
  });

  it('con conductor de la empresa oculta el cobro de garantia y muestra el mensaje', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(screen.getByLabelText(/Garantía total \(PEN\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Con conductor de la empresa/));
    expect(screen.queryByLabelText(/Garantía total \(PEN\)/)).not.toBeInTheDocument();
    expect(screen.getByTestId('no-deposit-company-driver')).toHaveTextContent('Con conductor de la empresa no se cobra garantía');
    fireEvent.change(screen.getByLabelText('Tarifa diaria del conductor (S/)'), { target: { value: '100' } });
    await fillRentPayment();
    // formalizar exige la huella
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeEnabled());
  });

  it('con conductor de la empresa y reserva pagada no muestra saldo a favor y descuenta la reserva del alquiler (W1)', async () => {
    getRentalFileMock.mockResolvedValue({ costs: { rentalTotal: 600 } });
    useRentalWizardMock.mockReturnValue(
      makeWizard({
        rental: {
          ...baseRental,
          reservationId: 'res-1',
          reservationCredit: { reservationId: 'res-1', applicable: true, reason: 'APPLIED', amount: '300.00', currency: 'PEN' },
        },
      }),
    );
    renderScreen();
    fireEvent.click(screen.getByLabelText(/Con conductor de la empresa/));
    expect(screen.queryByTestId('reservation-credit-excess')).not.toBeInTheDocument();
    expect(screen.getByTestId('no-deposit-company-driver')).toHaveTextContent('La reserva pagada (S/ 300.00) se descuenta del alquiler.');
    const discountBox = await screen.findByTestId('rent-reservation-discount');
    expect(discountBox).toHaveTextContent('S/ 600.00');
    expect(discountBox).toHaveTextContent('- S/ 300.00');
    expect(discountBox).toHaveTextContent('S/ 300.00');
  });

  it('W1: con formato OpenAPI (applicable + amount), reserva S/ 300 sobre garantía S/ 800 muestra S/ 300 aplicada y S/ 500 a cobrar, con alquiler S/ 600 aparte', async () => {
    getRentalFileMock.mockResolvedValue({ costs: { rentalTotal: 600 } });
    useRentalWizardMock.mockReturnValue(
      makeWizard({
        rental: {
          ...baseRental,
          vehicleModel: 'Hilux',
          reservationId: 'res-1',
          requiredGuarantee: { baseAmount: '800.00', multiplier: 1, amount: '800.00' },
          reservationCredit: { reservationId: 'res-1', applicable: true, reason: 'APPLIED', amount: '300.00', currency: 'PEN' },
        },
      }),
    );
    renderScreen();
    expect(screen.queryByText(/no traslada monto/)).not.toBeInTheDocument();
    const box = screen.getByTestId('guarantee-breakdown');
    expect(box).toHaveTextContent('S/ 800.00');
    expect(box).toHaveTextContent('- S/ 300.00');
    expect(box).toHaveTextContent('S/ 500.00');
    expect(await screen.findByTestId('rent-suggested')).toHaveTextContent('S/ 600.00');
  });

  it('W1: alquiler directo con reason NO_RESERVATION no muestra el aviso de reserva cancelada', () => {
    useRentalWizardMock.mockReturnValue(
      makeWizard({
        rental: {
          ...baseRental,
          reservationId: null,
          reservationCredit: { reservationId: null, applicable: false, reason: 'NO_RESERVATION', amount: '0.00', currency: null },
        },
      }),
    );
    renderScreen();
    expect(screen.queryByText(/La reserva de origen no traslada monto/)).not.toBeInTheDocument();
  });

  it('traduce DEPOSIT_NOT_APPLICABLE_WITH_COMPANY_DRIVER', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    formalizeContractMock.mockRejectedValue(
      new (await import('./rentals-client')).RentalCommandError(422, { code: 'DEPOSIT_NOT_APPLICABLE_WITH_COMPANY_DRIVER', detail: 'x' }),
    );
    renderScreen();
    fireEvent.click(screen.getByLabelText(/Con conductor de la empresa/));
    fireEvent.change(screen.getByLabelText('Tarifa diaria del conductor (S/)'), { target: { value: '100' } });
    await fillRentPayment();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Con conductor de la empresa no se cobra garantía.');
  });

  it('avisa cuando se usa la plantilla general por falta de la especifica', async () => {
    getContractTemplateMock.mockResolvedValue(templateSelection({ fallbackUsed: true, template: { id: 'g', type: 'RENTAL_CONTRACT', name: 'Contrato general' } }));
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(await screen.findByText(/plantilla general de alquiler/)).toBeInTheDocument();
  });

  it('W2: muestra nombre genérico por tipo de titular y versión sin marca ni modelo del vehículo', async () => {
    getContractTemplateMock.mockResolvedValue(
      templateSelection({
        template: {
          id: 't13',
          type: 'RENTAL_CONTRACT_NATURAL',
          name: 'Contrato alquiler persona natural Cherry Q22 v13 (prueba develop)',
          versionNumber: 13,
        },
      }),
    );
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    const label = await screen.findByTestId('contract-template-name');
    expect(label).toHaveTextContent('Plantilla: Contrato de alquiler — persona natural (v13)');
    expect(label).not.toHaveTextContent(/Cherry|Q22|prueba develop/i);
  });

  it('sin plantilla vigente bloquea formalizar con aviso', async () => {
    getContractTemplateMock.mockResolvedValue(templateSelection({ template: null }));
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    expect(await screen.findByText(/No hay plantilla de contrato vigente/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeDisabled();
  });
});


describe('Stage3ContractScreen - comprobante de garantia, biometria y tercera via (22-oct)', () => {
  const rentalSinEval = { ...baseRental, notaryEvaluation: null };

  beforeEach(() => {
    window.sessionStorage.clear(); // V-15: el borrador de ENTREGA-03 no debe filtrarse entre tests
    getContractTemplateMock.mockReset();
    getContractTemplateMock.mockResolvedValue(templateSelection());
    formalizeContractMock.mockReset();
    setupUploadMocks();
    setupCollectionMocks();
    evaluateNotaryMock.mockReset();
    useRentalWizardMock.mockReset();
    requestUploadSessionMock.mockReset();
    uploadFileToGcsMock.mockReset();
    recordRentalDocumentMock.mockReset();
    requestUploadSessionMock.mockResolvedValue({ uploadUrl: 'https://gcs/up', objectUrl: 'https://gcs/obj' });
    uploadFileToGcsMock.mockResolvedValue(undefined);
    recordRentalDocumentMock.mockResolvedValue({ id: 'doc-77' });
    clearPermissions();
  });

  it('con notaría envía identityMode NOTARY + biometricVerified y no envía reniecVerified', async () => {
    evaluateNotaryMock.mockResolvedValue({
      rental: { ...rentalSinEval, notaryEvaluation: mandatoryEvaluation, version: 4 },
      evaluation: mandatoryEvaluation,
    });
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
    renderScreen();
    fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
    await attachStep3('BIOMETRIC_SHEET', sheetFile());
    fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
    await waitFor(() =>
      expect(evaluateNotaryMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 3, {
        identityMode: 'NOTARY',
        biometricVerified: true,
      }),
    );
    // El adjunto viajó como PHOTO en la zona BIOMETRIC_SHEET.
    expect(requestEvidenceUploadSessionMock).toHaveBeenCalledWith(
      'tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'BIOMETRIC_SHEET', 'application/pdf', expect.any(Number),
    );
    expect(recordEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'BIOMETRIC_SHEET', 'gs://bucket/ev');
  });

  describe('modalidad sin notaría (RENIEC)', () => {
    const corolla = { ...rentalSinEval, vehicleModel: 'Corolla' };

    function chooseReniec() {
      fireEvent.click(screen.getByLabelText(/Sin notaría/));
    }

    it('exige la constancia RENIEC y envía identityMode RENIEC con los campos opcionales', async () => {
      evaluateNotaryMock.mockResolvedValue({
        rental: { ...corolla, notaryEvaluation: mandatoryEvaluation, version: 4 },
        evaluation: mandatoryEvaluation,
      });
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: corolla }));
      renderScreen();
      chooseReniec();
      fireEvent.click(screen.getByLabelText(/Consulta aplicación RENIEC verificada/));
      fireEvent.change(screen.getByLabelText(/Nombre de quien verificó/), { target: { value: 'José Pariona' } });
      fireEvent.change(screen.getByLabelText(/Resultado de la verificación/), { target: { value: 'FAVORABLE' } });
      fireEvent.click(screen.getByLabelText(/Se revisaron los antecedentes/));
      await waitForAttachmentsLoaded();
      // Sin constancia no se puede evaluar.
      expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeDisabled();
      await attachStep3('RENIEC_RECORD', reniecFile());
      fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
      await waitFor(() =>
        expect(evaluateNotaryMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 3, {
          identityMode: 'RENIEC',
          reniecVerified: true,
          reniecVerifierName: 'José Pariona',
          reniecResult: 'FAVORABLE',
          backgroundCheckReviewed: true,
        }),
      );
      expect(recordEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 'PHOTO', 'RENIEC_RECORD', 'gs://bucket/ev');
    });

    it('con permiso de Gerencia la excepción exige motivo y también exige la constancia RENIEC', async () => {
      setPermissions(['RENTAL.APPROVE_NOTARY_EXCEPTION']);
      evaluateNotaryMock.mockResolvedValue({
        rental: { ...corolla, notaryEvaluation: mandatoryEvaluation, version: 4 },
        evaluation: mandatoryEvaluation,
      });
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: corolla }));
      renderScreen();
      chooseReniec();
      fireEvent.click(screen.getByLabelText(/Excepción de Gerencia \(solo RENIEC\)/));
      fireEvent.change(screen.getByLabelText(/Motivo de la excepción/), { target: { value: 'RENIEC caído' } });
      await attachStep3('RENIEC_RECORD', reniecFile());
      fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
      await waitFor(() =>
        expect(evaluateNotaryMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 3, {
          identityMode: 'RENIEC',
          reniecVerified: false,
          reniecExceptionReason: 'RENIEC caído',
        }),
      );
    });

    it('sin permiso de Gerencia no se ofrece la excepción de RENIEC', () => {
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: corolla }));
      renderScreen();
      chooseReniec();
      expect(screen.getByLabelText(/Consulta aplicación RENIEC verificada/)).toBeInTheDocument();
      expect(screen.queryByLabelText(/Excepción de Gerencia \(solo RENIEC\)/)).not.toBeInTheDocument();
    });

    it.each(['Hilux', 'Colorado', 'Verna', 'Yaris'])('con %s la modalidad sin notaría no está disponible', (model) => {
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: { ...rentalSinEval, vehicleModel: model } }));
      renderScreen();
      expect(screen.getByLabelText(/Sin notaría/)).toBeDisabled();
      expect(screen.getByTestId('reniec-mode-unavailable')).toBeInTheDocument();
      expect(screen.getByLabelText(/Verificación biométrica favorable/)).toBeInTheDocument();
    });
  });

  describe('adjuntos del paso 3', () => {
    it('rechaza en el cliente un video o un archivo de más de 12 MB sin llamar al API', async () => {
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
      renderScreen();
      await waitForAttachmentsLoaded();
      const input = screen.getByTestId('stage3-attachment-input-BIOMETRIC_SHEET');
      fireEvent.change(input, { target: { files: [new File(['v'], 'prueba.mp4', { type: 'video/mp4' })] } });
      expect(await screen.findByTestId('stage3-attachment-error')).toHaveTextContent(/No se admite video/);
      const big = new File(['x'], 'grande.pdf', { type: 'application/pdf' });
      Object.defineProperty(big, 'size', { value: 13 * 1024 * 1024 });
      fireEvent.change(input, { target: { files: [big] } });
      expect(await screen.findByTestId('stage3-attachment-error')).toHaveTextContent(/12 MB/);
      expect(requestEvidenceUploadSessionMock).not.toHaveBeenCalled();
    });

    it('un adjunto ya subido antes alcanza para re-evaluar y no obliga a resubir', async () => {
      setupEvidenceMocks([{ id: 'ev-9', type: 'PHOTO', zone: 'BIOMETRIC_SHEET', uploadedAt: '2026-12-01T14:00:00Z' }]);
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
      renderScreen();
      expect(await screen.findByTestId('stage3-attachment-status-BIOMETRIC_SHEET')).toHaveTextContent('Adjunta (1)');
      fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
      expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeEnabled();
    });

    it('permite eliminar el archivo subido por error', async () => {
      setupEvidenceMocks([{ id: 'ev-9', type: 'PHOTO', zone: 'BIOMETRIC_SHEET', uploadedAt: '2026-12-01T14:00:00Z' }]);
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
      renderScreen();
      fireEvent.click(await screen.findByRole('button', { name: /Eliminar archivo de Hoja del biométrico/ }));
      await waitFor(() => expect(deleteRentalEvidenceMock).toHaveBeenCalledWith('tok', 'rent-1', 'ev-9', 'c1', 'b1'));
      await waitFor(() => expect(screen.getByTestId('stage3-attachment-status-BIOMETRIC_SHEET')).toHaveTextContent('Pendiente'));
    });

    it('traduce el 400 INVALID_STEP3_EVIDENCE_TYPE (y degrada bien si el API viejo rechaza la zona)', async () => {
      requestEvidenceUploadSessionMock.mockRejectedValue(
        new RentalCommandError(400, { code: 'INVALID_STEP3_EVIDENCE_TYPE', detail: 'x' }),
      );
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
      renderScreen();
      await waitForAttachmentsLoaded();
      fireEvent.change(screen.getByTestId('stage3-attachment-input-BIOMETRIC_SHEET'), { target: { files: [sheetFile()] } });
      expect(await screen.findByTestId('stage3-attachment-error')).toHaveTextContent(/solo admite un PDF o una imagen/);
    });

    it('si no se puede consultar la lista no bloquea la evaluación en el cliente (el API responde el motivo)', async () => {
      listRentalEvidenceMock.mockRejectedValue(new Error('403'));
      evaluateNotaryMock.mockRejectedValue(new RentalCommandError(422, { code: 'BIOMETRIC_SHEET_REQUIRED' }));
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
      renderScreen();
      fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeEnabled());
      fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
      expect(await screen.findByText(/Falta la hoja del biométrico/)).toBeInTheDocument();
    });

    it('en CONTRACTING también se puede subir el adjunto', async () => {
      useRentalWizardMock.mockReturnValue(makeWizard({ rental: { ...baseRental, status: 'CONTRACTING' } }));
      renderScreen();
      expect(await screen.findByRole('button', { name: 'Subir archivo' })).toBeEnabled();
    });

    it('W9: muestra «Subiendo…» con progreso al subir Hoja del biométrico y «Guardando…» deshabilitado al evaluar notaría', async () => {
      let resolveUpload!: () => void;
      uploadEvidenceToGcsMock.mockImplementation(() => new Promise<void>((resolve) => { resolveUpload = resolve; }));
      let resolveEvaluate!: (v: unknown) => void;
      evaluateNotaryMock.mockImplementation(() => new Promise((resolve) => { resolveEvaluate = resolve; }));

      useRentalWizardMock.mockReturnValue(makeWizard({ rental: rentalSinEval }));
      renderScreen();
      await waitForAttachmentsLoaded();

      fireEvent.change(screen.getByTestId('stage3-attachment-input-BIOMETRIC_SHEET'), { target: { files: [sheetFile()] } });
      expect(await screen.findByTestId('stage3-attachment-progress-BIOMETRIC_SHEET')).toHaveTextContent(/Subiendo hoja del biométrico… 50%/);
      expect(screen.getByRole('button', { name: /Subiendo…/ })).toBeDisabled();

      resolveUpload();
      await waitFor(() => expect(screen.getByTestId('stage3-attachment-status-BIOMETRIC_SHEET')).toHaveTextContent('Adjunta'));

      fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
      fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
      const savingBtn = await screen.findByRole('button', { name: 'Guardando…' });
      expect(savingBtn).toBeDisabled();

      resolveEvaluate({ rental: { ...rentalSinEval, notaryEvaluation: mandatoryEvaluation, version: 4 }, evaluation: mandatoryEvaluation });
      expect(await screen.findByText('Notaría obligatoria')).toBeInTheDocument();
    });
  });

  it.each([
    ['THIRD_PATH_ELIGIBLE', /documento de responsabilidad en lugar de ir a notaría/],
    ['MANUAL_REVIEW', /Cliente antiguo sin verificación biométrica/],
    ['DOUBLE_DEPOSIT', /exige el doble de la garantía estándar/],
    ['NOTARY_STANDARD', /garantía estándar de Flota/],
    ['MANDATORY', /trámite notarial es obligatorio/],
  ])('explica el resultado %s con su significado', async (result, text) => {
    const evaluation = { ...mandatoryEvaluation, result, previousRentalsCount: 4, biometricVerified: true, biometricVerifiedBy: 'u1' };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: { ...baseRental, notaryEvaluation: evaluation } }));
    renderScreen();
    expect(screen.getByTestId('notary-explanation')).toHaveTextContent(text);
    expect(screen.getByTestId('notary-previous-rentals')).toHaveTextContent('4');
    expect(screen.getByTestId('notary-biometric')).toBeInTheDocument();
  });

  it('con DOUBLE_DEPOSIT propone la garantia exigida (x2) y avisa el calculo', async () => {
    const rental = {
      ...baseRental,
      notaryEvaluation: { ...mandatoryEvaluation, result: 'DOUBLE_DEPOSIT' },
      requiredGuarantee: { baseAmount: '500.00', multiplier: 2, amount: '1000.00' },
    };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental }));
    renderScreen();
    expect(screen.getByLabelText(/Garantía total \(PEN\)/)).toHaveValue('1000.00');
    expect(screen.getByTestId('required-guarantee')).toHaveTextContent('doble garantía: S/ 500.00 × 2 = S/ 1000.00');
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '600' } });
    expect(screen.getByText(/inferior a la garantía exigida \(S\/ 1000\.00\)/)).toBeInTheDocument();
  });

  it('muestra la marca de tercera via del vehiculo', () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: { ...baseRental, vehicleThirdPathEligible: true } }));
    renderScreen();
    expect(screen.getByTestId('vehicle-third-path-flag')).toBeInTheDocument();
  });

  it('sin comprobante no se puede formalizar; con comprobante sube el voucher y envia el pago real', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    formalizeContractMock.mockResolvedValue({ ...baseRental, status: 'PENDING_DELIVERY', version: 4 });
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeDisabled();
    expect(within(screen.getByTestId('guarantee-payment-section')).getByText('Adjunta el comprobante de pago.')).toBeInTheDocument();

    fireEvent.change(within(screen.getByTestId('guarantee-payment-section')).getByLabelText(/Método de pago/), { target: { value: 'YAPE' } });
    await fillPaymentProof();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));

    await screen.findByText('etapa 4');
    expect(requestUploadSessionMock).toHaveBeenCalledWith(
      'tok', 'rent-1', 'c1', 'b1', 'PAYMENT_VOUCHER', 'image/png', expect.any(Number),
    );
    expect(formalizeContractMock.mock.calls[0][10]).toEqual({
      method: 'YAPE',
      operationNumber: 'OP-123',
      payerName: 'Carlos Vega',
      payerIsExternalAgent: false,
      voucherDocumentId: 'doc-77',
    });
    expect(formalizeContractMock.mock.calls[0][11]).toBe(true);
    // Ola 2: el alquiler se cobra en el mismo paso, con su propio voucher y sin cuenta destino (W0).
    expect(requestUploadSessionMock).toHaveBeenCalledTimes(2);
    expect(formalizeContractMock.mock.calls[0][12]).toEqual({
      method: 'TRANSFERENCIA',
      amount: '450.00',
      currency: 'PEN',
      operationNumber: 'OP-RENT-1',
      payerName: 'Carlos Vega',
      voucherDocumentId: 'doc-77',
    });
  });

  it('agente externo exige documento y verificacion adicional', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await screen.findByText(/Contrato de alquiler — persona natural/);
    await fillPaymentProof();
    fireEvent.click(within(screen.getByTestId('guarantee-payment-section')).getByRole('button', { name: 'Paga un agente externo' }));
    fireEvent.change(screen.getByLabelText(/Nombre de quien paga/), { target: { value: 'Luis Soto' } });
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Documento del agente externo/), { target: { value: '12345678' } });
    fireEvent.click(screen.getByLabelText(/Verifiqué al agente externo/));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeEnabled());
  });

  it('si la reserva cubre toda la garantia no pide comprobante', async () => {
    const rental = {
      ...baseRental,
      reservationCredit: { reservationId: 'r', applied: true, reason: 'APPLIED', creditAmount: '500.00', currency: 'PEN' },
    };
    useRentalWizardMock.mockReturnValue(makeWizard({ rental }));
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(screen.queryByTestId('payment-proof-form')).not.toBeInTheDocument();
    await fillRentPayment();
    expect(screen.getByRole('button', { name: 'Formalizar y continuar' })).toBeEnabled();
  });

  it('traduce 422 INVALID_DEPOSIT_AMOUNT', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    useRentalWizardMock.mockReturnValue(makeWizard());
    formalizeContractMock.mockRejectedValue(new RentalCommandError(422, { code: 'INVALID_DEPOSIT_AMOUNT' }));
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar y continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));
    expect(await screen.findByText(/El monto de la garantía no es válido/)).toBeInTheDocument();
  });
});

describe('Stage3ContractScreen - dos cobros en el mismo paso (Ola 2, 30-nov)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    getContractTemplateMock.mockReset();
    getContractTemplateMock.mockResolvedValue(templateSelection());
    formalizeContractMock.mockReset();
    setupUploadMocks();
    setupCollectionMocks();
    useRentalWizardMock.mockReset();
    clearPermissions();
  });

  function prepare() {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    fireEvent.click(screen.getByTestId('fingerprint-taken-checkbox'));
    fireEvent.change(screen.getByLabelText(/Garantía total \(PEN\)/), { target: { value: '500' } });
  }

  const formalizeButton = () => screen.getByRole('button', { name: 'Formalizar y continuar' });

  async function submitFormalize() {
    fireEvent.click(formalizeButton());
    fireEvent.click(screen.getByRole('button', { name: 'Formalizar' }));
  }

  it('sin el pago del alquiler no se puede formalizar y el monto se sugiere desde el expediente', async () => {
    prepare();
    const rent = screen.getByTestId('rent-payment-proof-form');
    fireEvent.change(within(screen.getByTestId('guarantee-payment-section')).getByLabelText(/Nº de operación/), { target: { value: 'OP-123' } });
    fireEvent.change(within(screen.getByTestId('guarantee-payment-section')).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(await screen.findByTestId('rent-suggested')).toHaveTextContent('450');
    await waitFor(() => expect(within(rent).getByLabelText(/Monto pagado/)).toHaveValue('450.00'));
    expect(formalizeButton()).toBeDisabled();
  });

  it('W0: no consulta cuentas bancarias ni muestra selectores de cuenta destino y habilita formalizar sin selector', async () => {
    prepare();
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);

    expect(listCompanyBankAccountsMock).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/Cuenta destino del alquiler/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cuenta destino de la garantía/)).not.toBeInTheDocument();
    expect(screen.queryByText(/cuentas bancarias activas/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Selecciona la cuenta bancaria destino/i)).not.toBeInTheDocument();
    expect(formalizeButton()).toBeEnabled();
  });

  it('W0: sin voucher en alquiler o garantía el botón «Formalizar y continuar» sigue deshabilitado', async () => {
    prepare();
    const rent = screen.getByTestId('rent-payment-proof-form');
    const guarantee = screen.getByTestId('payment-proof-form');
    fireEvent.change(within(rent).getByLabelText(/Monto pagado/), { target: { value: '450.00' } });
    fireEvent.change(within(rent).getByLabelText(/Nº de operación/), { target: { value: 'OP-RENT-1' } });
    fireEvent.change(within(guarantee).getByLabelText(/Nº de operación/), { target: { value: 'OP-123' } });
    await screen.findByText(/Contrato de alquiler — persona natural/);

    expect(formalizeButton()).toBeDisabled();

    // Con solo el voucher del alquiler (falta el de garantía) sigue deshabilitado.
    fireEvent.change(within(rent).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    expect(formalizeButton()).toBeDisabled();

    // Con ambos vouchers se habilita.
    fireEvent.change(within(guarantee).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    await waitFor(() => expect(formalizeButton()).toBeEnabled());
  });

  it('en pago del alquiler con EFECTIVO exige voucher, pero permite omitir el nº de operación', async () => {
    prepare();
    const rent = screen.getByTestId('rent-payment-proof-form');
    const guarantee = screen.getByTestId('payment-proof-form');
    // Completar garantía válida.
    fireEvent.change(within(guarantee).getByLabelText(/Nº de operación/), { target: { value: 'OP-123' } });
    fireEvent.change(within(guarantee).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    // Alquiler en EFECTIVO sin nº de operación y sin voucher -> deshabilitado.
    fireEvent.change(within(rent).getByLabelText(/Método de pago/), { target: { value: 'EFECTIVO' } });
    fireEvent.change(within(rent).getByLabelText(/Monto pagado/), { target: { value: '450.00' } });
    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(formalizeButton()).toBeDisabled();

    // Al adjuntar voucher en EFECTIVO (sin nº de recibo) -> habilitado.
    fireEvent.change(within(rent).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    await waitFor(() => expect(formalizeButton()).toBeEnabled());
  });

  it('en pago del alquiler con TRANSFERENCIA y voucher pero sin nº de operación mantiene deshabilitado Formalizar', async () => {
    prepare();
    const rent = screen.getByTestId('rent-payment-proof-form');
    const guarantee = screen.getByTestId('payment-proof-form');
    fireEvent.change(within(guarantee).getByLabelText(/Nº de operación/), { target: { value: 'OP-123' } });
    fireEvent.change(within(guarantee).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    // Alquiler en TRANSFERENCIA con voucher pero sin nº de operación -> bloqueado.
    fireEvent.change(within(rent).getByLabelText(/Monto pagado/), { target: { value: '450.00' } });
    fireEvent.change(within(rent).getByLabelText(/Comprobante de pago/), { target: { files: [voucherFile()] } });
    await screen.findByText(/Contrato de alquiler — persona natural/);
    expect(formalizeButton()).toBeDisabled();

    // Al escribir el nº de operación -> habilitado.
    fireEvent.change(within(rent).getByLabelText(/Nº de operación/), { target: { value: 'OP-RENT-99' } });
    await waitFor(() => expect(formalizeButton()).toBeEnabled());
  });

  it('mapea 422 PAYMENT_PROOF_REQUIRED mostrando exactamente qué falta según missing', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    prepare();
    formalizeContractMock.mockRejectedValue(
      new RentalCommandError(422, {
        code: 'PAYMENT_PROOF_REQUIRED',
        detail: 'Falta el comprobante del pago del alquiler: operationNumber, voucherDocumentId.',
        missing: ['operationNumber', 'voucherDocumentId'],
      }),
    );
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    await submitFormalize();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Falta completar el comprobante del pago del alquiler: número de operación, comprobante de pago (voucher).',
    );
  });

  it('envía rentPayment y payment de garantía a formalize-contract sin campos de cuenta destino', async () => {
    prepare();
    formalizeContractMock.mockResolvedValue({ ...baseRental, status: 'PENDING_DELIVERY', version: 4 });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    await submitFormalize();
    await screen.findByText('etapa 4');
    const guaranteeBody = formalizeContractMock.mock.calls[0][10];
    const rentBody = formalizeContractMock.mock.calls[0][12];
    expect(guaranteeBody).toEqual({
      method: 'TRANSFERENCIA',
      operationNumber: 'OP-123',
      payerName: 'Carlos Vega',
      payerIsExternalAgent: false,
      voucherDocumentId: 'doc-77',
    });
    expect(rentBody).toEqual({
      method: 'TRANSFERENCIA',
      amount: '450.00',
      currency: 'PEN',
      operationNumber: 'OP-RENT-1',
      payerName: 'Carlos Vega',
      voucherDocumentId: 'doc-77',
    });
    for (const body of [guaranteeBody, rentBody]) {
      expect(body).not.toHaveProperty('destinationBankAccountId');
      expect(body).not.toHaveProperty('destinationBankName');
      expect(body).not.toHaveProperty('destinationAccountNumber');
    }
  });

  it('muestra el monto exigido cuando el alquiler cobrado es menor (INVALID_RENT_AMOUNT)', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    prepare();
    formalizeContractMock.mockRejectedValue(
      new RentalCommandError(422, {
        code: 'INVALID_RENT_AMOUNT',
        detail: 'El monto de alquiler a pagar (100.00) no puede ser menor al monto exigido (450.00).',
      }),
    );
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    await submitFormalize();
    expect(await screen.findByRole('alert')).toHaveTextContent('monto exigido (450.00)');
  });

  it('traduce RENT_PAYMENT_REQUIRED', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    prepare();
    formalizeContractMock.mockRejectedValue(new RentalCommandError(422, { code: 'RENT_PAYMENT_REQUIRED' }));
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    await submitFormalize();
    expect(await screen.findByRole('alert')).toHaveTextContent('Falta registrar el pago del alquiler');
  });

  it('el confirmar muestra el cobro del alquiler', async () => {
    prepare();
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    fireEvent.click(formalizeButton());
    expect(screen.getByTestId('confirm-rent-amount')).toHaveTextContent('450');
  });

  it('al reintentar no vuelve a subir los comprobantes ya subidos', async () => {
    const { RentalCommandError } = await import('./rentals-client');
    prepare();
    formalizeContractMock
      .mockRejectedValueOnce(new RentalCommandError(409, { code: 'RENTAL_STATE_CONFLICT', detail: 'conflicto' }))
      .mockResolvedValue({ ...baseRental, status: 'PENDING_DELIVERY', version: 4 });
    await fillPaymentProof();
    await screen.findByText(/Contrato de alquiler — persona natural/);
    await submitFormalize();
    await screen.findByRole('alert');
    expect(requestUploadSessionMock).toHaveBeenCalledTimes(2);
    await submitFormalize();
    await screen.findByText('etapa 4');
    expect(requestUploadSessionMock).toHaveBeenCalledTimes(2);
    expect(formalizeContractMock).toHaveBeenCalledTimes(2);
  });
  it('tras una reapertura de Gerencia avisa que el cliente debe dar huella de nuevo', async () => {
    getRentalFileMock.mockResolvedValue({ costs: { rentalTotal: 450 }, revalidationRequired: { contract: true } });
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    expect(await screen.findByTestId('contract-reopened-notice')).toHaveTextContent(/número de contrato anterior quedó anulado/);
  });

  it('sin reapertura no muestra el aviso', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard());
    renderScreen();
    await screen.findByTestId('rent-suggested');
    expect(screen.queryByTestId('contract-reopened-notice')).not.toBeInTheDocument();
  });
});

describe('Stage3ContractScreen · horario de la notaría (Bloque F4, 15-dic-2026)', () => {
  const corollaSinEval = { ...baseRental, vehicleModel: 'Corolla', notaryEvaluation: null };
  const coloradoSinEval = { ...baseRental, vehicleModel: 'Colorado', notaryEvaluation: null };

  beforeEach(() => {
    window.sessionStorage.clear();
    getContractTemplateMock.mockReset();
    getContractTemplateMock.mockResolvedValue(templateSelection());
    formalizeContractMock.mockReset();
    setupUploadMocks();
    setupCollectionMocks();
    evaluateNotaryMock.mockReset();
    useRentalWizardMock.mockReset();
    clearPermissions();
  });

  it('con la notaría abierta muestra el horario y no bloquea la evaluación', async () => {
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: corollaSinEval }));
    renderScreen();
    expect(await screen.findByTestId('notary-open-message')).toHaveTextContent(/garantía estándar/);
    expect(screen.getByTestId('notary-schedule-summary')).toHaveTextContent(/08:30–13:00 y 15:00–19:00/);
    expect(screen.queryByTestId('notary-closed-message')).not.toBeInTheDocument();
  });

  it('si el personal cambia la fecha/hora, evaluate-notary envía attendanceAt con offset de Lima', async () => {
    evaluateNotaryMock.mockResolvedValue({
      rental: { ...corollaSinEval, notaryEvaluation: mandatoryEvaluation, version: 4 },
      evaluation: mandatoryEvaluation,
    });
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: corollaSinEval }));
    renderScreen();
    await screen.findByTestId('notary-open-message');
    fireEvent.change(screen.getByTestId('notary-attendance-input'), { target: { value: '2026-12-16T10:00' } });
    fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
    await waitForAttachmentsLoaded();
    await attachStep3('BIOMETRIC_SHEET', sheetFile());
    fireEvent.click(screen.getByRole('button', { name: 'Evaluar notaría' }));
    await waitFor(() =>
      expect(evaluateNotaryMock).toHaveBeenCalledWith('tok', 'rent-1', 'c1', 'b1', 3, {
        identityMode: 'NOTARY',
        biometricVerified: true,
        attendanceAt: '2026-12-16T10:00:00-05:00',
      }),
    );
  });

  it('con la notaría cerrada y vehículo no prohibido bloquea «con notaría» y ofrece reprogramar o doble garantía', async () => {
    getNotaryScheduleMock.mockResolvedValue(notaryScheduleResponse(true));
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: corollaSinEval }));
    renderScreen();
    expect(await screen.findByTestId('notary-closed-message')).toHaveTextContent(/no atiende en ese horario \(refrigerio\)/);
    expect(screen.getByTestId('notary-closed-message')).toHaveTextContent(/Próxima ventana disponible: miércoles 16 de diciembre, 15:00/);
    fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
    await waitForAttachmentsLoaded();
    await attachStep3('BIOMETRIC_SHEET', sheetFile());
    expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeDisabled();
    expect(screen.getByTestId('notary-closed-blocks-evaluation')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar doble garantía (sin notaría)' }));
    expect(await screen.findByTestId('notary-double-deposit-requested')).toBeInTheDocument();
    expect(screen.queryByTestId('notary-closed-blocks-evaluation')).not.toBeInTheDocument();
  });

  it('«Reprogramar a la próxima ventana» cambia la fecha/hora a la ventana siguiente (hora de Lima)', async () => {
    getNotaryScheduleMock.mockResolvedValue(notaryScheduleResponse(true));
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: corollaSinEval }));
    renderScreen();
    await screen.findByTestId('notary-closed-message');
    fireEvent.click(screen.getByRole('button', { name: 'Reprogramar a la próxima ventana' }));
    // 2026-12-16T20:00Z = 15:00 en Lima
    await waitFor(() => expect(screen.getByTestId('notary-attendance-input')).toHaveValue('2026-12-16T15:00'));
  });

  it('con vehículo prohibido y notaría cerrada no ofrece doble garantía y la evaluación sigue permitida', async () => {
    getNotaryScheduleMock.mockResolvedValue(notaryScheduleResponse(true));
    useRentalWizardMock.mockReturnValue(makeWizard({ rental: coloradoSinEval }));
    renderScreen();
    expect(await screen.findByTestId('notary-closed-message')).toHaveTextContent(/no admite doble garantía/);
    expect(screen.queryByRole('button', { name: 'Solicitar doble garantía (sin notaría)' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Verificación biométrica favorable/));
    await waitForAttachmentsLoaded();
    await attachStep3('BIOMETRIC_SHEET', sheetFile());
    expect(screen.getByRole('button', { name: 'Evaluar notaría' })).toBeEnabled();
  });

  it('DOUBLE_DEPOSIT con política v3 queda pendiente de autorización de Gerencia', async () => {
    const doubleEvaluation = {
      ...mandatoryEvaluation,
      policyVersion: 3,
      result: 'DOUBLE_DEPOSIT' as const,
      reason: 'La notaría no atiende en ese horario.',
      approvedBy: null,
    };
    useRentalWizardMock.mockReturnValue(
      makeWizard({ rental: { ...corollaSinEval, notaryEvaluation: doubleEvaluation } }),
    );
    renderScreen();
    expect(await screen.findByTestId('notary-pending-approval')).toBeInTheDocument();
  });
});
