import { describe, it, expect } from 'vitest';
import { FIV_ITEMS, FCKE_ITEMS } from './vehicle-checklist-items';
import {
  FIV_ZONES,
  REQUIRE_OBSERVATION_ON_MAL,
  buildFckeObservations,
  buildFivObservations,
  describeMissingMalObservations,
  findMissingMalObservations,
  itemObservationKey,
  restoreObservationDraft,
  zoneForCategory,
  zoneObservationKey,
} from './checklist-observations';

describe('checklist-observations', () => {
  it('la regla «observación obligatoria en M» está activada (W5)', () => {
    expect(REQUIRE_OBSERVATION_ON_MAL).toBe(true);
  });

  it('cada categoría de FIV_ITEMS tiene su zona y hay 8 zonas', () => {
    expect(FIV_ZONES).toHaveLength(8);
    for (const item of FIV_ITEMS) expect(zoneForCategory(item.category)).toBeDefined();
  });

  it('arma zoneObservations solo con textos no vacíos (recortados)', () => {
    const draft = {
      [zoneObservationKey('EXTERIORES')]: '  Rayón en puerta  ',
      [zoneObservationKey('INTERIOR')]: '   ',
    };
    expect(buildFivObservations(draft)).toEqual({ zoneObservations: { EXTERIORES: 'Rayón en puerta' } });
  });

  it('sin observaciones no agrega ninguna clave a data', () => {
    expect(buildFivObservations({})).toEqual({});
    expect(buildFckeObservations({})).toEqual({});
  });

  it('arma itemObservations por implemento del kit', () => {
    const draft = { [itemObservationKey('fcke_extintor')]: 'Vence en marzo' };
    expect(buildFckeObservations(draft)).toEqual({ itemObservations: { fcke_extintor: 'Vence en marzo' } });
  });

  it('restoreObservationDraft es la inversa de build*', () => {
    const draft = {
      [zoneObservationKey('KIT')]: 'Falta llave',
      [itemObservationKey('fcke_gata_botella')]: 'Sin palanca',
    };
    const restored = restoreObservationDraft({
      ...buildFivObservations(draft),
      ...buildFckeObservations(draft),
    });
    expect(restored).toEqual(draft);
    expect(restoreObservationDraft(null)).toEqual({});
  });

  it('findMissingMalObservations exige al menos 5 caracteres en ítems/zonas marcados en M (W5)', () => {
    const firstExterior = FIV_ITEMS.find((i) => i.category === 'Exteriores del Vehículo')!;
    const draft: Record<string, unknown> = {
      fcke_extintor: 'M',
      [firstExterior.key]: 'M',
      fcke_triangulo: 'B',
    };
    const missing = findMissingMalObservations(draft);
    expect(missing.map((m) => `${m.kind}:${m.key}`)).toEqual(['ITEM:fcke_extintor', 'ZONE:EXTERIORES']);
    expect(describeMissingMalObservations(missing)).toContain('mínimo 5 caracteres');
    expect(describeMissingMalObservations(missing)).toContain('Exteriores');

    // Menos de 5 caracteres recortados sigue faltando
    draft[itemObservationKey('fcke_extintor')] = '  Malo  ';
    draft[zoneObservationKey('EXTERIORES')] = 'Roto';
    expect(findMissingMalObservations(draft)).toHaveLength(2);

    // Con >= 5 caracteres cumple y además envía itemObservations para los ítems FIV en M
    draft[itemObservationKey('fcke_extintor')] = 'Vencido desde enero';
    draft[zoneObservationKey('EXTERIORES')] = 'Faro roto';
    expect(findMissingMalObservations(draft)).toEqual([]);
    expect(describeMissingMalObservations([])).toBeNull();
    expect(buildFivObservations(draft)).toEqual({
      zoneObservations: { EXTERIORES: 'Faro roto' },
      itemObservations: { [firstExterior.key]: 'Faro roto' },
    });
  });

  it('los implementos del kit usados existen', () => {
    expect(FCKE_ITEMS.some((i) => i.key === 'fcke_extintor')).toBe(true);
  });
});
