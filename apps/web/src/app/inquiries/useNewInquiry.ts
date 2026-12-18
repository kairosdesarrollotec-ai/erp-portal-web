import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import { describeErrorMessageSafe } from '../shared/errors/api-error-message';
import { createInquiry, closeInquiry, InquiryCommandError } from './inquiries-client';
import { useWorkContextForInquiries } from './useWorkContextForInquiries';
import { validateNewInquiryForm, hasInquiryFormErrors, type InquiryFormErrors } from './inquiries-validation';
import type { Customer } from '../customers/customers-client';
import { useInquiryCustomerSearch } from './useInquiryCustomerSearch';
import { isVirtualInquiryChannel, type DisplayMode, type InquiryChannel } from './inquiry-status';

export type NewInquiryScreenState = 'READY' | 'SAVING' | 'RECOVERABLE_ERROR';
export type AutosaveStatus = 'idle' | 'saving' | 'saved';
export type Nationality = 'PERUANO' | 'EXTRANJERO';

export interface NewInquiryFormData {
  channel: InquiryChannel;
  displayMode: DisplayMode;
  customerId?: string | null;
  customerName: string;
  /** Semáforo del cliente seleccionado (29-oct #3: ROJO no se atiende en ningún proceso). */
  customerRiskStatus?: 'NORMAL' | 'AMBAR' | 'ROJO' | null;
  documentType: string;
  document: string;
  nationality: Nationality;
  destination: string;
  destinationId?: string | null;
  travelDate: string;
  travelers: number;
  travelDays: number;
  touristUse: boolean | null;
  isDirtRoad: boolean;
  /** null = sin preferencia. */
  requestedTransmission: 'MANUAL' | 'AUTOMATIC' | null;
  plan: 'NORMAL' | 'PLUS' | 'LIBRE';
}

const INITIAL_FORM: NewInquiryFormData = {
  channel: 'PRESENCIAL',
  displayMode: 'PRESENCIAL',
  customerId: null,
  customerName: '',
  documentType: 'DNI',
  document: '',
  nationality: 'PERUANO',
  destination: '',
  destinationId: null,
  travelDate: '',
  travelers: 1,
  travelDays: 1,
  touristUse: null,
  isDirtRoad: false,
  requestedTransmission: null,
  plan: 'NORMAL',
};

/**
 * Hallazgo de revision PR#11 (Criticos #1 y #2, "los datos capturados no
 * se envian" / "autoguardado falso"): el backend de este corte de HU-26
 * (TDD-CON-001.md 11.1) SOLO persiste `channel` y `touristUse` en
 * `POST /inquiries` - no existe un endpoint de borrador server-side. Antes
 * el indicador "Guardando…"/"Guardado" se simulaba con un `setTimeout` de
 * 600ms que no guardaba nada en ningun lado (ni servidor ni local) - una
 * recarga de pagina perdia todo lo capturado (nombre, documento,
 * nacionalidad, destino, fecha, personas, dias) sin ningun aviso.
 *
 * Ahora el borrador se guarda de verdad en `sessionStorage` (debounce de
 * 400ms) y se restaura al montar la pantalla - "Guardado" ya no es una
 * mentira, es "guardado en este dispositivo" (ver el texto exacto en
 * NewInquiryScreen.tsx). Esto no sustituye el guardado en servidor que
 * pide el contrato UX (punto 7/14 de PANTALLAS-V3-B-CONSULTA.md) - sigue
 * siendo una limitacion documentada mientras el backend no exponga un
 * endpoint de borrador - pero cierra el hueco real de perdida silenciosa
 * de datos ante un refresh accidental.
 */
const DRAFT_SESSION_KEY = 'kairos.consultas.nueva.borrador';
const AUTOSAVE_DEBOUNCE_MS = 400;

function loadStoredDraft(): NewInquiryFormData | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_SESSION_KEY);
    if (!raw) return null;
    // V-13 (29-oct): el borrador protege contra un refresh accidental, pero el CLIENTE no se arrastra de una
    // consulta/prueba anterior: siempre se vuelve a elegir (y con el cliente, sus datos de identidad).
    const stored = JSON.parse(raw) as Partial<NewInquiryFormData>;
    return {
      ...INITIAL_FORM,
      ...stored,
      customerId: INITIAL_FORM.customerId,
      customerName: INITIAL_FORM.customerName,
      customerRiskStatus: INITIAL_FORM.customerRiskStatus,
      documentType: INITIAL_FORM.documentType,
      document: INITIAL_FORM.document,
      nationality: INITIAL_FORM.nationality,
    };
  } catch {
    return null;
  }
}

