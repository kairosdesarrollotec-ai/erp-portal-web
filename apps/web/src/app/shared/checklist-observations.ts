/**
 * Observaciones opcionales por implemento del kit (FCKE, Formato 08) y por zona de la
 * inspección (FIV, Formato 02) en el paso 4 de la entrega.
 *
 * Forma enviada al API dentro de `data` de POST /fleet/vehicles/{id}/operational-records
 * (leída de record-vehicle-operational-format.handler.ts del API; fleet.yaml solo documenta
 * `data` como objeto libre, así que esta forma NO está en el contrato OpenAPI):
 *  - FIV:  data.zoneObservations[<CODIGO_ZONA>] = texto   (EXTERIORES, LIMPIEZA, KIT, ...)
 *  - FCKE: data.itemObservations[<fcke_...>]    = texto
 *
 * En el borrador local se guardan como claves planas de texto (`obs_zone_*` / `obs_item_*`)
 * para que también funcionen con el borrador offline (solo admite string/number/boolean).
 */
import { FCKE_ITEMS, FIV_ITEMS } from './vehicle-checklist-items';

/**
 * Interruptor de la regla «observación obligatoria cuando el ítem está en M (malo)» (W5).
 * Exige texto de al menos MIN_MAL_OBSERVATION_LENGTH caracteres en entrega y devolución.
 */
export const REQUIRE_OBSERVATION_ON_MAL = true;

export const MIN_MAL_OBSERVATION_LENGTH = 5;

export const MAL_RIO_WARNING_TEXT =
  'Al marcar «M» se creará una observación RIO que bloquea la disponibilidad del vehículo hasta subsanarla.';

export interface FivZoneDef {
  /** Código de zona que entiende el API (FIV_ITEM_ZONE_MAP). */
  code: string;
  /** Categoría de FIV_ITEMS que agrupa la zona. */
  category: string;
  label: string;
}

export const FIV_ZONES: readonly FivZoneDef[] = [
  { code: 'EXTERIORES', category: 'Exteriores del Vehículo', label: 'Exteriores' },
  { code: 'LIMPIEZA', category: 'Limpieza del Vehículo', label: 'Limpieza' },
  { code: 'KIT', category: 'Kit de Emergencia', label: 'Kit de emergencia' },
  { code: 'MOTOR_MECANICA', category: 'Motor y Mecánica', label: 'Motor y mecánica' },
  { code: 'INTERIOR', category: 'Interior del Vehículo', label: 'Interior' },
  { code: 'PARTE_BAJA', category: 'Parte Baja del Vehículo', label: 'Parte baja' },
  { code: 'DOCUMENTACION_LEGAL', category: 'Documentación Legal', label: 'Documentación legal' },
  { code: 'PRUEBA_CONDUCCION', category: 'Prueba de Conducción', label: 'Prueba de conducción' },
];

const ZONE_PREFIX = 'obs_zone_';
const ITEM_PREFIX = 'obs_item_';

export function zoneObservationKey(zoneCode: string): string {
  return `${ZONE_PREFIX}${zoneCode}`;
}

export function itemObservationKey(itemKey: string): string {
  return `${ITEM_PREFIX}${itemKey}`;
}

export function zoneForCategory(category: string): FivZoneDef | undefined {
  return FIV_ZONES.find((z) => z.category === category);
}

type Draft = Record<string, unknown>;

function readText(draft: Draft, key: string): string {
  const v = draft[key];
  return typeof v === 'string' ? v.trim() : '';
}

/** Mapa listo para `data` del API; incluye zoneObservations y, para ítems FIV en M, también itemObservations. */
export function buildFivObservations(draft: Draft): {
  zoneObservations?: Record<string, string>;
  itemObservations?: Record<string, string>;
} {
  const zoneObservations: Record<string, string> = {};
  const itemObservations: Record<string, string> = {};
  for (const zone of FIV_ZONES) {
    const text = readText(draft, zoneObservationKey(zone.code));
    if (text) {
      zoneObservations[zone.code] = text;
      for (const item of FIV_ITEMS) {
        if (item.category === zone.category && draft[item.key] === 'M') {
          itemObservations[item.key] = text;
        }
      }
    }
  }
  return {
    ...(Object.keys(zoneObservations).length ? { zoneObservations } : {}),
    ...(Object.keys(itemObservations).length ? { itemObservations } : {}),
  };
}

export function buildFckeObservations(draft: Draft): { itemObservations?: Record<string, string> } {
  const itemObservations: Record<string, string> = {};
  for (const item of FCKE_ITEMS) {
    const text = readText(draft, itemObservationKey(item.key));
    if (text) itemObservations[item.key] = text;
  }
  return Object.keys(itemObservations).length ? { itemObservations } : {};
}

/** Inversa: reconstruye las claves planas del borrador a partir de `data` de un registro guardado. */
export function restoreObservationDraft(data: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!data || typeof data !== 'object') return out;
  const d = data as Record<string, unknown>;
  const zones = d.zoneObservations;
  if (zones && typeof zones === 'object') {
    for (const zone of FIV_ZONES) {
      const v = (zones as Record<string, unknown>)[zone.code];
      if (typeof v === 'string' && v.trim()) out[zoneObservationKey(zone.code)] = v;
    }
  }
  const items = d.itemObservations;
  if (items && typeof items === 'object') {
    for (const item of FCKE_ITEMS) {
      const v = (items as Record<string, unknown>)[item.key];
      if (typeof v === 'string' && v.trim()) out[itemObservationKey(item.key)] = v;
    }
  }
  return out;
}

export interface MissingMalObservation {
  kind: 'ZONE' | 'ITEM';
  /** Código de zona (FIV) o clave del implemento (FCKE). */
  key: string;
  label: string;
}

/**
 * W5: devuelve los implementos del kit (FCKE) y las zonas FIV que tienen algún ítem en M (malo)
 * sin observación válida (mínimo MIN_MAL_OBSERVATION_LENGTH caracteres recortados).
 */
export function findMissingMalObservations(draft: Draft): MissingMalObservation[] {
  const missing: MissingMalObservation[] = [];
  for (const item of FCKE_ITEMS) {
    if (draft[item.key] === 'M' && readText(draft, itemObservationKey(item.key)).length < MIN_MAL_OBSERVATION_LENGTH) {
      missing.push({ kind: 'ITEM', key: item.key, label: item.label });
    }
  }
  for (const zone of FIV_ZONES) {
    const hasMal = FIV_ITEMS.some((i) => i.category === zone.category && draft[i.key] === 'M');
    if (hasMal && readText(draft, zoneObservationKey(zone.code)).length < MIN_MAL_OBSERVATION_LENGTH) {
      missing.push({ kind: 'ZONE', key: zone.code, label: zone.label });
    }
  }
  return missing;
}

/** Mensaje de bloqueo cuando falta observación (mínimo 5 caracteres) en ítems marcados como M. */
export function describeMissingMalObservations(missing: readonly MissingMalObservation[]): string | null {
  if (!missing.length) return null;
  return `Falta la observación (mínimo ${MIN_MAL_OBSERVATION_LENGTH} caracteres) de: ${missing.map((m) => m.label).join('; ')}. Es obligatoria cuando el estado es M (malo).`;
}
