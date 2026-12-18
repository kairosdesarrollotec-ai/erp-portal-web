import {
  describeErrorMessageSafe,
  isNetworkFailure,
  NETWORK_ERROR_MESSAGE,
} from '../shared/errors/api-error-message';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import {
  getInquiry,
  quoteInquiry,
  selectLatestQuotation,
  InquiryApiError,
  InquiryCommandError,
  inquiryCommandErrorMessage,
  type InquiryDetail,
} from './inquiries-client';
import { useWorkContextForInquiries } from './useWorkContextForInquiries';
import { listVehicles, FleetApiError, type FleetVehicle } from '../fleet/fleet-client';
import type { InquiriesWorkContext, InquiryNavState } from './inquiries-nav-state';
import { addDaysToDateOnly, limaDateToInstant } from '../shared/lima-time';
import { FIVI_VENCE_HOY_LABEL } from '../fleet/fleet-operational-block';

/** CON-03 - estados READY/LOADING/EMPTY/STALE_VERSION/RECOVERABLE_ERROR (contrato punto 9). */
export type InquiryVehiclesState = 'LOADING' | 'READY' | 'EMPTY' | 'STALE_VERSION' | 'RECOVERABLE_ERROR';

/** La disponibilidad de Fleet nunca se muestra vigente pasados 5 minutos (punto 14). */
const STALE_AFTER_MS = 5 * 60 * 1000;
const STALE_CHECK_INTERVAL_MS = 15 * 1000;

const PLACEHOLDER_PHOTO_URL =
  'https://images.unsplash.com/photo-1502877338535-766e1452684a?w=480&q=60';

/** Vehículo de Fleet adaptado a lo que necesita la UI de cotización. */
export interface InquiryVehicle {
  id: string;
  model: string;
  photoUrl: string;
  dailyRate: number;
  currency: string;
  /** false = ocupado en la ventana del viaje (solo si se consulto con fechas). */
  available: boolean;
  operationalAvailable?: boolean;
  conflictFrom?: string;
  conflictTo?: string;
  reason?: string;
  blockingIncidentId?: string;
  /** Capacidad de pasajeros del vehiculo (null = dato faltante en Flota). */
  passengerCapacity: number | null;
  /** Avisos de datos faltantes del vehiculo (no bloquean la cotizacion). */
  vehicleWarnings: string[];
  suitableForTrocha?: boolean;
  rateNormal?: number | null;
  ratePlus?: number | null;
  rateLibre?: number | null;
  fuelPenaltyPerLine?: number | null;
}

/**
 * Ventana de disponibilidad del viaje: desde la fecha de viaje a las 00:00 de Lima
 * (DEC-TZ-LIMA-001) hasta esa fecha + dias estimados (tambien 00:00 de Lima). Sin fecha
 * valida o sin dias, no hay ventana y el catalogo se pide sin filtro de disponibilidad.
 */
export function buildAvailabilityWindow(
  travelDate: string | null | undefined,
  travelDays: number | null | undefined,
): { availableFrom: string; availableTo: string } | null {
  const day = travelDate?.slice(0, 10) ?? '';
  const availableFrom = limaDateToInstant(day);
  if (!availableFrom) return null;
  if (!travelDays || travelDays < 1) return null;
  const endDay = addDaysToDateOnly(day, Math.floor(travelDays));
  const availableTo = endDay ? limaDateToInstant(endDay) : null;
  if (!availableTo) return null;
  return { availableFrom, availableTo };
}