function storeDraft(form: NewInquiryFormData) {
  try {
    sessionStorage.setItem(DRAFT_SESSION_KEY, JSON.stringify(form));
  } catch {
    // sessionStorage puede no estar disponible (privado/bloqueado) - no bloquea la pantalla
  }
}

function clearStoredDraft() {
  try {
    sessionStorage.removeItem(DRAFT_SESSION_KEY);
  } catch {
    // ignorar
  }
}

/**
 * Decision 22-oct: en modalidad PRESENCIAL el canal que viaja al backend es PRESENCIAL
 * (antes se enviaba el WHATSAPP por defecto). Solo en VIRTUAL se usa el canal elegido.
 */
export function effectiveInquiryChannel(form: Pick<NewInquiryFormData, 'displayMode' | 'channel'>): InquiryChannel {
  if (form.displayMode === 'PRESENCIAL') return 'PRESENCIAL';
  return isVirtualInquiryChannel(form.channel) ? form.channel : 'WHATSAPP';
}

export function useNewInquiry() {
  const { context } = useWorkContextForInquiries();
  const navigate = useNavigate();
  const [form, setForm] = useState<NewInquiryFormData>(() => loadStoredDraft() ?? INITIAL_FORM);
  const [state, setState] = useState<NewInquiryScreenState>('READY');
  const [autosave, setAutosave] = useState<AutosaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<InquiryFormErrors>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const isFirstRender = useRef(true);

  const onCustomerSelected = useCallback((customer: Customer) => {
    // Al cambiar de cliente se descarta el error del cliente anterior (p. ej. el aviso de estado ROJO).
    setError(null);
    setForm((prev) => ({
      ...prev,
      customerId: customer.id,
      customerName: customer.fullName,
      customerRiskStatus: customer.riskStatus ?? null,
      documentType: customer.documentType,
      document: customer.documentNumber,
      nationality: (customer.nationality as Nationality) || 'PERUANO',
    }));
  }, []);

  const {
    customerSearchQuery,
    setCustomerSearchQuery,
    customerSearchResults,
    searchingCustomers,
    selectCustomer,
    isNewCustomerModalOpen,
    modalLoading,
    modalError,
    openNewCustomerModal,
    closeNewCustomerModal,
    handleCreateCustomer,
  } = useInquiryCustomerSearch(context, onCustomerSelected);

  const clearSelectedCustomer = useCallback(() => {
    setError(null);
    setForm((prev) => ({ ...prev, customerId: null, customerRiskStatus: null }));
  }, []);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    setAutosave('saving');
    const timer = setTimeout(() => {
      storeDraft(form);
      setAutosave('saved');
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [form]);

  function updateForm(patch: Partial<NewInquiryFormData>) {
    setForm((prev) => ({ ...prev, ...patch }));
    if (submitAttempted) {
      setFieldErrors(validateNewInquiryForm({ ...form, ...patch }));
    }
  }

  async function submit() {
    setSubmitAttempted(true);
    const errors = validateNewInquiryForm(form);
    setFieldErrors(errors);
    if (hasInquiryFormErrors(errors)) {
      setError('Revisa los campos marcados antes de continuar.');
      return;
    }
    if (!context) return;
    setState('SAVING');
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();

      const inquiryPayload: {
        companyId: string;
        branchId: string;
        channel: InquiryChannel;
        customerId?: string;
        touristUse: boolean;
        prospect?: {
          fullName: string;
          documentType: string;
          documentNumber: string;
          nationality: Nationality;
        };
        destination: string;
        destinationId?: string | null;
        estimatedDays: number;
        travelStartDate?: string;
        partySize?: number;
        isDirtRoad?: boolean;
        requestedTransmission?: 'MANUAL' | 'AUTOMATIC' | null;
      } = {
        companyId: context.companyId,
        branchId: context.branchId,
        channel: effectiveInquiryChannel(form),
        touristUse: form.touristUse ?? false,
        destination: form.destination.trim(),
        ...(form.destinationId ? { destinationId: form.destinationId } : {}),
        estimatedDays: form.travelDays,
        travelStartDate: form.travelDate || undefined,
        partySize: form.travelers,
        isDirtRoad: form.isDirtRoad,
        ...(form.requestedTransmission ? { requestedTransmission: form.requestedTransmission } : {}),
      };

      // Rediseño CON-02: `validateNewInquiryForm` ya exige `customerId` antes
      // de llegar aqui (no hay campos manuales para armar un `prospect`) -
      // `prospect` queda en el tipo del payload solo por compatibilidad con
      // `createInquiry` (inquiries-client.ts), no se construye mas.
      inquiryPayload.customerId = form.customerId ?? undefined;

      const created = await createInquiry(idToken, inquiryPayload);
      clearStoredDraft();
      navigate(`/consultas/${created.id}/vehiculos`, {
        state: {
          ...context,
          customerId: form.customerId ?? undefined,
          customerName: form.customerName,
          destination: form.destination,
          travelDate: form.travelDate,
          travelers: form.travelers,
          travelDays: form.travelDays,
          displayMode: form.displayMode,
          channel: effectiveInquiryChannel(form),
          touristUse: created.touristUse,
          version: created.version,
          isDirtRoad: form.isDirtRoad,
          requestedTransmission: form.requestedTransmission,
          plan: form.plan,
        },
      });
    } catch (err) {
      setState('READY');
      setError(
        err instanceof InquiryCommandError
          ? err.message
          : describeErrorMessageSafe(err, 'No se pudo registrar la consulta. Intenta de nuevo.'),
      );
    }
  }

  /**
   * BR-CON-004/TDD-CON-001 - caso obligatorio: el cliente rechaza el uso
   * turistico -> cierre inmediato, sin pasar por CON-03. Se crea la
   * Consulta (para dejar registro auditable) y se cierra en el mismo paso.
   * No se exige la validacion completa del formulario aqui: es una salida
   * temprana, no el camino que llega a CON-03.
   */
  /**
   * Actualizado junto con submit() (ver comentario de createInquiry en
   * inquiries-client.ts): el backend exige el mismo snapshot minimo
   * (nombre del prospecto, nacionalidad, destino, dias) incluso para el
   * cierre inmediato por rechazo de uso turistico - no es un atajo que
   * pueda saltarse la validacion. Se reutiliza `validateNewInquiryForm`
   * para no duplicar las reglas ni dejar pasar un `destination` vacio que
   * el backend rechazaria con 400.
   */
  async function closeWithoutTouristUse() {
    if (!context) return;
    setSubmitAttempted(true);
    const errors = validateNewInquiryForm(form);
    setFieldErrors(errors);
    if (hasInquiryFormErrors(errors)) {
      setError('Revisa los campos marcados antes de continuar.');
      return;
    }
    setState('SAVING');
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();

      const closePayload: {
        companyId: string;
        branchId: string;
        channel: InquiryChannel;
        customerId?: string;
        touristUse: boolean;
        prospect?: {
          fullName: string;
          documentType: string;
          documentNumber: string;
          nationality: Nationality;
        };
        destination: string;
        destinationId?: string | null;
        estimatedDays: number;
        travelStartDate?: string;
        partySize?: number;
      } = {
        companyId: context.companyId,
        branchId: context.branchId,
        channel: effectiveInquiryChannel(form),
        touristUse: false,
        destination: form.destination.trim(),
        ...(form.destinationId ? { destinationId: form.destinationId } : {}),
        estimatedDays: form.travelDays,
        travelStartDate: form.travelDate || undefined,
        partySize: form.travelers,
      };

      closePayload.customerId = form.customerId ?? undefined;

      const created = await createInquiry(idToken, closePayload);
      await closeInquiry(idToken, created.id, created.version, context.companyId, context.branchId, 'SIN_USO_TURISTICO', 'El cliente no confirma uso turístico.');
      clearStoredDraft();
      navigate('/consultas', { state: context });
    } catch (err) {
      setState('READY');
      setError(
        err instanceof InquiryCommandError
          ? err.message
          : describeErrorMessageSafe(err, 'No se pudo cerrar la consulta. Intenta de nuevo.'),
      );
    }
  }

  return {
    context,
    form,
    state,
    autosave,
    error,
    fieldErrors,
    updateForm,
    submit,
    closeWithoutTouristUse,
    customerSearchQuery,
    setCustomerSearchQuery,
    customerSearchResults,
    searchingCustomers,
    selectCustomer,
    clearSelectedCustomer,
    isNewCustomerModalOpen,
    modalLoading,
    modalError,
    openNewCustomerModal,
    closeNewCustomerModal,
    handleCreateCustomer,
  };
}
