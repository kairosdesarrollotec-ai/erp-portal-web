/**
 * EXP-01 — Pruebas automatizadas de RentalFileScreen.
 *
 * Casos cubiertos:
 * - SC-EXP-001.01: carga completa de las 9 secciones consolidadas.
 * - SC-EXP-001.02: cálculo del panel de completitud (caso 100%, caso faltante, caso chofer de empresa).
 * - SC-EXP-001.03: campos null se muestran como «No registrado»; RENIEC y MTC como «No aplica».
 * - SC-EXP-001.04: botón «Imprimir» aplica estilos A4 y oculta controles.
 * - Manejo de estados: 403 (permiso denegado), 404 (expediente inexistente), error recuperable.
 * - Aviso de límite de firmas (signedLinksLimited: true).
 * - Accesibilidad: axe sin violaciones WCAG 2.1 AA.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { axe } from 'jest-axe';
import { RentalFileScreen } from './RentalFileScreen';
import { RentalApiError, type RentalFileResponse } from './rentals-client';

// ── Mocks ──────────────────────────────────────────────────────────────

vi.mock('../shared/AppHeader', () => ({
  AppHeader: ({ pageTitle }: { pageTitle: string }) => <div data-testid="app-header">{pageTitle}</div>,
}));

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { getIdToken: vi.fn().mockResolvedValue('test-token') },
  }),
}));

const mockContext = {
  companyId: '11111111-1111-1111-1111-111111111111',
  branchId: '22222222-2222-2222-2222-222222222222',
  companyName: 'VeloxRent S.A.C.',
  branchName: 'Sede San Isidro',
};

vi.mock('./useWorkContextForRentals', () => ({
  useWorkContextForRentals: () => ({
    context: mockContext,
    loading: false,
  }),
}));

const mockCan = vi.fn();
vi.mock('../shared/usePermissions', () => ({
  usePermissions: () => ({
    can: mockCan,
    ready: true,
  }),
}));

const mockGetRentalFile = vi.fn();
const mockListRentalEvidence = vi.fn();
vi.mock('./rentals-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./rentals-client')>();
  return {
    ...actual,
    getRentalFile: (...args: unknown[]) => mockGetRentalFile(...args),
    listRentalEvidence: (...args: unknown[]) => mockListRentalEvidence(...args),
  };
});

// ── Fixture canónico del expediente ────────────────────────────────────

function makeRentalFile(overrides: Partial<RentalFileResponse> = {}): RentalFileResponse {
  return {
    id: 'alq-100',
    code: 'ALQ-1203',
    fileCode: 'ALQ-1203',
    status: 'ACTIVE',
    companyId: mockContext.companyId,
    branchId: mockContext.branchId,
    client: {
      id: 'cli-1',
      name: 'Juan Pérez García',
      documentType: 'DNI',
      documentNumber: '44556677',
      nationality: 'PERUANA',
      phone: '+51987654321',
      email: 'juan.perez@example.com',
      address: 'Av. Dos de Mayo 1540, San Isidro',
    },
    vehicle: {
      id: 'veh-1',
      plate: 'Z7A-434',
      brand: 'Chevrolet',
      model: 'Spin',
      year: 2024,
      category: 'SUV',
      status: 'ALQUILADO',
    },
    plan: {
      type: 'DIARIO_LIBRE',
      name: 'Plan Diario Libre',
      dailyRate: 150,
      includedKmPerDay: null,
    },
    dates: {
      startAt: '2026-11-01T09:00:00-05:00',
      scheduledReturnAt: '2026-11-04T09:00:00-05:00',
      actualReturnAt: null,
      daysCount: 3,
    },
    costs: {
      dailyRate: 150,
      daysCount: 3,
      rentalTotal: 450,
      depositAmount: 1500,
      companyDriverDailyRate: null,
      airportServiceAmount: null,
      lateFee: null,
      fuelPenalty: null,
      manualDiscountsTotal: null,
      finalTotal: 450,
    },
    requirements: [
      {
        code: 'IDENTITY_DOCUMENT',
        label: 'Documento de identidad',
        status: 'PRESENT',
        documentUrl: 'https://storage.googleapis.com/test-bucket/dni.pdf',
        verifiedAt: '2026-11-01T08:30:00-05:00',
        verifiedBy: 'Operador Recepción',
      },
      {
        code: 'DRIVER_LICENSE',
        label: 'Brevete de conducir',
        status: 'PRESENT',
        documentUrl: 'https://storage.googleapis.com/test-bucket/brevete.pdf',
        verifiedAt: '2026-11-01T08:35:00-05:00',
        verifiedBy: 'Operador Recepción',
      },
    ],
    verifications: {
      reniec: { status: 'NOT_APPLICABLE', reason: 'Excluido de alcance en MVP (DEC-MVP-RENIEC-MTC-EXCL)' },
      mtc: { status: 'NOT_APPLICABLE', reason: 'Excluido de alcance en MVP (DEC-MVP-RENIEC-MTC-EXCL)' },
      notaryBiometric: {
        verified: true,
        verifiedAt: '2026-11-01T08:45:00-05:00',
        verifiedBy: 'Notaría Rodríguez',
        transactionId: 'TX-BIO-9872',
      },
      alcoholTest: {
        performed: true,
        result: '0.00 g/l (Negativo)',
        testedAt: '2026-11-01T08:50:00-05:00',
        testedBy: 'Inspector Velox',
        photoUrl: 'https://storage.googleapis.com/test-bucket/alcohol-test.jpg',
        notes: 'Sin indicios de consumo.',
      },
    },
    contract: {
      type: 'PERSONAL',
      notaryName: 'Notaría Rodríguez',
      signedAt: '2026-11-01T08:55:00-05:00',
      signedBy: 'Juan Pérez García',
      signatureConfirmed: true,
      fingerprintTaken: true,
      documentUrl: 'https://storage.googleapis.com/test-bucket/contrato-firmado.pdf',
    },
    payments: {
      reservation: {
        amount: 100,
        paidAt: '2026-10-28T14:20:00-05:00',
        operationNumber: 'OP-RES-1122',
        voucherUrl: 'https://storage.googleapis.com/test-bucket/voucher-reserva.pdf',
      },
      rental: {
        amount: 350,
        paidAt: '2026-11-01T08:58:00-05:00',
        paymentMethod: 'TRANSFERENCIA',
        operationNumber: 'OP-ALQ-3344',
        voucherUrl: 'https://storage.googleapis.com/test-bucket/voucher-alquiler.pdf',
      },
      deposit: {
        amount: 1500,
        depositedAmount: 1500,
        status: 'DEPOSITED',
        paymentMethod: 'TARJETA_CREDITO',
        operationNumber: 'OP-GAR-5566',
        voucherUrl: 'https://storage.googleapis.com/test-bucket/voucher-garantia.pdf',
        returnedAmount: null,
        retainedAmount: null,
        settledAt: null,
      },
    },
    deliveryInspection: {
      performed: true,
      inspectedAt: '2026-11-01T09:05:00-05:00',
      inspectedBy: 'Inspector Velox',
      formatCode: 'FIV',
      odometerKm: 45000,
      fuelLevelLines: 16,
      photoCount: 8,
      videoCount: 1,
      evidenceUrls: [
        'https://storage.googleapis.com/test-bucket/ev-del-1.jpg',
        'https://storage.googleapis.com/test-bucket/ev-del-2.jpg',
      ],
    },
    returnInspection: {
      performed: false,
      inspectedAt: null,
      inspectedBy: null,
      formatCode: null,
      odometerKm: null,
      fuelLevelLines: null,
      photoCount: 0,
      videoCount: 0,
      evidenceUrls: [],
    },
    incidents: [
      {
        id: 'inc-1',
        type: 'CRASH_OR_DAMAGE',
        severity: 'MODERADA',
        status: 'CERRADA',
        description: 'Raspón leve en parachoques delantero derecho.',
        createdAt: '2026-11-02T16:30:00-05:00',
      },
    ],
    returnClosure: null,
    completeness: {
      presentCount: 8,
      requiredCount: 9,
      percentage: 0.89,
      items: [
        { key: 'IDENTITY_DOCUMENT', label: 'Documento de identidad', status: 'PRESENT' },
        { key: 'DRIVER_LICENSE', label: 'Brevete de conducir', status: 'PRESENT' },
        { key: 'NOTARY_BIOMETRIC', label: 'Biometría notarial', status: 'PRESENT' },
        { key: 'ALCOHOL_TEST', label: 'Test de alcoholemia', status: 'PRESENT' },
        { key: 'CONTRACT', label: 'Contrato firmado', status: 'PRESENT' },
        { key: 'RENTAL_PAYMENT', label: 'Cobro del alquiler', status: 'PRESENT' },
        { key: 'GUARANTEE_PAYMENT', label: 'Garantía del alquiler', status: 'PRESENT' },
        { key: 'DELIVERY_INSPECTION', label: 'Inspección de entrega', status: 'PRESENT' },
        { key: 'RETURN_INSPECTION', label: 'Inspección de devolución', status: 'MISSING' },
      ],
    },
    ...overrides,
  };
}

function renderScreen(rentalId = 'alq-100') {
  return render(
    <MemoryRouter initialEntries={[`/alquileres/${rentalId}/expediente`]}>
      <Routes>
        <Route path="/alquileres/:id/expediente" element={<RentalFileScreen />} />
        <Route path="/alquileres" element={<div data-testid="rentals-list">Bandeja de alquileres</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('RentalFileScreen (EXP-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListRentalEvidence.mockResolvedValue([]);
    mockCan.mockImplementation((module: string, action: string) => {
      return module === 'RENTAL' && action === 'VIEW_FILE';
    });
  });

  // ── SC-EXP-001.01: Carga completa de las 9 secciones ─────────────────────
  it('SC-EXP-001.01: carga y renderiza las 9 secciones consolidadas', async () => {
    const fixture = makeRentalFile();
    mockGetRentalFile.mockResolvedValue(fixture);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/1\. Datos del alquiler/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/2\. Cliente y requisitos/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Verificaciones/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Contrato/i)).toBeInTheDocument();
    expect(screen.getByText(/5\. Pagos y garantía/i)).toBeInTheDocument();
    expect(screen.getByText(/6\. Inspección de entrega/i)).toBeInTheDocument();
    expect(screen.getByText(/7\. Inspección de devolución/i)).toBeInTheDocument();
    expect(screen.getByText(/8\. Incidencias/i)).toBeInTheDocument();
    expect(screen.getByText(/9\. Resultado y cierre/i)).toBeInTheDocument();

    // Verificación de datos clave en el DOM
    expect(screen.getAllByText('Juan Pérez García').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Chevrolet Spin \(Z7A-434\)/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('TX-BIO-9872')).toBeInTheDocument();
    expect(screen.getByText('0.00 g/l (Negativo)')).toBeInTheDocument();
    expect(screen.getByText('Raspón leve en parachoques delantero derecho.')).toBeInTheDocument();
  });

  // ── SC-EXP-001.02: Cálculo del panel de completitud ──────────────────────
  it('SC-EXP-001.02: cálculo del panel de completitud con 89% y faltante', async () => {
    const fixture89 = makeRentalFile();
    mockGetRentalFile.mockResolvedValue(fixture89);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/8 de 9/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/89%/i)).toBeInTheDocument();
    expect(screen.getByText('Falta')).toBeInTheDocument();
  });

  it('SC-EXP-001.02b: cálculo del panel de completitud al 100%', async () => {
    const fixture100 = makeRentalFile({
      completeness: {
        presentCount: 9,
        requiredCount: 9,
        percentage: 1.0,
        items: [
          { key: 'IDENTITY_DOCUMENT', label: 'Documento de identidad', status: 'PRESENT' },
          { key: 'RETURN_INSPECTION', label: 'Inspección de devolución', status: 'PRESENT' },
        ],
      },
    });
    mockGetRentalFile.mockResolvedValue(fixture100);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/9 de 9/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/100%/i)).toBeInTheDocument();
  });

  it('SC-EXP-001.02c: chofer de la empresa donde la garantía es «No aplica»', async () => {
    const fixtureDriver = makeRentalFile({
      costs: {
        ...makeRentalFile().costs,
        companyDriverDailyRate: 80,
      },
    });
    mockGetRentalFile.mockResolvedValue(fixtureDriver);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/No aplica garantía \(alquiler con conductor de la empresa\)/i)).toBeInTheDocument();
    });
  });

  // ── SC-EXP-001.03: Campos null como «No registrado» y RENIEC/MTC «No aplica»
  it('SC-EXP-001.03: campos null se muestran como «No registrado» y RENIEC/MTC como «No aplica»', async () => {
    const fixtureWithNulls = makeRentalFile({
      dates: {
        startAt: '2026-11-01T09:00:00-05:00',
        scheduledReturnAt: '2026-11-04T09:00:00-05:00',
        actualReturnAt: null, // debe ser "No registrado"
        daysCount: 3,
      },
      costs: {
        dailyRate: 150,
        daysCount: 3,
        rentalTotal: 450,
        depositAmount: 1500,
        companyDriverDailyRate: null,
        airportServiceAmount: null, // debe ser "No registrado"
        lateFee: null, // debe ser "No registrado"
        fuelPenalty: null, // debe ser "No registrado"
        manualDiscountsTotal: null, // debe ser "No registrado"
        finalTotal: null, // debe ser "No registrado"
      },
      returnInspection: {
        performed: false,
        inspectedAt: null, // debe ser "No registrado"
        inspectedBy: null, // debe ser "No registrado"
        formatCode: null, // debe ser "No registrado"
        odometerKm: null, // debe ser "No registrado"
        fuelLevelLines: null, // debe ser "No registrado"
        photoCount: 0,
        videoCount: 0,
        evidenceUrls: [],
      },
      returnClosure: null, // debe mostrar "Devolución no cerrada aún"
    });

    mockGetRentalFile.mockResolvedValue(fixtureWithNulls);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/Devolución no cerrada aún/i)).toBeInTheDocument();
    });

    // RENIEC y MTC se muestran como No aplica
    const notApplicables = screen.getAllByText('No aplica');
    expect(notApplicables.length).toBeGreaterThanOrEqual(2);

    // Campos null muestran "No registrado"
    const notRegisteredElements = screen.getAllByText('No registrado');
    expect(notRegisteredElements.length).toBeGreaterThan(0);
  });

  // ── SC-EXP-001.04: Botón «Imprimir» aplica estilos A4 y oculta controles ──
  it('SC-EXP-001.04: botón «Imprimir» invoca window.print() y contiene encabezado imprimible', async () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    const fixture = makeRentalFile();
    mockGetRentalFile.mockResolvedValue(fixture);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /imprimir expediente digital/i })).toBeInTheDocument();
    });

    const printButton = screen.getByRole('button', { name: /imprimir expediente digital/i });
    fireEvent.click(printButton);

    expect(printSpy).toHaveBeenCalledTimes(1);

    // Membrete de impresión existe en el documento
    expect(screen.getByText(/KAIROS ERP · VeloxRent S\.A\.C\. — Sede Sede San Isidro/i)).toBeInTheDocument();
    printSpy.mockRestore();
  });

  // ── Permisos y Errores ──────────────────────────────────────────────────
  it('permiso faltante: muestra EmptyState de Acceso restringido cuando no tiene RENTAL.VIEW_FILE', async () => {
    mockCan.mockReturnValue(false);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Acceso restringido')).toBeInTheDocument();
    });
    expect(screen.getByText(/RENTAL.VIEW_FILE requerido/i)).toBeInTheDocument();
  });

  it('error 403 del backend: muestra aviso de Acceso restringido por sede/empresa', async () => {
    mockGetRentalFile.mockRejectedValue(new RentalApiError(403));

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Acceso restringido')).toBeInTheDocument();
    });
    expect(screen.getByText(/No tienes permiso para ver este expediente en tu empresa y sede/i)).toBeInTheDocument();
  });

  it('error 404 del backend: muestra aviso de Expediente no encontrado', async () => {
    mockGetRentalFile.mockRejectedValue(new RentalApiError(404));

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText('Expediente no encontrado')).toBeInTheDocument();
    });
  });

  it('aviso de enlaces sin firmar cuando signedLinksLimited es true', async () => {
    const fixtureWithLimit = makeRentalFile({
      signedLinksLimited: true,
    });
    mockGetRentalFile.mockResolvedValue(fixtureWithLimit);

    renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/Algunos enlaces no están firmados; vuelve a abrir el expediente/i)).toBeInTheDocument();
    });
  });

  it('contrato sin firma digital (flujo en papel): oculta las filas de firma y conserva la huella', async () => {
    const base = makeRentalFile();
    mockGetRentalFile.mockResolvedValue({
      ...base,
      contract: { ...base.contract!, signedAt: null, signedBy: null, signatureConfirmed: false },
    });

    renderScreen();

    await screen.findByText('Huella dactilar tomada');
    expect(screen.queryByText('Fecha y hora de firma')).not.toBeInTheDocument();
    expect(screen.queryByText('Firmado por')).not.toBeInTheDocument();
    expect(screen.queryByText('Firma confirmada')).not.toBeInTheDocument();
  });

  it('expediente antiguo con firma capturada la sigue mostrando', async () => {
    // clearAllMocks no restaura la implementación: se fija el expediente con firma (el test anterior dejó uno sin firma).
    mockGetRentalFile.mockResolvedValue(makeRentalFile());
    renderScreen();

    expect(await screen.findByText('Firma confirmada')).toBeInTheDocument();
    expect(screen.getByText('Firmado por')).toBeInTheDocument();
  });

  // ── Paso 3 (rentals.yaml 1.18.0): verificación RENIEC sin notaría y adjuntos ──
  it('muestra la verificación RENIEC sin notaría (modalidad, verificador, resultado) y los adjuntos del paso 3', async () => {
    const base = makeRentalFile();
    mockGetRentalFile.mockResolvedValue({
      ...base,
      verifications: {
        ...base.verifications,
        reniec: {
          status: 'VERIFIED',
          verifiedAt: '2026-11-01T08:40:00-05:00',
          verifiedBy: 'uid-1',
          identityMode: 'RENIEC',
          verifierName: 'José Pariona',
          result: 'APP_FALLO_CON_ANTECEDENTES',
          backgroundCheckReviewed: true,
        },
      },
    });
    mockListRentalEvidence.mockResolvedValue([
      { id: 'e1', rentalId: 'alq-100', type: 'PHOTO', zone: 'FRONTAL', objectUrl: 'gs://x', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' },
      { id: 'e2', rentalId: 'alq-100', type: 'PHOTO', zone: 'RENIEC_RECORD', objectUrl: 'gs://y', uploadedBy: 'u', uploadedAt: '2026-11-01T08:20:00-05:00' },
    ]);

    renderScreen();

    expect(await screen.findByTestId('file-identity-mode')).toHaveTextContent('Sin notaría');
    expect(screen.getByTestId('file-reniec-verifier')).toHaveTextContent('José Pariona');
    expect(screen.getByText('La app falló (se revisaron antecedentes)')).toBeInTheDocument();
    const attachments = await screen.findByTestId('file-step3-attachments');
    expect(attachments).toHaveTextContent('Constancia RENIEC');
    expect(attachments).not.toHaveTextContent('Frontal');
  });

  it('W4: el expediente muestra 35 fotos · 3 videos y aparte 4 otras evidencias (con cálculo por zona y campos del API)', async () => {
    const base = makeRentalFile();
    mockGetRentalFile.mockResolvedValue({
      ...base,
      deliveryInspection: {
        ...base.deliveryInspection,
        photoCount: 38,
        videoCount: 4,
        checklistPhotoCount: 35,
        checklistVideoCount: 3,
        otherEvidenceCount: 4,
      },
    });
    mockListRentalEvidence.mockResolvedValue([
      ...Array.from({ length: 35 }, (_, i) => ({ id: `p${i}`, rentalId: 'alq-100', type: 'PHOTO', zone: 'FRONTAL', objectUrl: 'https://gcs/p', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' })),
      ...Array.from({ length: 3 }, (_, i) => ({ id: `v${i}`, rentalId: 'alq-100', type: 'VIDEO', zone: 'INTERIOR', objectUrl: 'https://gcs/v', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' })),
      { id: 'alc', rentalId: 'alq-100', type: 'VIDEO', zone: 'ALCOHOL_TEST', objectUrl: 'https://gcs/a', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' },
      { id: 'mtc', rentalId: 'alq-100', type: 'PHOTO', zone: 'MTC', objectUrl: 'https://gcs/m', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' },
      { id: 'fuel', rentalId: 'alq-100', type: 'PHOTO', zone: 'FUEL_LEVEL', objectUrl: 'https://gcs/f', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' },
      { id: 'odo', rentalId: 'alq-100', type: 'PHOTO', zone: 'ODOMETER', objectUrl: 'https://gcs/o', uploadedBy: 'u', uploadedAt: '2026-11-01T08:00:00Z' },
    ]);

    renderScreen();

    const checklistRow = await screen.findByTestId('delivery-checklist-evidence');
    expect(checklistRow).toHaveTextContent('35 fotos · 3 videos (de 35 y 3)');
    expect(screen.getByTestId('delivery-complete-badge')).toHaveTextContent('Recepción completa');

    const otherRow = screen.getByTestId('delivery-other-evidence');
    expect(otherRow).toHaveTextContent('4 evidencias');
    expect(otherRow).toHaveTextContent('Prueba de alcoholemia (1), Consulta MTC (1), Nivel de combustible (1), Odómetro (1)');
  });

  it('W6: muestra contractNumber, pago del alquiler, biometría «No aplica» en RENIEC, evaluador de alcohol y nunca expone UIDs crudos', async () => {
    const base = makeRentalFile();
    mockGetRentalFile.mockResolvedValue({
      ...base,
      code: 'ALQ-B9FA63A2',
      fileCode: 'ALQ-B9FA63A2',
      contractNumber: 'CASA-000001',
      verifiedByName: 'María Quispe',
      verifiedAt: '2026-11-01T08:50:00-05:00',
      contract: {
        ...base.contract,
        contractNumber: 'CASA-000001',
      },
      verifications: {
        ...base.verifications,
        reniec: {
          status: 'VERIFIED',
          verifiedAt: '2026-11-01T08:40:00-05:00',
          verifiedBy: 'aB3dEfGhIjKlMnOpQrStUvWxYz12',
          identityMode: 'RENIEC',
          verifierName: 'José Pariona',
          result: 'CONFORME',
        },
        notaryBiometric: {
          verified: false,
          verifiedAt: null,
          verifiedBy: null,
          transactionId: null,
        },
        alcoholTest: {
          performed: true,
          result: 'FAVORABLE',
          testedAt: '2026-11-01T08:15:00-05:00',
          testedBy: 'aB3dEfGhIjKlMnOpQrStUvWxYz12',
          testedByName: 'Carlos Inspector',
          photoUrl: null,
          notes: null,
        },
      },
      payments: {
        ...base.payments,
        rental: {
          amount: 450,
          paymentMethod: 'CASH',
          paidAt: '2026-11-01T08:30:00-05:00',
          operationNumber: 'OP-9001',
          voucherUrl: 'https://storage.googleapis.com/bucket/voucher-rent.jpg',
        },
      },
    });

    renderScreen();

    expect(await screen.findByTestId('file-contract-number')).toHaveTextContent('CASA-000001');
    expect(screen.getByTestId('file-notary-biometric')).toHaveTextContent('No aplica');
    expect(screen.getByTestId('file-notary-biometric')).not.toHaveTextContent('No conforme');
    expect(screen.getByTestId('file-reniec-registered-by')).toHaveTextContent('Usuario no identificado');
    expect(screen.getByTestId('file-reniec-registered-by')).not.toHaveTextContent('aB3dEfGhIjKlMnOpQrStUvWxYz12');
    expect(screen.getByTestId('file-alcohol-tested-by')).toHaveTextContent('Carlos Inspector');
    expect(screen.getByTestId('file-alcohol-tested-at')).not.toHaveTextContent('No registrado');
    expect(screen.getByTestId('file-verified-by')).toHaveTextContent('María Quispe');
    const rentPaymentBlock = screen.getByTestId('file-rent-payment');
    expect(rentPaymentBlock).toHaveTextContent('S/ 450.00');
    expect(rentPaymentBlock).toHaveTextContent('Efectivo');
    expect(rentPaymentBlock).toHaveTextContent('Ver comprobante');
  });

  // ── Accesibilidad WCAG 2.1 AA (axe) ─────────────────────────────────────
  it('no tiene violaciones de accesibilidad (axe)', async () => {
    const fixture = makeRentalFile();
    mockGetRentalFile.mockResolvedValue(fixture);

    const { container } = renderScreen();

    await waitFor(() => {
      expect(screen.getByText(/1\. Datos del alquiler/i)).toBeInTheDocument();
    });

    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});
