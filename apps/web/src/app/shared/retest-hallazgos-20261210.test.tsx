import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { useForm } from 'react-hook-form';
import {
  evidenceZoneLabel,
  formatEvidenceActionLabel,
  formatEvidenceListLabel,
} from './evidence-labels';
import { partitionFilesByMimeType, planCappedUpload } from './checklist-upload-cap';
import { formatRentalChargeBreakdown } from '../rentals/rental-charge-breakdown';
import { describeRentalError } from '../rentals/rental-errors';
import { RentalCommandError, type RentalFileResponse } from '../rentals/rentals-client';
import { Stage4EvidenceSection } from '../rentals/Stage4EvidenceSection';
import { Stage1DocumentsSection } from '../rentals/Stage1DocumentsSection';
import { stage1RequiredDocuments } from '../rentals/stage1-documents';
import { Stage3RentPaymentSection } from '../rentals/Stage3RentPaymentSection';
import { Stage3ConfirmModal } from '../rentals/Stage3ConfirmModal';
import { Stage3NotarySection } from '../rentals/Stage3NotarySection';
import { RentalFileScreen } from '../rentals/RentalFileScreen';
import { ChecklistResponsibilitySection } from '../returns/ChecklistResponsibilitySection';
import { GuaranteeScreen } from '../returns/GuaranteeScreen';
import { ClosureScreen } from '../returns/ClosureScreen';
import { makeFlow, makeReturn } from '../returns/test-utils';
import { VehiclePricingSection } from '../fleet/VehiclePricingSection';
import type { VehicleFormValues } from '../fleet/NewVehicleModal';
import { RegisteredByCells, RegisteredByHeaders } from './actors/RegisteredByCells';
import { emptyPaymentDraft } from './payment-proof';

const flowMock = vi.fn();
const getRentalMock = vi.fn();
const getRentalFileMock = vi.fn();
const listRentalEvidenceMock = vi.fn().mockResolvedValue([]);
const getDepositReviewMock = vi.fn();
const listIncidentsMock = vi.fn().mockResolvedValue([]);

vi.mock('../shared/usePermissions', () => ({
  usePermissions: () => ({ can: () => true, ready: true, status: 'ready' }),
}));
vi.mock('../returns/return-permissions', () => ({
  useReturnPermissions: () => ({ can: () => true, status: 'ready' }),
}));
vi.mock('../shared/AppHeader', () => ({
  AppHeader: ({ pageTitle }: { pageTitle: string }) => <div data-testid="app-header">{pageTitle}</div>,
}));
vi.mock('../shared/GlobalSearch/GlobalSearch', () => ({ GlobalSearch: () => null }));
vi.mock('../notifications/useNotifications', () => ({
  useNotifications: () => ({ unreadCount: 0, notifications: [], markRead: vi.fn(), reload: vi.fn() }),
}));
vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { email: 'qa@veloxrent.pe', getIdToken: vi.fn().mockResolvedValue('tok-qa') },
  }),
}));
vi.mock('../rentals/useWorkContextForRentals', () => ({
  useWorkContextForRentals: () => ({
    context: { companyId: 'c1', branchId: 'b1', companyName: 'VeloxRent', branchName: 'San Isidro' },
    loading: false,
  }),
}));
vi.mock('../returns/useReturnFlow', () => ({ useReturnFlow: () => flowMock() }));
vi.mock('../rentals/rentals-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../rentals/rentals-client')>();
  return {
    ...actual,
    getRental: (...args: unknown[]) => getRentalMock(...args),
    getRentalFile: (...args: unknown[]) => getRentalFileMock(...args),
    listRentalEvidence: (...args: unknown[]) => listRentalEvidenceMock(...args),
  };
});
vi.mock('../incidents/incidents-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../incidents/incidents-client')>();
  return { ...actual, listIncidents: (...args: unknown[]) => listIncidentsMock(...args) };
});
vi.mock('../returns/returns-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../returns/returns-client')>();
  return {
    ...actual,
    getDepositReview: (...args: unknown[]) => getDepositReviewMock(...args),
    getCosmeticTariff: () => Promise.resolve([]),
  };
});