function toInquiryVehicle(vehicle: FleetVehicle): InquiryVehicle | null {
  if (vehicle.dailyRate == null) return null;
  const rawAvail = vehicle.availability as Record<string, unknown> | undefined;
  const rawVehicle = vehicle as unknown as Record<string, unknown>;

  const operationalAvailable =
    rawVehicle.operationalAvailable !== false && rawAvail?.operationalAvailable !== false;
  const operationalBlockReason =
    (rawVehicle.operationalBlockReason as string | undefined) ??
    (rawAvail?.operationalBlockReason as string | undefined) ??
    (rawAvail?.reason as string | undefined);

  const isAvailable =
    operationalAvailable && (vehicle.availability ? vehicle.availability.available !== false : true);

  const reason = !operationalAvailable
    ? (operationalBlockReason ?? 'No disponible por pendientes operativos')
    : (rawAvail?.reason as string | undefined);

  const blockingIncidentId =
    (rawVehicle.blockingIncidentId as string | undefined) ??
    (rawAvail?.blockingIncidentId as string | undefined);

  return {
    id: vehicle.id,
    model: `${vehicle.brand} ${vehicle.model}`.trim(),
    photoUrl: vehicle.photoUrl ?? PLACEHOLDER_PHOTO_URL,
    dailyRate: vehicle.dailyRate,
    currency: 'PEN',
    available: isAvailable,
    operationalAvailable,
    conflictFrom: vehicle.availability?.conflictFrom,
    conflictTo: vehicle.availability?.conflictTo,
    reason,
    blockingIncidentId,
    passengerCapacity: vehicle.passengerCapacity ?? null,
    suitableForTrocha: vehicle.suitableForTrocha ?? false,
    rateNormal: vehicle.rateNormal ?? vehicle.dailyRate,
    ratePlus: vehicle.ratePlus,
    rateLibre: vehicle.rateLibre,
    fuelPenaltyPerLine: vehicle.fuelPenaltyPerLine,
    vehicleWarnings: [
      ...(rawVehicle.fiviStatus === 'VENCE_HOY' ? [FIVI_VENCE_HOY_LABEL] : []),
      ...(vehicle.passengerCapacity == null ? ['Falta la capacidad de pasajeros en Flota: no se puede validar contra el grupo.'] : []),
    ],
  };
}

/**
 * Hallazgo de revision PR#11 ("Deep link roto en CON-03"): si el usuario
 * llega aqui sin `location.state` (recarga directa de la URL, enlace
 * compartido), antes esta pantalla caia en `version = 1` por defecto y sin
 * ningun contexto empresa/sede - un `If-Match: "1"` incorrecto contra una
 * consulta que ya tiene otra version produce un 412 espurio, y sin
 * contexto la pantalla no puede validar aislamiento por sede. Ahora, si no
 * hay `navState` (o le falta `companyId`/`branchId`), se resuelve el
 * contexto con `useWorkContextForInquiries` (igual patron que las demas
 * pantallas) y se carga la consulta real con `getInquiry` para obtener su
 * version autoritativa - nunca se inventa una version por defecto. El
 * resto de campos de `InquiryNavState` que el backend no persiste
 * (destino, fecha, personas - ver inquiries-client.ts) no se pueden
 * recuperar en un deep link: quedan vacios, documentado como limitacion
 * conocida (mismo motivo que Critico #1 de la revision).
 */
/**
 * Decision 22-oct (CON-03/04): solo se ofrecen vehiculos con capacidad >= `partySize` (personas de la
 * consulta). Si el vehiculo no tiene capacidad registrada no se descarta (aviso en la tarjeta).
 */
export function vehicleFitsParty(vehicle: Pick<InquiryVehicle, 'passengerCapacity'>, partySize: number | null | undefined): boolean {
  if (!partySize || partySize < 1) return true;
  if (vehicle.passengerCapacity == null) return true;
  return vehicle.passengerCapacity >= partySize;
}

function buildNavStateFromInquiry(
  baseContext: InquiriesWorkContext,
  inquiry: InquiryDetail,
  inherited?: Partial<InquiryNavState> | null,
): InquiryNavState {
  const latestQuotation = selectLatestQuotation(inquiry);
  const rawPlan = inherited?.plan ?? latestQuotation?.plan;
  const plan: 'NORMAL' | 'PLUS' | 'LIBRE' =
    rawPlan === 'PLUS' || rawPlan === 'LIBRE' ? rawPlan : 'NORMAL';
  return {
    ...baseContext,
    customerName: inherited?.customerName ?? inquiry.contactName ?? '',
    destination: inquiry.destination ?? '',
    travelDate: (inquiry.travelStartDate ?? '').slice(0, 10),
    travelers: inquiry.partySize ?? 1,
    travelDays: inquiry.estimatedDays ?? 1,
    displayMode: inherited?.displayMode ?? 'PRESENCIAL',
    channel: (inquiry.channel as InquiryNavState['channel']) ?? inherited?.channel ?? 'PRESENCIAL',
    touristUse: inquiry.touristUse,
    version: inquiry.version,
    isDirtRoad: inquiry.isDirtRoad ?? false,
    // La consulta manda; el estado heredado solo cubre un API que aún no devuelve el campo.
    requestedTransmission:
      inquiry.requestedTransmission !== undefined
        ? inquiry.requestedTransmission
        : (inherited?.requestedTransmission ?? null),
    plan,
  };
}

