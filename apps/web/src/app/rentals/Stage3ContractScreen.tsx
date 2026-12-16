import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRentalWizard } from './useRentalWizard';
import { RentalWizardShell } from './RentalWizardShell';
import { useWizardBack } from './useWizardBack';
import { CancelRentalControl } from './CancelRentalControl';
import {
  evaluateNotary,
  approveNotaryException,
  formalizeContract,
  getContractTemplate,
  setCompanyDriverDailyRate,
  RentalCommandError,
  NotaryEvaluationResponse,
  ContractHolderType,
  ContractTemplateSelectionResponse,
} from './rentals-client';
import { usePermissions } from '../shared/usePermissions';
import { computeGuaranteeBreakdown, getReservationCreditAmount } from './guarantee-breakdown';
import { describeRentalError } from './rental-errors';
import { MfaStepUpCancelledError, useMfaStepUp } from '../auth/useMfaStepUp';
import { MfaChallengeModal } from '../auth/MfaChallengeModal';
import { clearStage3Draft, loadStage3Draft, saveStage3Draft } from './stage3-draft';
import {
  emptyPaymentDraft,
  hasPaymentErrors,
  toGuaranteePaymentBody,
  toRentPaymentBody,
  validatePaymentDraft,
  type GuaranteePaymentBody,
  type PaymentProofDraft,
  type RentPaymentBody,
} from '../shared/payment-proof';
import { Button } from '../../design-system';
import { Stage3CompanyDriverSection } from './Stage3CompanyDriverSection';
import { Stage3ConfirmModal } from './Stage3ConfirmModal';
import { Stage3NotarySection } from './Stage3NotarySection';
import { isDoubleDepositPendingApproval, limaLocalInputToIso, toLimaLocalInput } from './notary-schedule';
import { useNotarySchedule } from './useNotarySchedule';
import { EMPTY_IDENTITY, IDENTITY_ATTACHMENT_ZONE, identityPayload, isIdentityDataReady, isReniecProhibitedVehicle, type IdentityDraft } from './stage3-reniec';
import { useStage3Attachments } from './useStage3Attachments';
import { Stage3GuaranteeSection } from './Stage3GuaranteeSection';
import { Stage3RentPaymentSection } from './Stage3RentPaymentSection';
import { uploadPaymentVoucher } from './stage3-voucher';
import { useStage3Collections } from './useStage3Collections';
import { Stage3TemplateSelectionSection } from './Stage3TemplateSelectionSection';
import { isLegalEntityDocumentType } from './stage1-documents';
import { computeRentalDaysFromWindow, formatRentalChargeBreakdown } from './rental-charge-breakdown';
import styles from './RentalStageForms.module.css';

/** DEC-ALQ-DRIVERRATE-001: monto > 0, maximo 2 decimales y hasta 8 enteros (DECIMAL(10,2)); mismo patron que el backend. */
const DAILY_RATE_PATTERN = /^(?!0+(\.0{1,2})?$)\d{1,8}(\.\d{1,2})?$/;

/**
 * ENTREGA-03 / ALQ-07 (excepción notarial) + ALQ-08 (garantía y contrato). Mapea a evaluate-notary,
 * approve-notary-exception, formalize-contract). Para los 4 modelos de
 * notaría obligatoria (Hilux, Colorado, Verna, Yaris - BR-ALQ-003) el
 * backend siempre devuelve MANDATORY y no hay alternativa que mostrar.
 */