describe('Hallazgos re-test 10-dic-2026 (WEB)', () => {
  describe('1. H-N1b — etiquetas en español en evidencias', () => {
    it('traduce FUEL_LEVEL, ODOMETER, ALCOHOL_TEST y nunca expone enums crudos desconocidos', () => {
      expect(formatEvidenceListLabel({ type: 'PHOTO', zone: 'FUEL_LEVEL' })).toBe('Foto · Nivel de combustible');
      expect(formatEvidenceListLabel({ type: 'PHOTO', zone: 'ODOMETER' })).toBe('Foto · Odómetro');
      expect(formatEvidenceListLabel({ type: 'VIDEO', zone: 'ALCOHOL_TEST' })).toBe('Video · Prueba de alcoholemia');
      expect(formatEvidenceActionLabel({ type: 'PHOTO', zone: 'FUEL_LEVEL' })).toBe('foto Nivel de combustible');
      expect(evidenceZoneLabel('UNKNOWN_ENUM_XYZ')).toBe('Evidencia');
      expect(formatEvidenceListLabel({ type: 'PHOTO', zone: 'UNKNOWN_ENUM_XYZ' })).toBe('Foto · Evidencia');
    });

    it('Stage4EvidenceSection muestra etiquetas en español y aria-label accesible en botones de eliminación', () => {
      render(
        <MemoryRouter>
          <Stage4EvidenceSection
            zone="FRONTAL"
            onZoneChange={vi.fn()}
            photosCount={2}
            requiredPhotos={35}
            pendingCount={0}
            videosCount={0}
            requiredVideos={3}
            uploadingPhoto={false}
            uploadingVideo={false}
            onFilesSelected={vi.fn()}
            uploadError={null}
            evidence={[
              {
                id: 'ev-1',
                rentalId: 'r-1',
                type: 'PHOTO',
                zone: 'FUEL_LEVEL',
                objectUrl: 'https://storage.googleapis.com/b/f.jpg',
                uploadedAt: '2026-12-10T15:00:00.000Z',
              } as never,
              {
                id: 'ev-2',
                rentalId: 'r-1',
                type: 'PHOTO',
                zone: 'ODOMETER',
                objectUrl: 'https://storage.googleapis.com/b/o.jpg',
                uploadedAt: '2026-12-10T15:01:00.000Z',
              } as never,
              {
                id: 'ev-3',
                rentalId: 'r-1',
                type: 'VIDEO',
                zone: 'ALCOHOL_TEST',
                objectUrl: 'https://storage.googleapis.com/b/a.mp4',
                uploadedAt: '2026-12-10T15:02:00.000Z',
              } as never,
            ]}
            context={{ companyId: 'c1', branchId: 'b1' }}
            id="r-1"
            isOnline={true}
            openDeletions={{ byEvidence: {}, track: vi.fn() } as never}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText('Foto · Nivel de combustible')).toBeInTheDocument();
      expect(screen.getByText('Foto · Odómetro')).toBeInTheDocument();
      expect(screen.getByText('Video · Prueba de alcoholemia')).toBeInTheDocument();
      expect(screen.queryByText(/FUEL_LEVEL|ODOMETER|ALCOHOL_TEST/)).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Solicitar eliminación de foto Nivel de combustible' }),
      ).toBeInTheDocument();
    });
  });

  describe('2. H-N20 — valida tipo de archivo antes del tope de cantidad', () => {
    it('7 fotos en selector de videos devuelve error de tipo y 0 archivos válidos (sin aviso de tope 3)', () => {
      const sevenPhotos = Array.from({ length: 7 }, (_, i) => new File(['x'], `p${i}.jpg`, { type: 'image/jpeg' }));
      const { validFiles, typeError } = partitionFilesByMimeType(
        sevenPhotos,
        ['video/mp4', 'video/webm'],
        'Solo se admiten videos MP4 o WebM.',
      );
      expect(validFiles).toHaveLength(0);
      expect(typeError).toBe('Solo se admiten videos MP4 o WebM.');

      const plan = planCappedUpload({ zone: 'FRONTAL', files: validFiles, currentChecklistCount: 0, max: 3 });
      expect(plan.capNotice).toBeNull();
    });
  });

  describe('4. H-D1 — firmante en documento de responsabilidad', () => {
    it('prellena el nombre con el titular al marcar «Sí, es el titular» y lo limpia al cambiar a «No, es otra persona»', () => {
      const updateDoc = vi.fn();
      const { rerender } = render(
        <ChecklistResponsibilitySection
          holderName="Juan Titular QA"
          doc={{ signerName: '', signerIsHolder: null, signerRelationToHolder: '', signatureData: '' }}
          docComplete={false}
          updateDoc={updateDoc}
          template={null}
          templateError={null}
        />,
      );

      fireEvent.click(screen.getByLabelText('Sí, es el titular'));
      expect(updateDoc).toHaveBeenCalledWith({
        signerIsHolder: true,
        signerRelationToHolder: '',
        signerName: 'Juan Titular QA',
      });

      rerender(
        <ChecklistResponsibilitySection
          holderName="Juan Titular QA"
          doc={{ signerName: 'Juan Titular QA', signerIsHolder: true, signerRelationToHolder: '', signatureData: '' }}
          docComplete={false}
          updateDoc={updateDoc}
          template={null}
          templateError={null}
        />,
      );

      fireEvent.click(screen.getByLabelText('No, es otra persona'));
      expect(updateDoc).toHaveBeenCalledWith({
        signerIsHolder: false,
        signerName: '',
      });
    });
  });

  describe('5. H-F1 — formalizar sin evaluar notaría', () => {
    it('traduce NOTARY_EVALUATION_REQUIRED y RENTAL_STATE_CONFLICT de etapa 3 al mensaje claro', () => {
      const err1 = new RentalCommandError(409, {
        code: 'NOTARY_EVALUATION_REQUIRED',
        detail: 'Antes de formalizar evalúa la notaría.',
      });
      expect(describeRentalError(err1, 'fallback')).toBe(
        'Antes de formalizar completa la verificación de identidad (biométrica o RENIEC) y pulsa “Evaluar notaría”.',
      );

      const err2 = new RentalCommandError(409, {
        code: 'RENTAL_STATE_CONFLICT',
        detail: 'No se puede formalizar contrato en un alquiler en estado NOTARY_EVALUATION',
      });
      expect(describeRentalError(err2, 'fallback')).toBe(
        'Antes de formalizar completa la verificación de identidad (biométrica o RENIEC) y pulsa “Evaluar notaría”.',
      );
    });
  });

  describe('6. H-X1 — documentos del cliente extranjero', () => {
    it('marca CE como opcional, muestra «Los documentos marcados con * son obligatorios» y enlaza a la ficha para FECHA_INGRESO', () => {
      const docs = stage1RequiredDocuments({
        customerNationality: 'EXTRANJERO',
        customerDocumentType: 'PASAPORTE',
        customerDocNumber: 'PA123456',
      });

      render(
        <MemoryRouter>
          <Stage1DocumentsSection
            docs={docs}
            uploaded={new Set()}
            uploadingSlot={null}
            uploadError={null}
            customerId="cust-99"
            context={{ companyId: 'c1', branchId: 'b1' }}
            onFile={vi.fn()}
          />
        </MemoryRouter>,
      );

      expect(screen.getByText(/Carné de extranjería \(CE\) \(opcional\)/)).toBeInTheDocument();
      expect(screen.getByTestId('documents-required-note')).toHaveTextContent(
        'Los documentos marcados con * son obligatorios.',
      );
      const link = screen.getByTestId('complete-customer-link-FECHA_INGRESO');
      expect(link).toHaveTextContent('Completar en la ficha del cliente');
      expect(link).toHaveAttribute('href', '/clientes/cust-99');

      const entryDateErr = new RentalCommandError(422, {
        code: 'DOCUMENTS_INCOMPLETE',
        missingDocuments: ['FECHA_INGRESO'],
      });
      expect(describeRentalError(entryDateErr, 'fallback')).toBe(
        'Falta la fecha de ingreso al país en la ficha del cliente.',
      );
    });
  });

  describe('9. H-N21 — celda compartida Registrado por y Fecha y hora', () => {
    it('renderiza nombre y fecha-hora Lima cuando visible=true, «—» cuando está vacío y nada cuando visible=false', () => {
      const { rerender } = render(
        <table>
          <thead>
            <tr>
              <RegisteredByHeaders visible={true} />
            </tr>
          </thead>
          <tbody>
            <tr>
              <RegisteredByCells
                visible={true}
                item={{
                  registradoPor: { id: 'u1', nombre: 'Ana Gerente' },
                  registradoEn: '2026-12-10T15:30:00.000Z',
                }}
              />
            </tr>
            <tr>
              <RegisteredByCells visible={true} item={{ registradoPor: null, registradoEn: null }} />
            </tr>
          </tbody>
        </table>,
      );

      expect(screen.getByText('Registrado por')).toBeInTheDocument();
      expect(screen.getByText('Fecha y hora')).toBeInTheDocument();
      expect(screen.getByText('Ana Gerente')).toBeInTheDocument();
      expect(screen.getByText('10/12/2026 10:30')).toBeInTheDocument();
      expect(screen.queryByText('Sin registro')).not.toBeInTheDocument();

      rerender(
        <table>
          <thead>
            <tr>
              <RegisteredByHeaders visible={false} />
            </tr>
          </thead>
          <tbody>
            <tr>
              <RegisteredByCells
                visible={false}
                item={{ registradoPor: { id: 'u1', nombre: 'Ana Gerente' }, registradoEn: '2026-12-10T15:30:00.000Z' }}
              />
            </tr>
          </tbody>
        </table>,
      );
      expect(screen.queryByText('Registrado por')).not.toBeInTheDocument();
      expect(screen.queryByText('Ana Gerente')).not.toBeInTheDocument();
    });
  });

  describe('10. Flota — aviso de garantía menor que reserva vigente', () => {
    function PricingHarness({ deposit, reservationAmount }: { deposit: string; reservationAmount: number }) {
      const {
        register,
        formState: { errors },
      } = useForm<VehicleFormValues>({ defaultValues: { depositMinimum: deposit } });
      return (
        <VehiclePricingSection
          register={register}
          errors={errors}
          isSubmitting={false}
          isEditMode={false}
          depositMinimumValue={deposit}
          reservationDepositAmount={reservationAmount}
        />
      );
    }

    it('muestra aviso cuando garantía (S/ 200) < reserva vigente (S/ 300) sin bloquear', () => {
      render(<PricingHarness deposit="200" reservationAmount={300} />);
      expect(screen.getByTestId('deposit-below-reservation-warning')).toHaveTextContent(
        'La garantía (S/ 200) es menor que el monto de reserva vigente (S/ 300). Este vehículo no podrá reservarse.',
      );
    });

    it('no muestra aviso cuando garantía >= reserva vigente', () => {
      render(<PricingHarness deposit="500" reservationAmount={300} />);
      expect(screen.queryByTestId('deposit-below-reservation-warning')).not.toBeInTheDocument();
    });
  });

  describe('12. Servicio de conductor — total y desglose unificado', () => {
    it('formatea y muestra el desglose en paso 3 y diálogo de formalizar (600 + 160 = 760)', () => {
      const summary = formatRentalChargeBreakdown({
        rentalSubtotal: 600,
        driverDailyRate: 80,
        driverDays: 2,
        driverSubtotal: 160,
        reservationDiscount: 0,
      });
      expect(summary).toBe(
        'Alquiler S/ 600.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total S/ 760.00',
      );

      render(
        <>
          <Stage3RentPaymentSection
            draft={{ ...emptyPaymentDraft(), amount: '760.00' }}
            onChange={vi.fn()}
            errors={{}}
            suggestedAmount={600}
            totalSuggestedAmount={760}
            breakdownSummary={summary}
          />
          <Stage3ConfirmModal
            confirmOpen={true}
            noDeposit={true}
            driverRateTrim="80"
            canSetDriverRate={true}
            breakdown={{ total: 0, credit: 0, toCollect: 0 }}
            rentAmount={760}
            chargeBreakdownSummary={summary}
            busy={false}
            onClose={vi.fn()}
            onFormalize={vi.fn()}
          />
        </>,
      );

      expect(screen.getByTestId('rent-charge-breakdown')).toHaveTextContent(summary!);
      expect(screen.getByTestId('confirm-charge-breakdown')).toHaveTextContent(summary!);
    });
  });

  describe('13. H-D4 — documento de responsabilidad opcional para titular y obligatorio para tercero', () => {
    it('muestra «(opcional)» y oculta el aviso de falta cuando required=false (titular); exige firma cuando required=true (tercero)', () => {
      const { rerender } = render(
        <ChecklistResponsibilitySection
          holderName="Carlos Titular QA"
          required={false}
          doc={{ signerName: '', signerIsHolder: null, signerRelationToHolder: '', signatureData: '' }}
          docComplete={true}
          updateDoc={vi.fn()}
          template={null}
          templateError={null}
        />,
      );

      expect(screen.getByText('Documento de responsabilidad (opcional)')).toBeInTheDocument();
      expect(screen.queryByText(/Falta el documento de responsabilidad firmado/)).not.toBeInTheDocument();

      rerender(
        <ChecklistResponsibilitySection
          holderName="Carlos Titular QA"
          required={true}
          doc={{ signerName: '', signerIsHolder: false, signerRelationToHolder: '', signatureData: '' }}
          docComplete={false}
          updateDoc={vi.fn()}
          template={null}
          templateError={null}
        />,
      );

      expect(screen.getByText('Documento de responsabilidad')).toBeInTheDocument();
      expect(screen.getByText(/Falta el documento de responsabilidad firmado/)).toBeInTheDocument();
    });
  });

  describe('14. H-D5 — saldo que excede la garantía (800 vs 970 -> S/ 170.00 pendiente)', () => {
    it('ClosureScreen muestra Total retenido S/ 800.00, Monto a devolver S/ 0.00, Saldo pendiente S/ 170.00 y Cargos a cobrar aparte', async () => {
      getRentalMock.mockResolvedValue({
        id: 'rent-1',
        depositRequired: true,
        deposit: { originalAmount: '800.00', currency: 'PEN', status: 'RETAINED' },
      });
      getDepositReviewMock.mockResolvedValue(null);
      flowMock.mockReturnValue(
        makeFlow({
          ret: makeReturn({
            status: 'CIERRE_FINANCIERO',
            depositRequired: true,
            finalSettlementAmount: 800,
            guaranteeAmount: 800,
            retainedAmount: 800,
            refundedAmount: 0,
            extraToCollect: 170,
            saldoPendienteCobro: { monto: 170, moneda: 'PEN' },
            resolucionGarantia: 'RETENER_TODO',
            fuelPenalty: { amount: 70 },
            damages: [
              {
                id: 'dmg-1',
                returnId: 'ret-1',
                origin: 'TECHNICAL',
                severity: 'GRAVE',
                damagedZone: 'FRONTAL',
                estimatedAmount: 900,
                description: 'Daño grave motor',
                createdAt: '2026-12-10T10:00:00.000Z',
              },
            ],
            cargosAparte: [
              {
                id: 'pc-exc-1',
                concepto: 'EXCEDENTE_GARANTIA',
                descripcion: 'Saldo por daños y multas que excede la garantía',
                monto: 170,
                moneda: 'PEN',
                estado: 'PENDING',
              },
            ],
          }),
        }),
      );

      render(
        <MemoryRouter initialEntries={['/devoluciones/ret-1/cierre']}>
          <Routes>
            <Route path="/devoluciones/:id/cierre" element={<ClosureScreen />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => expect(screen.getByTestId('closure-pending-balance')).toBeInTheDocument());
      expect(screen.getByTestId('closure-pending-balance')).toHaveTextContent(
        'Saldo pendiente de cobro al cliente: S/ 170.00',
      );
      expect(screen.getByTestId('closure-refund-line')).toHaveTextContent('S/ 0.00');
      const separate = screen.getByTestId('closure-separate-charges');
      expect(separate).toHaveTextContent('Cargos a cobrar aparte');
      expect(separate).toHaveTextContent('Saldo por daños y multas que excede la garantía');
      expect(separate).toHaveTextContent('S/ 170.00');
    });

    it('RentalFileScreen muestra Saldo pendiente de cobro al cliente S/ 170.00 y Cargos a cobrar aparte', async () => {
      const fileFixture = {
        id: 'alq-800',
        code: 'ALQ-800',
        fileCode: 'ALQ-800',
        status: 'CLOSED',
        companyId: 'c1',
        branchId: 'b1',
        client: {
          id: 'cust-1',
          name: 'Cliente Extranjero QA',
          documentType: 'PASAPORTE',
          documentNumber: 'PA998877',
          phone: '999000111',
          email: 'ext@qa.pe',
          address: 'Lima',
          nationality: 'EXTRANJERO',
        },
        vehicle: { id: 'v1', plate: 'QAH-301', brand: 'Toyota', model: 'Hilux', year: 2025, category: 'SUV', status: 'AVAILABLE' },
        plan: { type: 'DAILY', name: 'Diario', dailyRate: 300, includedKmPerDay: 200 },
        dates: { startAt: '2026-12-10T10:00:00.000Z', scheduledReturnAt: '2026-12-12T10:00:00.000Z', actualReturnAt: '2026-12-12T10:00:00.000Z' },
        costs: { rentalTotal: 600, extrasTotal: 0, discountsTotal: 0, finalTotal: 0, currency: 'PEN' },
        requirements: [],
        verifications: {
          alcoholTest: { performed: true, result: 'FAVORABLE', testedAt: null, testedBy: null, documentUrl: null },
          mtc: { performed: true, result: 'CONFORME', checkedAt: null, documentUrl: null },
          notaryBiometric: { performed: true, result: 'CONFORME', verifiedAt: null, verifiedBy: null, documentUrl: null },
        },
        contract: { variant: 'NATURAL', variantLabel: 'Persona natural', formalizedAt: null, formalizedBy: null, fingerprintTaken: true, documentUrl: null },
        payments: {
          reservation: { amount: 300, paidAt: null, operationNumber: null, voucherUrl: null },
          rental: { amount: 600, paidAt: null, paymentMethod: 'TRANSFERENCIA', operationNumber: 'OP-1', voucherUrl: null },
          deposit: { amount: 800, guaranteeAmount: 800, retainedAmount: 800, refundedAmount: 0, extraToCollect: 170, status: 'RETAINED', paymentMethod: 'TRANSFERENCIA', operationNumber: 'OP-2', voucherUrl: null, returnedAmount: 0, settledAt: '2026-12-12T12:00:00.000Z' },
        },
        deliveryInspection: { performed: true, inspectedAt: null, inspectedBy: null, formatCode: 'RNC', odometerKm: 1000, fuelLevelLines: 10, photoCount: 35, videoCount: 3, evidenceUrls: [] },
        returnInspection: { performed: true, inspectedAt: null, inspectedBy: null, formatCode: 'RNC', odometerKm: 1200, fuelLevelLines: 8, photoCount: 35, videoCount: 3, evidenceUrls: [] },
        incidents: [],
        returnClosure: {
          closed: true,
          closedAt: '2026-12-12T12:00:00.000Z',
          closedBy: 'Ana Gerencia',
          damagesTotal: 900,
          latenessFee: 0,
          fuelPenalty: 70,
          manualDiscountsTotal: 0,
          finalSettlementAmount: 800,
          guaranteeAmount: 800,
          retainedAmount: 800,
          refundedAmount: 0,
          extraToCollect: 170,
          saldoPendienteCobro: { monto: 170, moneda: 'PEN' },
          resolucionGarantia: 'RETENER_TODO',
          cargosAparte: [
            {
              id: 'pc-file-1',
              concepto: 'EXCEDENTE_GARANTIA',
              descripcion: 'Saldo por daños y multas que excede la garantía',
              monto: 170,
              moneda: 'PEN',
              estado: 'PENDING',
            },
          ],
          notes: null,
        },
        completeness: { presentCount: 9, requiredCount: 9, percentage: 1, items: [] },
      } as unknown as RentalFileResponse;
      getRentalFileMock.mockResolvedValue(fileFixture);

      render(
        <MemoryRouter initialEntries={['/alquileres/alq-800/expediente']}>
          <Routes>
            <Route path="/alquileres/:id/expediente" element={<RentalFileScreen />} />
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => expect(screen.getByTestId('file-closure-pending-balance')).toBeInTheDocument());
      expect(screen.getByTestId('file-closure-pending-balance')).toHaveTextContent('Saldo pendiente de cobro al cliente');
      expect(screen.getByTestId('file-closure-pending-balance')).toHaveTextContent('S/ 170.00');
      expect(screen.getByTestId('file-closure-refund')).toHaveTextContent('S/ 0.00');
      const pendingBlock = screen.getByTestId('file-pending-charges');
      expect(pendingBlock).toHaveTextContent('Cargos a cobrar aparte');
      expect(pendingBlock).toHaveTextContent('Saldo por daños y multas que excede la garantía');
      expect(pendingBlock).toHaveTextContent('S/ 170.00');
    });
  });

  describe('15. Punto 3 — diálogo de garantía según resolucionGarantia (LIBERAR, RETENER_TODO, SIN_GARANTIA)', () => {
    const readyReview = {
      returnId: 'ret-1',
      rentalId: 'rent-1',
      depositRequired: true,
      contractDepositAmount: 800,
      depositedAmount: 800,
      depositShortfall: 0,
      automaticChecks: { receptionComplete: true, receiptsValidated: true, evidenceComplete: true, noOpenIncidents: true, damagesResolved: true, allPassed: true },
      manualChecks: [],
      manualDeductions: [],
      reviewed: true,
      canRelease: true,
    };

    it('LIBERAR: titula «Confirmar liberación de garantía» y botón «Confirmar S/ 600.00»', async () => {
      getRentalMock.mockResolvedValue({ id: 'rent-1', depositRequired: true, deposit: { originalAmount: '800.00', currency: 'PEN', status: 'HELD' } });
      getDepositReviewMock.mockResolvedValue(readyReview);
      flowMock.mockReturnValue(
        makeFlow({
          ret: makeReturn({
            status: 'CON_DANOS',
            depositRequired: true,
            resolucionGarantia: 'LIBERAR',
            damages: [{ id: 'd1', returnId: 'ret-1', origin: 'AESTHETIC', severity: 'LEVE', damagedZone: 'CAPOT', estimatedAmount: 200, createdAt: 'x' }],
          }),
        }),
      );

      render(
        <MemoryRouter initialEntries={['/devoluciones/ret-1/garantia']}>
          <Routes>
            <Route path="/devoluciones/:id/garantia" element={<GuaranteeScreen />} />
          </Routes>
        </MemoryRouter>,
      );

      const trigger = await waitFor(() => {
        const btn = screen.getByRole('button', { name: 'Confirmar liberación de garantía' });
        expect(btn).toBeEnabled();
        return btn;
      });
      fireEvent.click(trigger);

      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('Confirmar liberación de garantía')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Confirmar S/ 600.00' })).toBeInTheDocument();
    });

    it('RETENER_TODO con saldo pendiente S/ 170: titula «Confirmar retención de garantía», muestra saldo pendiente y botón «Confirmar retención»', async () => {
      getRentalMock.mockResolvedValue({ id: 'rent-1', depositRequired: true, deposit: { originalAmount: '800.00', currency: 'PEN', status: 'HELD' } });
      getDepositReviewMock.mockResolvedValue(readyReview);
      flowMock.mockReturnValue(
        makeFlow({
          ret: makeReturn({
            status: 'CON_DANOS',
            depositRequired: true,
            resolucionGarantia: 'RETENER_TODO',
            saldoPendienteCobro: { monto: 170, moneda: 'PEN' },
            fuelPenalty: { amount: 70 },
            damages: [{ id: 'd1', returnId: 'ret-1', origin: 'TECHNICAL', severity: 'GRAVE', damagedZone: 'FRONTAL', estimatedAmount: 900, createdAt: 'x' }],
          }),
        }),
      );

      render(
        <MemoryRouter initialEntries={['/devoluciones/ret-1/garantia']}>
          <Routes>
            <Route path="/devoluciones/:id/garantia" element={<GuaranteeScreen />} />
          </Routes>
        </MemoryRouter>,
      );

      const trigger = await waitFor(() => {
        const btn = screen.getByRole('button', { name: 'Continuar al cierre' });
        expect(btn).toBeEnabled();
        return btn;
      });
      fireEvent.click(trigger);

      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('Confirmar retención de garantía')).toBeInTheDocument();
      expect(dialog).toHaveTextContent('Se retendrán S/ 800.00 y se devolverán S/ 0.00.');
      expect(dialog).toHaveTextContent('El cliente queda con un saldo pendiente de S/ 170.00.');
      expect(within(dialog).getByRole('button', { name: 'Confirmar retención' })).toBeInTheDocument();
    });

    it('SIN_GARANTIA: titula «Continuar al cierre» y botón «Continuar»', async () => {
      getRentalMock.mockResolvedValue({ id: 'rent-1', depositRequired: false, deposit: null });
      getDepositReviewMock.mockResolvedValue(null);
      flowMock.mockReturnValue(
        makeFlow({
          ret: makeReturn({
            status: 'SIN_DANOS',
            depositRequired: false,
            resolucionGarantia: 'SIN_GARANTIA',
          }),
        }),
      );

      render(
        <MemoryRouter initialEntries={['/devoluciones/ret-1/garantia']}>
          <Routes>
            <Route path="/devoluciones/:id/garantia" element={<GuaranteeScreen />} />
          </Routes>
        </MemoryRouter>,
      );

      const trigger = await waitFor(() => {
        const btn = screen.getByRole('button', { name: 'Continuar al cierre (sin garantía)' });
        expect(btn).toBeEnabled();
        return btn;
      });
      fireEvent.click(trigger);

      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('Continuar al cierre')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    });
  });

  describe('16. Ronda 3 post-deploy — C1, C2 y C3', () => {
    it('C1: formatRentalChargeBreakdown lee el objeto chargeBreakdown de GET /rentals/:id (Alquiler 300 + Conductor 160 = Total 460)', () => {
      const fromObjectWithSummary = formatRentalChargeBreakdown({
        apiBreakdown: {
          currency: 'PEN',
          rentalSubtotal: 300,
          driverSubtotal: 160,
          reservationCreditApplied: 0,
          total: 460,
          lines: [
            { concepto: 'ALQUILER', label: 'Alquiler', dailyRate: 150, days: 2, subtotal: 300, currency: 'PEN' },
            { concepto: 'SERVICIO_CONDUCTOR', label: 'Servicio de conductor', dailyRate: 80, days: 2, subtotal: 160, currency: 'PEN' },
          ],
          summaryText: 'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total S/ 460.00',
        },
        driverDailyRate: 80,
        driverDays: 2,
        driverSubtotal: 160,
        totalLabel: 'Total',
      });
      expect(fromObjectWithSummary).toBe(
        'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total S/ 460.00',
      );

      const fromObjectLinesOnly = formatRentalChargeBreakdown({
        apiBreakdown: {
          lines: [
            { concepto: 'ALQUILER', label: 'Alquiler', dailyRate: 150, days: 2, subtotal: 300, currency: 'PEN' },
            { concepto: 'SERVICIO_CONDUCTOR', label: 'Servicio de conductor', dailyRate: 80, days: 2, subtotal: 160, currency: 'PEN' },
          ],
        },
        totalLabel: 'Total',
      });
      expect(fromObjectLinesOnly).toBe(
        'Alquiler S/ 300.00 · Servicio de conductor S/ 160.00 (S/ 80.00 × 2 días) · Total S/ 460.00',
      );
    });

    it('C2: Stage3NotarySection sin garantía (conductor de empresa) oculta «Doble depósito de garantía» y muestra «Sin garantía (conductor de la empresa)»', () => {
      render(
        <Stage3NotarySection
          rental={{ id: 'r1', status: 'CONTRACTING', vehicleModel: 'Kia Rio', depositRequired: false } as never}
          noDeposit={true}
          evaluating={false}
          evaluation={{
            result: 'DOUBLE_DEPOSIT',
            reason: 'Cliente nuevo: se requiere doble depósito de garantía.',
            biometricVerified: true,
          } as never}
          needsException={false}
          identity={{ mode: 'NOTARY', biometricVerified: true, reniecVerified: false, reniecVerifierName: '', reniecResult: 'FAVORABLE', backgroundCheckReviewed: false } as never}
          onIdentityChange={vi.fn()}
          attachments={{ items: [], uploadingZone: null, isMissing: () => false, error: null, upload: vi.fn() } as never}
          canApproveNotaryException={false}
          justification=""
          busy={false}
          onEvaluate={vi.fn()}
          onJustificationChange={vi.fn()}
          onApproveException={vi.fn()}
        />,
      );

      expect(screen.queryByText(/Doble depósito de garantía/i)).not.toBeInTheDocument();
      expect(screen.getByText('Sin garantía (conductor de la empresa)')).toBeInTheDocument();
    });

    it('C3: RegisteredByCells con emptyLabel="Sin registro" (Clientes) muestra el actor si existe y «Sin registro» cuando falta', () => {
      render(
        <table>
          <tbody>
            <tr>
              <RegisteredByCells
                visible={true}
                emptyLabel="Sin registro"
                item={{ registradoPor: { id: 'u1', nombre: 'María Clientes' }, registradoEn: '2026-12-10T18:00:00.000Z' }}
              />
            </tr>
            <tr>
              <RegisteredByCells
                visible={true}
                emptyLabel="Sin registro"
                item={{ registradoPor: null, registradoEn: '2026-12-01T15:00:00.000Z' }}
              />
            </tr>
          </tbody>
        </table>,
      );

      expect(screen.getByText('María Clientes')).toBeInTheDocument();
      expect(screen.getByText('Sin registro')).toBeInTheDocument();
    });
  });
});