export function useInquiryVehicles() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const rawNavState = (location.state as Partial<InquiryNavState> | null) ?? null;
  const { context: resolvedContext, loading: contextLoading } = useWorkContextForInquiries();

  const initialNavState: InquiryNavState | null =
    rawNavState?.companyId && rawNavState?.branchId
      ? {
          companyId: rawNavState.companyId,
          companyName: rawNavState.companyName ?? '',
          branchId: rawNavState.branchId,
          branchName: rawNavState.branchName ?? '',
          customerName: rawNavState.customerName ?? '',
          destination: rawNavState.destination ?? '',
          travelDate: rawNavState.travelDate ?? '',
          travelers: rawNavState.travelers ?? 1,
          travelDays: rawNavState.travelDays ?? 1,
          displayMode: rawNavState.displayMode ?? 'PRESENCIAL',
          channel: rawNavState.channel ?? 'PRESENCIAL',
          touristUse: rawNavState.touristUse ?? true,
          version: rawNavState.version ?? 0,
          isDirtRoad: rawNavState.isDirtRoad ?? false,
          requestedTransmission: rawNavState.requestedTransmission ?? null,
          plan: rawNavState.plan ?? 'NORMAL',
        }
      : null;

  const [navState, setNavState] = useState<InquiryNavState | null>(initialNavState);
  const [state, setState] = useState<InquiryVehiclesState>('LOADING');
  const [vehicles, setVehicles] = useState<InquiryVehicle[]>([]);
  const [quotingVehicleId, setQuotingVehicleId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadedAtRef = useRef(0);
  const requestIdRef = useRef(0);

  const navCompanyId = rawNavState?.companyId;
  const navCompanyName = rawNavState?.companyName;
  const navBranchId = rawNavState?.branchId;
  const navBranchName = rawNavState?.branchName;
  const navCustomerName = rawNavState?.customerName;
  const navDisplayMode = rawNavState?.displayMode;
  const navChannel = rawNavState?.channel;
  const navPlan = rawNavState?.plan;
  const navTransmission = rawNavState?.requestedTransmission;

  const effectiveContext = useMemo<InquiriesWorkContext | null>(() => {
    if (navCompanyId && navBranchId) {
      return {
        companyId: navCompanyId,
        companyName: navCompanyName ?? resolvedContext?.companyName ?? '',
        branchId: navBranchId,
        branchName: navBranchName ?? resolvedContext?.branchName ?? '',
      };
    }
    return resolvedContext;
  }, [navCompanyId, navCompanyName, navBranchId, navBranchName, resolvedContext]);

  const inheritedUiState = useMemo<Partial<InquiryNavState> | null>(
    () =>
      navCustomerName !== undefined || navDisplayMode !== undefined || navChannel !== undefined || navPlan !== undefined || navTransmission !== undefined
        ? {
            customerName: navCustomerName,
            displayMode: navDisplayMode,
            channel: navChannel,
            plan: navPlan,
            requestedTransmission: navTransmission,
          }
        : null,
    [navCustomerName, navDisplayMode, navChannel, navPlan, navTransmission],
  );

  const loadVehicles = useCallback(
    async (
      companyId: string,
      branchId: string,
      travelDate?: string,
      travelDays?: number,
      isDirtRoad?: boolean,
      plan?: 'NORMAL' | 'PLUS' | 'LIBRE',
      requestedTransmission?: 'MANUAL' | 'AUTOMATIC' | null,
    ) => {
      const requestId = ++requestIdRef.current;
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) throw new Error('Sesión no disponible.');
        const idToken = await user.getIdToken();
        const result = await listVehicles(idToken, {
          companyId,
          branchId,
          status: 'AVAILABLE',
          limit: 100,
          offset: 0,
          // Pedido de Fiorella (18-dic-2026): con transmisión elegida solo se listan esos vehículos.
          ...(requestedTransmission ? { transmission: requestedTransmission } : {}),
          ...(buildAvailabilityWindow(travelDate, travelDays) ?? {}),
        });
        if (requestId !== requestIdRef.current) return;
        const mapped = result.items
          .map(toInquiryVehicle)
          .filter((v): v is InquiryVehicle => v !== null)
          .map((v) => {
            // DEC-CON-TROCHA-001: si la ruta incluye trocha, los no aptos quedan no disponibles
            if (isDirtRoad && !v.suitableForTrocha) {
              return {
                ...v,
                available: false,
                reason: v.reason ?? 'No apto para trocha / afirmado.',
                vehicleWarnings: [...v.vehicleWarnings, 'No apto para trocha / afirmado.'],
              };
            }
            let dailyRate = v.dailyRate;
            if (plan === 'PLUS' && v.ratePlus != null) dailyRate = v.ratePlus;
            if (plan === 'LIBRE' && v.rateLibre != null) dailyRate = v.rateLibre;
            if (plan === 'NORMAL' && v.rateNormal != null) dailyRate = v.rateNormal;
            return {
              ...v,
              dailyRate,
            };
          })
          // Los ocupados van al final (sort estable: se conserva el orden del catalogo).
          .sort((a, b) => Number(b.available) - Number(a.available));
        loadedAtRef.current = Date.now();
        setVehicles(mapped);
        setState(mapped.length === 0 ? 'EMPTY' : 'READY');
      } catch {
        if (requestId !== requestIdRef.current) return;
        setState('RECOVERABLE_ERROR');
      }
    },
    [],
  );

  const loadAuthoritativeInquiryAndVehicles = useCallback(
    async (baseContext: InquiriesWorkContext, isCancelled?: () => boolean) => {
      if (!id) {
        if (!isCancelled?.()) setState('RECOVERABLE_ERROR');
        return;
      }
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) throw new Error('Sesión no disponible.');
        const idToken = await user.getIdToken();
        const inquiry = await getInquiry(idToken, id, baseContext.companyId, baseContext.branchId);
        if (isCancelled?.()) return;
        const nextNavState = buildNavStateFromInquiry(baseContext, inquiry, inheritedUiState);
        setNavState(nextNavState);
        await loadVehicles(
          nextNavState.companyId,
          nextNavState.branchId,
          nextNavState.travelDate,
          nextNavState.travelDays,
          nextNavState.isDirtRoad,
          nextNavState.plan,
          nextNavState.requestedTransmission,
        );
      } catch {
        if (!isCancelled?.()) setState('RECOVERABLE_ERROR');
      }
    },
    [id, inheritedUiState, loadVehicles],
  );

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;

    async function run() {
      if (!effectiveContext) {
        if (!contextLoading && !cancelled) {
          setState('RECOVERABLE_ERROR');
        }
        return;
      }
      // 2026-12-14: la fuente de verdad es siempre la consulta (`getInquiry`), nunca un
      // `location.state` parcial o desactualizado tras editar la consulta.
      await loadAuthoritativeInquiryAndVehicles(effectiveContext, isCancelled);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [effectiveContext, contextLoading, loadAuthoritativeInquiryAndVehicles]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() - loadedAtRef.current >= STALE_AFTER_MS) {
        setState((prev) => (prev === 'READY' ? 'STALE_VERSION' : prev));
      }
    }, STALE_CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const refreshAvailability = useCallback(() => {
    const ctx =
      navState?.companyId && navState?.branchId
        ? {
            companyId: navState.companyId,
            companyName: navState.companyName,
            branchId: navState.branchId,
            branchName: navState.branchName,
          }
        : effectiveContext;
    if (!ctx) return;
    setError(null);
    void loadAuthoritativeInquiryAndVehicles(ctx);
  }, [navState, effectiveContext, loadAuthoritativeInquiryAndVehicles]);

  async function quoteVehicle(vehicleId: string) {
    if (!id || !navState || state === 'STALE_VERSION' || state === 'RECOVERABLE_ERROR') return;
    if (vehicles.find((v) => v.id === vehicleId)?.available === false) return;
    const trimmedDestination = (navState.destination ?? '').trim();
    if (!trimmedDestination) {
      setError('Completa el destino de la consulta antes de cotizar');
      return;
    }
    setQuotingVehicleId(vehicleId);
    setError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      await quoteInquiry(
        idToken,
        id,
        navState.version,
        navState.companyId,
        navState.branchId,
        vehicleId,
        trimmedDestination,
        navState.travelDays > 0 ? navState.travelDays : 1,
        navState.plan ?? 'NORMAL',
      );
      navigate(`/consultas/${id}`, { state: navState });
    } catch (err) {
      if (err instanceof InquiryCommandError && (err.status === 409 || err.status === 412)) {
        setState('STALE_VERSION');
      } else if (err instanceof InquiryCommandError) {
        setError(inquiryCommandErrorMessage(err, 'No se pudo cotizar el vehículo. Intenta de nuevo.'));
      } else if (err instanceof InquiryApiError || err instanceof FleetApiError) {
        setError(isNetworkFailure(err) ? NETWORK_ERROR_MESSAGE : err.message);
      } else {
        setError(describeErrorMessageSafe(err, 'No se pudo cotizar el vehículo. Intenta de nuevo.'));
      }
    } finally {
      setQuotingVehicleId(null);
    }
  }

  return {
    id,
    navState,
    state,
    vehicles,
    quotingVehicleId,
    error,
    quoteVehicle,
    refreshAvailability,
  };
}
