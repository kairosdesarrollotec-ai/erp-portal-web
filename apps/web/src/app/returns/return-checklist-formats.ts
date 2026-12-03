import { recordVehicleOperationalFormat, listVehicleOperationalRecords } from '../fleet/fleet-client';
import type { OperationalRecordItem } from '../fleet/operational-formats/operational-format-types';
import { getFirebaseAuth } from '../providers/firebase';
import { describeFormatsSaveError } from '../rentals/stage4-formats-error';
import { FCKE_ITEMS, FIV_ITEMS } from '../shared/vehicle-checklist-items';
import { buildFckeObservations, buildFivObservations, restoreObservationDraft } from '../shared/checklist-observations';
import type { ReturnChecklistDraft } from './return-session-draft';
import type { ReturnResponse } from './returns-types';
import type { ReturnsWorkContext } from './useWorkContextForReturns';

/** Recepción (5 niveles) → líneas del RNC (0–16). */
export const RECEPTION_FUEL_TO_LINES: Record<string, number> = {
  EMPTY: 0,
  ONE_QUARTER: 4,
  HALF: 8,
  THREE_QUARTERS: 12,
  FULL: 16,
};

export interface LoadedReturnOperationalFormats {
  deliveryRnc: { lines: number | null; km: number | null } | null;
  draftPatch: Record<string, unknown>;
}

/** Carga lecturas previas de RNC/FIV/FCKE de la entrega y de esta devolución para precargar el formulario. */
export async function loadReturnOperationalFormats(
  idToken: string,
  returnId: string,
  ret: ReturnResponse,
  context: ReturnsWorkContext,
): Promise<LoadedReturnOperationalFormats> {
  const res = await listVehicleOperationalRecords(idToken, ret.vehicleId, {
    companyId: context.companyId,
    branchId: context.branchId,
  });
  const records = res.items as unknown as OperationalRecordItem[];
  const delivery = records.find(
    (r) => r.formatType === 'FORMATO_06_RNC' && r.processType === 'RENTAL' && r.processId === ret.rentalId,
  );
  const deliveryRnc = delivery ? { lines: delivery.fuelLevelLines ?? null, km: delivery.odometerKm ?? null } : null;

  const draftPatch: Record<string, unknown> = {};
  for (const rec of records.filter((r) => r.processType === 'RETURN' && r.processId === returnId)) {
    if (rec.odometerKm !== null && rec.odometerKm !== undefined) {
      draftPatch.odometerKm = rec.odometerKm;
      draftPatch.rnc_kilometraje = rec.odometerKm;
    }
    if (rec.fuelLevelLines !== null && rec.fuelLevelLines !== undefined) {
      draftPatch.rnc_nivel_combustible_lineas = rec.fuelLevelLines;
    }
    if (rec.data && typeof rec.data === 'object') {
      Object.assign(draftPatch, rec.data, restoreObservationDraft(rec.data));
    }
    if (rec.observations) {
      draftPatch.notes = rec.observations;
    }
  }
  const recFuel = ret.fuelLevelAtReturn ? RECEPTION_FUEL_TO_LINES[ret.fuelLevelAtReturn] : undefined;
  if (recFuel !== undefined && draftPatch.rnc_nivel_combustible_lineas === undefined) {
    draftPatch.rnc_nivel_combustible_lineas = recFuel;
  }
  if (
    typeof ret.mileageAtReturn === 'number' &&
    draftPatch.rnc_kilometraje === undefined &&
    draftPatch.odometerKm === undefined
  ) {
    draftPatch.rnc_kilometraje = ret.mileageAtReturn;
  }
  return { deliveryRnc, draftPatch };
}

/** Persiste FIV (02), FCKE (08) y RNC (06) de la devolución. Devuelve null si todo se guardó o el error legible. */
export async function persistReturnOperationalFormats(
  getIdToken: () => Promise<string>,
  returnId: string,
  ret: ReturnResponse,
  context: ReturnsWorkContext,
  draft: ReturnChecklistDraft,
): Promise<string | null> {
  try {
    const idToken = await getIdToken();
    const vehicleId = ret.vehicleId;
    const { companyId, branchId } = context;

    const fivData: Record<string, unknown> = {};
    for (const item of FIV_ITEMS) {
      if (draft[item.key] !== undefined) fivData[item.key] = draft[item.key];
    }
    const fckeData: Record<string, unknown> = {};
    for (const item of FCKE_ITEMS) {
      if (draft[item.key] !== undefined) fckeData[item.key] = draft[item.key];
    }
    const fuelLines =
      typeof draft.rnc_nivel_combustible_lineas === 'number' ? Number(draft.rnc_nivel_combustible_lineas) : undefined;
    const rawOdometer = draft.odometerKm ?? draft.rnc_kilometraje;
    const odometer = typeof rawOdometer === 'number' ? Number(rawOdometer) : undefined;
    const performedBy = getFirebaseAuth().currentUser?.displayName ?? 'operador';

    const results = await Promise.allSettled([
      recordVehicleOperationalFormat(
        idToken,
        vehicleId,
        {
          companyId,
          branchId,
          formatType: 'FORMATO_02_FIV',
          processType: 'RETURN',
          processId: returnId,
          odometerKm: odometer,
          fuelLevelLines: fuelLines,
          data: { ...fivData, ...buildFivObservations(draft) },
          performedBy,
        },
        `return-${returnId}-fiv`,
      ),
      recordVehicleOperationalFormat(
        idToken,
        vehicleId,
        {
          companyId,
          branchId,
          formatType: 'FORMATO_08_FCKE',
          processType: 'RETURN',
          processId: returnId,
          data: { ...fckeData, ...buildFckeObservations(draft) },
          performedBy,
        },
        `return-${returnId}-fcke`,
      ),
      recordVehicleOperationalFormat(
        idToken,
        vehicleId,
        {
          companyId,
          branchId,
          formatType: 'FORMATO_06_RNC',
          processType: 'RETURN',
          processId: returnId,
          odometerKm: odometer,
          fuelLevelLines: fuelLines,
          data: {
            responsable: performedBy,
            unidad: {
              code: ret.vehiclePlate || ret.vehicleId,
              plate: ret.vehiclePlate || '',
              model: '',
            },
            fuelLevelLines: fuelLines,
            sugerencia: draft.rnc_sugerencia ?? null,
            firmaConfirmada: true,
          },
          observations: draft.notes || undefined,
          performedBy,
        },
        `return-${returnId}-rnc`,
      ),
    ]);
    const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (rejected) {
      return describeFormatsSaveError(rejected.reason);
    }
    return null;
  } catch (err) {
    return describeFormatsSaveError(err);
  }
}
