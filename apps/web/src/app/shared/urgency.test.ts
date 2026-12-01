import { describe, it, expect } from 'vitest';
import { urgencyFor, URGENCY_SOON_HOURS } from './urgency';

const NOW = new Date('2026-12-01T15:00:00Z');
const hoursFromNow = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();

describe('urgencyFor', () => {
  it('atrasado: la fecha prevista ya paso y sigue abierto', () => {
    expect(urgencyFor(hoursFromNow(-1), true, NOW)).toBe('OVERDUE');
  });
  it('proximo: falta el umbral o menos', () => {
    expect(urgencyFor(hoursFromNow(1), true, NOW)).toBe('SOON');
    expect(urgencyFor(hoursFromNow(URGENCY_SOON_HOURS), true, NOW)).toBe('SOON');
  });
  it('fuera de umbral: sin color', () => {
    expect(urgencyFor(hoursFromNow(URGENCY_SOON_HOURS + 1), true, NOW)).toBeNull();
  });
  it('cerrado o cancelado: nunca se colorea, aunque este vencido', () => {
    expect(urgencyFor(hoursFromNow(-48), false, NOW)).toBeNull();
    expect(urgencyFor(hoursFromNow(2), false, NOW)).toBeNull();
  });
  it('sin fecha o fecha invalida: sin color', () => {
    expect(urgencyFor(null, true, NOW)).toBeNull();
    expect(urgencyFor('no-es-fecha', true, NOW)).toBeNull();
  });
  it('el umbral supuesto es 24 h', () => {
    expect(URGENCY_SOON_HOURS).toBe(24);
  });
});
