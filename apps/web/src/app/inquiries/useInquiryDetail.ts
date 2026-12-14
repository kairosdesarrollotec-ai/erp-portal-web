import { describeErrorMessageSafe } from '../shared/errors/api-error-message';
import { useCallback, useEffect, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { getFirebaseAuth } from '../providers/firebase';
import { closeInquiry, convertInquiryToReservation, convertInquiryToRental, getInquiry, InquiryCommandError, inquiryCommandErrorMessage, InquiryDetail, selectLatestQuotation } from './inquiries-client';
import { getCustomer } from '../customers/customers-client';
import { getVehicle } from '../fleet/fleet-client';
import { useWorkContextForInquiries } from './useWorkContextForInquiries';
import type { InquiryNavState } from './inquiries-nav-state';

/** CON-04 - estados LOADING/READY/RECOVERABLE_ERROR/SYNC_CONFLICT (contrato punto 9, simplificado a DIRTY/SAVING via `saving`). */
export type InquiryDetailScreenState = 'LOADING' | 'READY' | 'RECOVERABLE_ERROR' | 'SYNC_CONFLICT';

/**
 * W3: solo los conflictos de versión (412 o 409 sin código / con código de versión) activan el banner de recarga.
 * Conflictos de dominio como 409 VEHICLE_NOT_AVAILABLE o VEHICLE_HELD_BY_DRAFT se muestran como actionError sin recargar.
 */
function isInquiryVersionConflict(error: unknown): boolean {
  if (!(error instanceof InquiryCommandError)) return false;
  if (error.status === 412) return true;
  if (error.status !== 409) return false;
  const code = error.problem?.code;
  return !code || /VERSION_CONFLICT/i.test(code);
}

export function useInquiryDetail() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navState = (location.state as Partial<InquiryNavState> | null) ?? null;
  const { context, loading: contextLoading } = useWorkContextForInquiries();
  const [state, setState] = useState<InquiryDetailScreenState>('LOADING');
  const [inquiry, setInquiry] = useState<InquiryDetail | null>(null);
  /**
   * Bug fix (Consultas): igual causa raiz que useInquiriesList.ts -
   * GET /inquiries/{id} solo trae `customerId`, el nombre se resuelve
   * aparte con `GET /customers/{id}`.
   */
  const [customerName, setCustomerName] = useState<string | null>(null);
  /**
   * Bug fix (Consultas, hallazgo de Russbel): CON-04 mostraba el UUID
   * crudo del vehiculo cotizado ("Vehiculo cotizado: 6d695f5f-...")
   * porque Quotation solo persiste vehicleId (snapshot del tarifario, ver
   * quote.handler.ts) - nunca el nombre. Igual causa raiz que
   * customerName arriba: se resuelve aparte con GET /fleet/vehicles/{id}.
   */
  const [vehicleLabel, setVehicleLabel] = useState<string | null>(null);
  /** F4: true si la consulta del vehiculo cotizado fallo (evita «Cargando…» indefinido). */
  const [vehicleLookupFailed, setVehicleLookupFailed] = useState(false);
  const [vehicleNames, setVehicleNames] = useState<Record<string, string>>({});
  /** Foto del vehiculo cotizado (hallazgo Russbel oct 2026): el panel de
   * resumen solo mostraba el nombre, sin ningun indicio visual - mismo
   * patron `photoUrl` que InquiryVehiclesScreen/useInquiryVehicles.ts. */
  const [vehiclePhotoUrl, setVehiclePhotoUrl] = useState<string | null>(null);
  /** Avisos del vehiculo cotizado (capacidad faltante o menor que el grupo). */
  const [vehicleWarnings, setVehicleWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id || !context) return;
    setState('LOADING');
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) {
        setState('RECOVERABLE_ERROR');
        return;
      }
      const idToken = await user.getIdToken();
      const result = await getInquiry(idToken, id, context.companyId, context.branchId);
      setInquiry(result);
      setState('READY');

      // W9: consultar cliente y vehículos únicos en paralelo (evita esperar al cliente y evita pedir el mismo vehículo dos veces).
      const latestQuotation = selectLatestQuotation(result);
      const uniqueVehicleIds = Array.from(
        new Set(
          [latestQuotation?.vehicleId, ...(result.quotations ?? []).map((q) => q.vehicleId)].filter(
            (v): v is string => Boolean(v),
          ),
        ),
      );

      const customerTask = (async () => {
        if (result.customerId) {
          try {
            const customer = await getCustomer(idToken, result.customerId, context.companyId, context.branchId);
            setCustomerName(customer.fullName);
          } catch {
            setCustomerName(result.contactName ?? null);
          }
        } else if (result.contactName) {
          setCustomerName(result.contactName);
        } else {
          setCustomerName(null);
        }
      })();

      const vehiclesTask = (async () => {
        if (uniqueVehicleIds.length === 0) {
          setVehicleLookupFailed(false);
          setVehicleLabel(null);
          setVehiclePhotoUrl(null);
          setVehicleWarnings([]);
          setVehicleNames({});
          return;
        }
        const entries = await Promise.all(
          uniqueVehicleIds.map(async (vehId) => {
            try {
              const v = await getVehicle(idToken, vehId, context.companyId, context.branchId);
              return [vehId, v] as const;
            } catch {
              return [vehId, null] as const;
            }
          }),
        );
        const vehicleById = new Map(entries);
        const vMap: Record<string, string> = {};
        for (const [vehId, v] of entries) {
          if (v) vMap[vehId] = `${v.brand} ${v.model} ${v.plate ?? ''}`.trim();
        }
        setVehicleNames(vMap);

        if (latestQuotation) {
          const vehicle = vehicleById.get(latestQuotation.vehicleId) ?? null;
          if (vehicle) {
            setVehicleLookupFailed(false);
            setVehicleLabel(`${vehicle.brand} ${vehicle.model}`.trim());
            setVehiclePhotoUrl(vehicle.photoUrl ?? null);
            const warnings: string[] = [];
            if (vehicle.passengerCapacity == null) {
              warnings.push('El vehículo no tiene capacidad de pasajeros registrada en Flota.');
            } else if (result.partySize && result.partySize > vehicle.passengerCapacity) {
              warnings.push(
                `El grupo (${result.partySize} personas) supera la capacidad del vehículo (${vehicle.passengerCapacity}).`,
              );
            }
            setVehicleWarnings(warnings);
          } else {
            setVehicleLookupFailed(true);
            setVehicleLabel(null);
            setVehiclePhotoUrl(null);
            setVehicleWarnings([]);
          }
        }
      })();

      await Promise.all([customerTask, vehiclesTask]);
    } catch {
      setState('RECOVERABLE_ERROR');
    }
  }, [id, context]);

  useEffect(() => {
    if (!contextLoading && context) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void reload();
    } else if (!contextLoading && !context) {
      queueMicrotask(() => setState('RECOVERABLE_ERROR'));
    }
  }, [context, contextLoading, reload]);

  async function closeWithoutConversion(reason: string): Promise<boolean> {
    if (!inquiry) return false;
    setSaving(true);
    setActionError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const updated = await closeInquiry(idToken, inquiry.id, inquiry.version, context!.companyId, context!.branchId, 'CIERRE_MANUAL', reason);
      setInquiry({ ...inquiry, ...updated });
      return true;
    } catch (error) {
      // TDD-CON-001.md 10.1: una version distinta a la esperada devuelve
      // 412 INQUIRY_VERSION_CONFLICT (no 409 - ese codigo esta reservado a
      // conflictos de regla de negocio en otros modulos, ver TDD-RES-001.md).
      if (isInquiryVersionConflict(error)) {
        setState('SYNC_CONFLICT');
      } else {
        setActionError(describeErrorMessageSafe(error, 'No se pudo cerrar la consulta. Intenta de nuevo.'));
      }
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function convertToReservation(
    channelMode: 'PRESENCIAL' | 'VIRTUAL',
    startAt: string,
    canComeToOffice?: boolean,
    customerLocation?: 'AYACUCHO' | 'FUERA_DE_AYACUCHO',
  ) {
    if (!inquiry || !context) return null;
    setSaving(true);
    setActionError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const result = await convertInquiryToReservation(
        idToken,
        inquiry.id,
        inquiry.version,
        context.companyId,
        context.branchId,
        channelMode,
        startAt,
        canComeToOffice,
        customerLocation,
      );
      setInquiry({ ...inquiry, ...result.inquiry });
      return result.reservation.id;
    } catch (error) {
      if (isInquiryVersionConflict(error)) {
        setState('SYNC_CONFLICT');
      } else {
        setActionError(inquiryCommandErrorMessage(error, 'No se pudo crear la reserva.'));
      }
      return null;
    } finally {
      setSaving(false);
    }
  }

  /** "Convertir a Alquiler": devuelve el rental creado (id + status) o null. Errores de dominio -> actionError con el detalle del backend. */
  async function convertToRental() {
    if (!inquiry || !context) return null;
    setSaving(true);
    setActionError(null);
    try {
      const user = getFirebaseAuth().currentUser;
      if (!user) throw new Error('Sesión no disponible.');
      const idToken = await user.getIdToken();
      const result = await convertInquiryToRental(idToken, inquiry.id, inquiry.version, context.companyId, context.branchId);
      if (result.inquiry) setInquiry({ ...inquiry, ...result.inquiry });
      return result.rental;
    } catch (error) {
      if (isInquiryVersionConflict(error)) {
        setState('SYNC_CONFLICT');
      } else {
        setActionError(inquiryCommandErrorMessage(error, 'No se pudo convertir la consulta a alquiler.'));
      }
      return null;
    } finally {
      setSaving(false);
    }
  }

  return {
    id,
    navState,
    context,
    state,
    inquiry,
    customerName,
    vehicleLabel,
    vehicleLookupFailed,
    vehicleNames,
    vehiclePhotoUrl,
    vehicleWarnings,
    saving,
    actionError,
    closeWithoutConversion,
    convertToReservation,
    convertToRental,
    reload,
  };
}
