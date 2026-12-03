import { describe, expect, it } from 'vitest';
import { checklistItemLabel, humanizeChecklistCodes } from './vehicle-checklist-items';

describe('F7 · etiquetas legibles de ítems de checklist', () => {
  it('traduce fcke_gata_botella a su etiqueta del catálogo', () => {
    expect(checklistItemLabel('fcke_gata_botella')).toContain('Gata hidráulica');
  });

  it('humaniza claves desconocidas sin mostrar el prefijo técnico', () => {
    expect(checklistItemLabel('fcke_pieza_nueva')).toBe('Pieza nueva');
    expect(checklistItemLabel(null)).toBe('');
  });

  it('reemplaza códigos incrustados en una observación', () => {
    const text = humanizeChecklistCodes('Ítem fcke_triangulo en estado M');
    expect(text).toContain('Triángulo de seguridad');
    expect(text).not.toContain('fcke_');
  });
});