export function Stage3ContractScreen() {
  const { id, state, rental, context, getIdToken, setRental } = useRentalWizard();
  const navigate = useNavigate();
  const { onBack, onStepSelect } = useWizardBack(id, 3, context);
  // Aprobar la excepcion notarial es un permiso explicito (RENTAL.APPROVE_NOTARY_EXCEPTION), no un rol.
  const { can } = usePermissions();
  const canApproveNotaryException = can('RENTAL', 'APPROVE_NOTARY_EXCEPTION');
  // La tarifa del conductor de la empresa se digita con el mismo permiso que formaliza el contrato (RENTAL.FORMALIZE_CONTRACT).
  const canSetDriverRate = can('RENTAL', 'FORMALIZE_CONTRACT');

  // La evaluación vigente sale del alquiler (que se recarga) salvo que acabemos de evaluar en esta pantalla.
  const [evaluationOverride, setEvaluation] = useState<NotaryEvaluationResponse | null>(null);
  const evaluation: NotaryEvaluationResponse | null = evaluationOverride ?? rental?.notaryEvaluation ?? null;
  // V-15: borrador de lo digitado (sin atestaciones ni archivos) para no entrar vacío al reabrir la pantalla antes de formalizar.
  const [initialDraft] = useState(() => loadStage3Draft(id));
  const [justification, setJustification] = useState(initialDraft?.justification ?? '');
  // null = el personal aun no tocó el monto: se propone la garantía exigida (tarifa de Flota, x2 con DOUBLE_DEPOSIT).
  const [paymentAmountInput, setPaymentAmountInput] = useState<string | null>(initialDraft?.paymentAmountInput ?? null);
  // Decisión 8: comprobante del cobro (método, nº de operación, pagador, voucher adjunto).
  const [paymentDraft, setPaymentDraft] = useState<PaymentProofDraft>(() => ({ ...emptyPaymentDraft(), ...(initialDraft?.payment ?? {}) }));
  // Ola 2 (30-nov): el alquiler se cobra en este mismo paso, con su propio comprobante y cuenta destino.
  const [rentDraftState, setRentDraft] = useState<PaymentProofDraft>(() => ({
    ...emptyPaymentDraft(),
    ...(initialDraft?.rentPayment ?? {}),
  }));
  // El monto sugerido se muestra mientras el personal no lo toque; al editarlo (o borrarlo) manda lo digitado.
  const [rentAmountTouched, setRentAmountTouched] = useState(false);
  // Un voucher ya subido no se vuelve a subir si el envio falla despues (evita documentos duplicados al reintentar).
  const uploadedVouchers = useRef(new WeakMap<File, string | undefined>());
  // Modalidad de identidad (con notaría / RENIEC), casilla biométrica o verificación RENIEC (o excepción de Gerencia) y sus opcionales.
  const [identityDraft, setIdentity] = useState<IdentityDraft>(EMPTY_IDENTITY);
  // Con Hilux, Colorado, Verna o Yaris la modalidad RENIEC no existe: manda siempre NOTARY.
  const reniecBlocked = isReniecProhibitedVehicle(rental?.vehicleModel);
  const identity: IdentityDraft = reniecBlocked ? { ...identityDraft, mode: 'NOTARY' } : identityDraft;
  // Adjuntos obligatorios del paso 3 (hoja del biométrico / constancia RENIEC).
  const attachments = useStage3Attachments({ rentalId: id, companyId: context?.companyId, branchId: context?.branchId, getIdToken });
  const [fingerprintTaken, setFingerprintTaken] = useState(false);
  // Bloque F4 (15-dic-2026): fecha/hora de atención en notaría (hora de Lima). Si el personal no la toca se evalúa «ahora» en el back.
  const [attendanceLocal, setAttendanceLocal] = useState(() => toLimaLocalInput(new Date()));
  const [attendanceTouched, setAttendanceTouched] = useState(false);
  const attendanceIso = limaLocalInputToIso(attendanceLocal);
  const { schedule: notarySchedulePreview, loading: notaryScheduleLoading } = useNotarySchedule(
    getIdToken,
    attendanceIso,
    rental?.status === 'NOTARY_EVALUATION',
  );

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluateError, setEvaluateError] = useState<string | null>(null);
  /** V-07: si el back volviera a exigir MFA reciente (MFA_RECENT_REQUIRED) para formalizar, se ofrece «Verificar MFA». Desde el 29-oct el back ya no lo exige (decision del usuario); este manejo queda como defensa. */
  const [mfaNeeded, setMfaNeeded] = useState(false);
  const { request: requestMfaStepUp, challenge: mfaChallenge } = useMfaStepUp();
  // O-61: el tipo de titular lo elige el personal; mientras no elija (y no haya borrador) se deriva del documento del
  // cliente (RUC -> persona juridica). Se deriva en el render, sin efecto, para no pisar nunca una eleccion manual.
  const [holderTypeChoice, setHolderType] = useState<ContractHolderType | null>(initialDraft?.holderType ?? null);
  const holderType: ContractHolderType =
    holderTypeChoice ?? (isLegalEntityDocumentType(rental?.customerDocumentType) ? 'LEGAL' : 'NATURAL');
  const [withCompanyDriver, setWithCompanyDriver] = useState(initialDraft?.withCompanyDriver ?? false);
  const [driverRate, setDriverRate] = useState('');
  const [rateBusy, setRateBusy] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);
  const [rateSaved, setRateSaved] = useState(false);
  const [templateSel, setTemplateSel] = useState<ContractTemplateSelectionResponse | null>(null);
  const [templateState, setTemplateState] = useState<'LOADING' | 'READY' | 'ERROR'>('LOADING');

  useEffect(() => {
    // Sin alquiler cargado el tipo de titular aun no esta derivado: no se guarda un valor provisional.
    if (!rental) return;
    saveStage3Draft(id, {
      holderType,
      withCompanyDriver,
      justification,
      paymentAmountInput,
      payment: {
        method: paymentDraft.method,
        operationNumber: paymentDraft.operationNumber,
        payerType: paymentDraft.payerType,
        payerName: paymentDraft.payerName,
        payerDocumentNumber: paymentDraft.payerDocumentNumber,
      },
      rentPayment: {
        method: rentDraftState.method,
        operationNumber: rentDraftState.operationNumber,
        payerType: rentDraftState.payerType,
        payerName: rentDraftState.payerName,
        payerDocumentNumber: rentDraftState.payerDocumentNumber,
        amount: rentDraftState.amount,
      },
    });
  }, [id, rental, holderType, withCompanyDriver, justification, paymentAmountInput, paymentDraft, rentDraftState]);

  const { suggestedRent, rentalDays, apiBreakdownLines, apiBreakdownSummary, contractRevalidation } = useStage3Collections({
    rentalId: id,
    companyId: context?.companyId,
    branchId: context?.branchId,
    getIdToken,
  });


  /**
   * La evaluación ya no es automática: la verificación de identidad (y su adjunto obligatorio) debe registrarse ANTES de evaluar
   * (con resultado determinista el alquiler avanza y no se puede reevaluar). Si queda pendiente de Gerencia
   * (MANUAL_REVIEW / THIRD_PATH_ELIGIBLE) se puede evaluar de nuevo mientras siga en evaluación notarial.
   */
  async function handleEvaluate() {
    if (!rental || !context || !isIdentityDataReady(identity, canApproveNotaryException)) return;
    if (attachments.isMissing(IDENTITY_ATTACHMENT_ZONE[identity.mode])) return;
    setEvaluating(true);
    setError(null);
    setEvaluateError(null);
    try {
      const idToken = await getIdToken();
      const payload = {
        ...identityPayload(identity),
        ...(attendanceTouched && attendanceIso ? { attendanceAt: attendanceIso } : {}),
      };
      const result = await evaluateNotary(idToken, id, context.companyId, context.branchId, rental.version, payload);
      setRental(result.rental);
      setEvaluation(result.evaluation);
    } catch (err) {
      const message =
        err instanceof RentalCommandError
          ? describeRentalError(err, 'No pudimos evaluar la matriz notarial. Intenta de nuevo.')
          : 'No pudimos evaluar la matriz notarial. Intenta de nuevo.';
      // El error se muestra junto al botón «Evaluar notaría» (no se duplica en el aviso general de la pantalla).
      setEvaluateError(message);
    } finally {
      setEvaluating(false);
    }
  }

  // Si el alquiler ya tiene una tarifa manual, se muestra en el campo.
  const manualRate = rental?.companyDriverCharge?.source === 'MANUAL' ? rental.companyDriverCharge.dailyRate : null;
  const [syncedManualRate, setSyncedManualRate] = useState<string | null>(null);
  useEffect(() => {
    if (manualRate && manualRate !== syncedManualRate) {
      setSyncedManualRate(manualRate);
      setDriverRate(manualRate);
    }
  }, [manualRate, syncedManualRate]);

  useEffect(() => {
    let cancelled = false;
    async function loadTemplate() {
      if (!rental || !context) return;
      setTemplateState('LOADING');
      try {
        const idToken = await getIdToken();
        const sel = await getContractTemplate(idToken, id, context.companyId, context.branchId, {
          holderType,
          withCompanyDriver,
        });
        if (cancelled) return;
        setTemplateSel(sel);
        setTemplateState('READY');
      } catch {
        if (cancelled) return;
        setTemplateSel(null);
        setTemplateState('ERROR');
      }
    }
    void loadTemplate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rental?.id, holderType, withCompanyDriver]);

  const needsException = Boolean(
    evaluation &&
      (evaluation.result === 'MANUAL_REVIEW' ||
        evaluation.result === 'THIRD_PATH_ELIGIBLE' ||
        isDoubleDepositPendingApproval(evaluation)),
  );
  const exceptionResolved = !needsException || !!evaluation?.approvedBy;
  const depositMinimum = rental?.vehicleDepositMinimum ?? null;
  // Garantía exigida: tarifa de Flota x multiplicador notarial (el back la devuelve ya calculada en requiredGuarantee).
  const requiredGuarantee = rental?.requiredGuarantee ?? null;
  const multiplier =
    evaluation?.result === 'DOUBLE_DEPOSIT' || evaluation?.depositMultiplier === 2
      ? 2
      : (requiredGuarantee ? (requiredGuarantee.multiplier ?? 1) : 1);
  const baseOrMultipliedMin = depositMinimum != null ? depositMinimum * multiplier : null;
  const requiredAmountNum = requiredGuarantee ? parseFloat(requiredGuarantee.amount) : baseOrMultipliedMin;
  const defaultAmountStr =
    requiredGuarantee?.amount ?? (baseOrMultipliedMin != null ? baseOrMultipliedMin.toFixed(2) : '');
  const paymentAmount = paymentAmountInput ?? defaultAmountStr;
  const paymentAmountNum = paymentAmount ? parseFloat(paymentAmount) : null;
  const depositBelowMinimum = requiredAmountNum != null && paymentAmountNum != null && paymentAmountNum < requiredAmountNum;
  const breakdown = computeGuaranteeBreakdown(paymentAmountNum, rental?.reservationCredit ?? null, rental?.deposit ?? null);
  const hasTemplate = templateState === 'READY' && !!templateSel?.template;
  // Con conductor de la empresa NO hay garantia (DEC-ALQ-COMPANY-DRIVER-004): se omite el cobro y la reserva se descuenta del alquiler.
  const contractIsCompanyDriver = !!rental?.contract?.contractVariant?.endsWith('_WITH_DRIVER');
  const noDeposit = withCompanyDriver || rental?.depositRequired === false || contractIsCompanyDriver;
  const rentReservationDiscount = noDeposit ? getReservationCreditAmount(rental?.reservationCredit) : 0;
  // DEC-ALQ-DRIVERRATE-001 (F-02): tarifa diaria del conductor de la empresa. La variante solo se conoce en el contrato
  // formalizado; antes de formalizar vale lo marcado en el checkbox y la tarifa digitada se guarda justo despues.
  const showDriverRate = withCompanyDriver || contractIsCompanyDriver;
  const driverRateTrim = driverRate.trim();
  const driverRateValid = driverRateTrim === '' || DAILY_RATE_PATTERN.test(driverRateTrim);
  const driverCharge = rental?.companyDriverCharge ?? null;
  // Respuestas 2026-10-20 #2 (rentals.yaml 1.12.0): con conductor de la empresa la tarifa diaria es OBLIGATORIA (se digita a mano)
  // y solo se puede editar mientras el alquiler esté en PENDING_DELIVERY (o antes de formalizar); después, 409 COMPANY_DRIVER_RATE_CLOSED.
  const rateClosed =
    !!rental && ['ACTIVE', 'EXTENSION_PENDING', 'RETURN_IN_PROGRESS', 'CLOSED', 'CANCELLED'].includes(rental.status);
  // F3: una vez formalizado el contrato (PENDING_DELIVERY en adelante) el API ya no admite pagos, notaria ni huella: solo lectura.
  const formalized =
    !!rental &&
    ['PENDING_DELIVERY', 'ACTIVE', 'EXTENSION_PENDING', 'RETURN_IN_PROGRESS', 'CLOSED', 'CANCELLED'].includes(rental.status);
  // Contrato ya formalizado y entrega pendiente: el paso es de solo lectura, pero se puede seguir a la etapa 4.
  // Con conductor de la empresa el botón «Continuar a la entrega» ya vive en su sección (bloqueado hasta definir la tarifa).
  const canContinueToDelivery = !!rental && rental.status === 'PENDING_DELIVERY' && !contractIsCompanyDriver;
  const rateDefined = driverCharge?.source === 'MANUAL';
  const paymentErrors = validatePaymentDraft(paymentDraft, { externalAgentFields: true });
  // El comprobante solo se exige si queda diferencia por cobrar (si la reserva cubre toda la garantía no hay cobro).
  const needsPaymentProof = !noDeposit && breakdown.toCollect > 0;
  const paymentReady = !needsPaymentProof || !hasPaymentErrors(paymentErrors);
  // Punto 12 / H-P1b (10-dic-2026): con conductor de la empresa, la tarifa diaria × días se suma al total del alquiler.
  const effectiveDays =
    rentalDays ??
    driverCharge?.days ??
    computeRentalDaysFromWindow(rental?.startAt, rental?.expectedEndAt) ??
    1;
  const driverDailyRateNum =
    showDriverRate && driverRateTrim && driverRateValid
      ? Number(driverRateTrim)
      : showDriverRate && driverCharge?.configured && driverCharge.dailyRate
        ? Number(driverCharge.dailyRate)
        : null;
  const driverServiceSubtotal =
    showDriverRate && driverDailyRateNum != null && Number.isFinite(driverDailyRateNum) && driverDailyRateNum > 0
      ? Math.round(driverDailyRateNum * effectiveDays * 100) / 100
      : 0;
  const grossSuggestedRent =
    suggestedRent != null
      ? Math.round((suggestedRent + driverServiceSubtotal) * 100) / 100
      : driverServiceSubtotal > 0
        ? driverServiceSubtotal
        : null;
  const effectiveSuggestedRent =
    grossSuggestedRent != null && rentReservationDiscount > 0
      ? Math.max(0, Math.round((grossSuggestedRent - rentReservationDiscount) * 100) / 100)
      : grossSuggestedRent;
  const chargeBreakdownSummary = formatRentalChargeBreakdown({
    apiSummaryText: showDriverRate && driverRateTrim ? null : apiBreakdownSummary,
    apiLines: showDriverRate && driverRateTrim ? null : apiBreakdownLines,
    rentalSubtotal: suggestedRent,
    driverDailyRate: showDriverRate ? driverDailyRateNum : null,
    driverDays: showDriverRate ? effectiveDays : null,
    driverSubtotal: showDriverRate ? driverServiceSubtotal : null,
    reservationDiscount: rentReservationDiscount,
    totalLabel: 'Total',
  });
  const rentDraft = !rentAmountTouched && effectiveSuggestedRent != null
    ? { ...rentDraftState, amount: effectiveSuggestedRent.toFixed(2) }
    : rentDraftState;
  const handleRentChange = (next: PaymentProofDraft) => {
    if (next.amount !== rentDraft.amount) setRentAmountTouched(true);
    setRentDraft(next);
  };
  const rentErrors = validatePaymentDraft(rentDraft, { requireAmount: true });
  const rentReady = !hasPaymentErrors(rentErrors);
  const rentAmountNum = Number(rentDraft.amount) > 0 ? Number(rentDraft.amount) : null;
  const notaryEvaluated = Boolean(evaluation);
  const canFormalize =
    notaryEvaluated &&
    fingerprintTaken &&
    (!withCompanyDriver || (driverRateTrim !== '' && driverRateValid)) &&
    exceptionResolved &&
    (noDeposit || (!!paymentAmount && !depositBelowMinimum)) &&
    paymentReady &&
    rentReady &&
    !rental?.contract &&
    hasTemplate;
  const formalizeContinueHint =
    !formalized && !canContinueToDelivery && !notaryEvaluated
      ? 'Antes de formalizar completa la verificación de identidad (biométrica o RENIEC) y pulsa “Evaluar notaría”.'
      : null;

  async function handleApproveException() {
    if (!rental || !context || justification.trim().length < 10) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await getIdToken();
      const updated = await approveNotaryException(
        idToken,
        id,
        context.companyId,
        context.branchId,
        rental.version,
        justification.trim(),
      );
      setRental(updated);
      if (updated.notaryEvaluation) setEvaluation(updated.notaryEvaluation);
    } catch (err) {
      if (err instanceof RentalCommandError) setError(err.message);
      else setError('No pudimos aprobar la excepción.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFormalize(freshToken?: string) {
    if (!rental || !context) return;
    if ((needsPaymentProof && hasPaymentErrors(paymentErrors)) || !rentReady) {
      setConfirmOpen(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const idToken = freshToken ?? (await getIdToken());
      // Decisión 8 + Ola 2: cada cobro (garantía y alquiler) sube su propio voucher como documento PAYMENT_VOUCHER y
      // envía su id. Un voucher ya subido se reutiliza si el envío falla más adelante.
      let payment: GuaranteePaymentBody | undefined;
      let rentPayment: RentPaymentBody | undefined;
      const ensureVoucher = async (file: File): Promise<string | undefined> => {
        if (uploadedVouchers.current.has(file)) return uploadedVouchers.current.get(file);
        const voucherId = await uploadPaymentVoucher({
          idToken, rentalId: id, companyId: context.companyId, branchId: context.branchId, file,
        });
        uploadedVouchers.current.set(file, voucherId);
        return voucherId;
      };
      try {
        if (needsPaymentProof && paymentDraft.file) {
          const voucherId = await ensureVoucher(paymentDraft.file);
          const secondaryId = paymentDraft.secondary?.file ? await ensureVoucher(paymentDraft.secondary.file) : undefined;
          payment = toGuaranteePaymentBody(paymentDraft, rental.customerName, voucherId, secondaryId);
        }
        if (rentDraft.file) {
          const rentVoucherId = await ensureVoucher(rentDraft.file);
          const rentSecondaryId = rentDraft.secondary?.file ? await ensureVoucher(rentDraft.secondary.file) : undefined;
          rentPayment = toRentPaymentBody(rentDraft, rental.customerName, rentVoucherId, rentSecondaryId);
        }
      } catch (uploadErr) {
        setError(describeRentalError(uploadErr, 'No pudimos subir el comprobante de pago. Intenta de nuevo.'));
        setConfirmOpen(false);
        return;
      }
      // templateVersionId se omite: el backend resuelve la plantilla ACTIVE
      // vigente de la empresa (BR-DOC-002).
      const updated = await formalizeContract(
        idToken,
        id,
        context.companyId,
        context.branchId,
        rental.version,
        `CONTRATO-${rental.id.slice(0, 8)}`,
        noDeposit ? null : paymentAmount,
        noDeposit ? null : 'PEN',
        undefined,
        { holderType, withCompanyDriver },
        payment,
        fingerprintTaken,
        rentPayment,
        withCompanyDriver && driverRateTrim && driverRateValid ? driverRateTrim : undefined,
      );
      // C1 Ronda 4: solo llama a setCompanyDriverDailyRate si formalizeContract no dejó ya guardada esa misma tarifa.
      const savedRate = updated.companyDriverCharge?.dailyRate ?? null;
      const alreadySavedSameRate =
        savedRate != null &&
        Math.abs(Number(savedRate) - Number(driverRateTrim)) < 0.005;
      if (withCompanyDriver && driverRateTrim && canSetDriverRate && !alreadySavedSameRate) {
        try {
          const withRate = await setCompanyDriverDailyRate(
            idToken,
            id,
            context.companyId,
            context.branchId,
            updated.version,
            driverRateTrim,
          );
          setRental(withRate);
        } catch (rateErr) {
          setRental(updated);
          setConfirmOpen(false);
          setRateError(
            `El contrato quedó formalizado, pero no pudimos guardar la tarifa diaria: ${describeRentalError(rateErr, 'intenta de nuevo')} ` +
              'Digítala en «Servicio de conductor de la empresa» y pulsa «Guardar tarifa».',
          );
          return;
        }
      } else {
        setRental(updated);
      }
      setConfirmOpen(false);
      clearStage3Draft(id);
      navigate(`/alquileres/${id}/entrega-04`, { state: context });
    } catch (err) {
      if (err instanceof RentalCommandError && err.problem?.code === 'MFA_RECENT_REQUIRED') {
        setMfaNeeded(true);
        setError('Para formalizar el contrato debes verificar tu identidad con MFA (válida por 5 minutos). Pulsa «Verificar MFA» y se reintentará la formalización.');
      } else if (err instanceof RentalCommandError) {
        setError(describeRentalError(err, err.message));
      } else setError('No pudimos formalizar el contrato.');
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  }

  /** V-07: reto TR-03 (contrasena + TOTP) y reintento UNICO de la formalizacion con el token renovado. */
  async function handleVerifyMfa() {
    try {
      const freshToken = await requestMfaStepUp();
      setMfaNeeded(false);
      await handleFormalize(freshToken);
    } catch (err) {
      if (err instanceof MfaStepUpCancelledError) setError(err.message);
      else setError('No pudimos verificar el MFA. Intenta de nuevo.');
    }
  }

  async function handleSaveDriverRate() {
    if (!rental || !context || !driverRateValid || !driverRateTrim) return;
    setRateBusy(true);
    setRateError(null);
    setRateSaved(false);
    try {
      const idToken = await getIdToken();
      const updated = await setCompanyDriverDailyRate(
        idToken,
        id,
        context.companyId,
        context.branchId,
        rental.version,
        driverRateTrim,
      );
      setRental(updated);
      setRateSaved(true);
    } catch (err) {
      setRateError(describeRentalError(err, 'No pudimos guardar la tarifa diaria.'));
    } finally {
      setRateBusy(false);
    }
  }

  if (state === 'LOADING') return <p className={styles.statusText}>Cargando expediente…</p>;
  if (state === 'RECOVERABLE_ERROR' || state === 'NOT_FOUND' || !rental) {
    return <p className={styles.statusText}>No pudimos cargar el expediente. Intenta de nuevo.</p>;
  }

  return (
    <RentalWizardShell
      stage={3}
      onBack={onBack}
      onStepSelect={onStepSelect}
      cancelControl={<CancelRentalControl rental={rental} context={context} getIdToken={getIdToken} />}
      title="Garantía y contrato"
      onContinue={() => (canContinueToDelivery ? navigate(`/alquileres/${id}/entrega-04`, { state: context }) : setConfirmOpen(true))}
      continueLabel={canContinueToDelivery ? 'Continuar a la entrega' : 'Formalizar y continuar'}
      continueDisabled={canContinueToDelivery ? false : !canFormalize}
      continueHint={formalizeContinueHint}
      continueBusy={busy}
      errorMessage={error}
    >
      {mfaNeeded && (
        <div className={styles.reviewSection}>
          <Button type="button" variant="secondary" onClick={() => void handleVerifyMfa()} disabled={busy}>
            Verificar MFA
          </Button>
        </div>
      )}
      <MfaChallengeModal {...mfaChallenge} />
      {formalized && (
        <p className={styles.statusText} role="status" data-testid="stage3-readonly-notice">
          Este paso ya no se puede modificar: el contrato está formalizado y los pagos quedaron registrados. Para revisar el
          detalle abre el expediente.
        </p>
      )}

      {!formalized && (
        <>
      <Stage3NotarySection
        rental={rental}
        noDeposit={noDeposit}
        evaluating={evaluating}
        evaluateError={evaluateError}
        responsibilityDoc={{ companyId: context?.companyId, branchId: context?.branchId, getIdToken }}
        evaluation={evaluation}
        needsException={needsException}
        identity={identity}
        onIdentityChange={setIdentity}
        attachments={attachments}
        canApproveNotaryException={canApproveNotaryException}
        justification={justification}
        busy={busy}
        onEvaluate={() => void handleEvaluate()}
        onJustificationChange={setJustification}
        onApproveException={handleApproveException}
        notarySchedule={{
          attendanceLocal,
          onAttendanceChange: (value) => {
            setAttendanceLocal(value);
            setAttendanceTouched(true);
          },
          schedule: notarySchedulePreview,
          loading: notaryScheduleLoading,
          closed: notarySchedulePreview ? !notarySchedulePreview.evaluation.isOpen : false,
          vehicleProhibited: reniecBlocked,
          doubleDepositRequested: identity.mode === 'RENIEC',
          onUseNextSlot: () => {
            const next = notarySchedulePreview?.evaluation.nextAvailableSlot;
            if (!next) return;
            setAttendanceLocal(toLimaLocalInput(new Date(next)));
            setAttendanceTouched(true);
          },
          onRequestDoubleDeposit: () => setIdentity({ ...identityDraft, mode: 'RENIEC' }),
          disabled: evaluating,
        }}
      />

      <Stage3TemplateSelectionSection
        holderType={holderType}
        setHolderType={setHolderType}
        withCompanyDriver={withCompanyDriver}
        setWithCompanyDriver={setWithCompanyDriver}
        templateState={templateState}
        templateSel={templateSel}
      />

      {contractRevalidation && (
        <p className={styles.statusText} role="status" data-testid="contract-reopened-notice">
          Gerencia reabrió esta contratación: el número de contrato anterior quedó anulado. El cliente debe dar su huella
          de nuevo antes de formalizar.
        </p>
      )}

      <fieldset className={styles.fieldset}>
        <legend>Huella dactilar</legend>
        <p className={styles.fieldHint}>El contrato se firma en papel; aquí solo se registra la toma de huella.</p>
        <label className={styles.checkboxRow} style={{ marginTop: '0.75rem' }}>
          <input
            type="checkbox"
            checked={fingerprintTaken}
            onChange={(e) => setFingerprintTaken(e.target.checked)}
            data-testid="fingerprint-taken-checkbox"
          />
          Toma de huella dactilar física en contrato impreso
        </label>
        {!fingerprintTaken && (
          <p className={styles.fieldHint}>La toma de huella dactilar física es obligatoria para formalizar.</p>
        )}
      </fieldset>

        </>
      )}

      <Stage3CompanyDriverSection
        id={id}
        context={context}
        showDriverRate={showDriverRate}
        canSetDriverRate={canSetDriverRate}
        rateBusy={rateBusy}
        rateClosed={rateClosed}
        rateError={rateError}
        rateSaved={rateSaved}
        rateDefined={rateDefined}
        contractIsCompanyDriver={contractIsCompanyDriver}
        driverCharge={driverCharge}
        driverRate={driverRate}
        driverRateValid={driverRateValid}
        driverRateTrim={driverRateTrim}
        setDriverRate={setDriverRate}
        setRateSaved={setRateSaved}
        onSaveRate={handleSaveDriverRate}
      />

      {!formalized && (
        <>
      <Stage3RentPaymentSection
        draft={rentDraft}
        onChange={handleRentChange}
        errors={rentErrors}
        suggestedAmount={suggestedRent}
        totalSuggestedAmount={effectiveSuggestedRent}
        breakdownSummary={chargeBreakdownSummary}
        reservationDiscountAmount={rentReservationDiscount}
      />

      <Stage3GuaranteeSection
        noDeposit={noDeposit}
        requiredGuarantee={requiredGuarantee}
        depositMinimum={depositMinimum}
        paymentAmount={paymentAmount}
        setPaymentAmountInput={setPaymentAmountInput}
        depositBelowMinimum={depositBelowMinimum}
        requiredAmountNum={requiredAmountNum}
        rental={rental}
        paymentAmountNum={paymentAmountNum}
        breakdown={breakdown}
        needsPaymentProof={needsPaymentProof}
        paymentDraft={paymentDraft}
        setPaymentDraft={setPaymentDraft}
        paymentErrors={paymentErrors}
      />

        </>
      )}

      <Stage3ConfirmModal
        confirmOpen={confirmOpen}
        noDeposit={noDeposit}
        driverRateTrim={driverRateTrim}
        canSetDriverRate={canSetDriverRate}
        breakdown={breakdown}
        rentAmount={rentAmountNum}
        rentReservationDiscount={rentReservationDiscount}
        chargeBreakdownSummary={chargeBreakdownSummary}
        busy={busy}
        onClose={() => setConfirmOpen(false)}
        onFormalize={() => void handleFormalize()}
      />
    </RentalWizardShell>
  );
}
