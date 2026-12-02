import { describe, it, expect } from 'vitest';
import { holdRemaining, isHoldLimitReached, isPresencialHold, heldByDraftMessage } from './hold-countdown';
import { describeReservationError, ReservationCommandError } from './reservations-client';

const NOW = new Date('2026-12-02T15:00:00Z');
const at = (minutes: number, seconds = 0) => new Date(NOW.getTime() + (minutes * 60 + seconds) * 1000).toISOString();

describe('holdRemaining', () => {
  it('devuelve null sin vencimiento', () => {
    expect(holdRemaining(null, NOW)).toBeNull();
    expect(holdRemaining('no-es-fecha', NOW)).toBeNull();
  });
  it('colorea: verde > 10, ámbar 5–10, rojo < 5, vencido en cero', () => {
    expect(holdRemaining(at(30), NOW)).toMatchObject({ level: 'GREEN', label: '30:00' });
    expect(holdRemaining(at(10, 1), NOW)?.level).toBe('GREEN');
    expect(holdRemaining(at(10), NOW)?.level).toBe('AMBER');
    expect(holdRemaining(at(5), NOW)?.level).toBe('AMBER');
    expect(holdRemaining(at(4, 59), NOW)).toMatchObject({ level: 'RED', label: '04:59' });
    expect(holdRemaining(at(0), NOW)).toMatchObject({ level: 'EXPIRED', label: '00:00' });
    expect(holdRemaining(at(-3), NOW)?.level).toBe('EXPIRED');
  });
  it('formatea horas para el bloqueo remoto de 2 h', () => {
    expect(holdRemaining(at(120), NOW)?.label).toBe('2:00:00');
  });
});

describe('ampliación y mensajes', () => {
  it('solo el canal presencial se amplía y el tope es de 60 min totales', () => {
    expect(isPresencialHold('PRESENCIAL')).toBe(true);
    expect(isPresencialHold('presencial')).toBe(true);
    expect(isPresencialHold('REMOTO')).toBe(false);
    const created = '2026-12-02T15:00:00Z';
    expect(isHoldLimitReached(created, '2026-12-02T15:30:00Z')).toBe(false);
    expect(isHoldLimitReached(created, '2026-12-02T16:00:00Z')).toBe(true);
  });
  it('409 VEHICLE_HELD_BY_DRAFT dice la hora sin datos personales', () => {
    const message = heldByDraftMessage('2026-12-02T15:30:00Z', () => '10:30');
    expect(message).toContain('hasta las 10:30');
    const error = new ReservationCommandError(409, { code: 'VEHICLE_HELD_BY_DRAFT', detail: 'Cliente Juan Pérez', heldUntil: '2026-12-02T15:30:00Z' });
    expect(error.isVehicleHeldByDraft).toBe(true);
    expect(describeReservationError(error)).toMatch(/Otro borrador tiene este vehículo hasta las 10:30/);
    expect(describeReservationError(error)).not.toMatch(/Juan/);
  });
  it('422 HOLD_EXTENSION_LIMIT_EXCEEDED explica el tope', () => {
    const error = new ReservationCommandError(422, { code: 'HOLD_EXTENSION_LIMIT_EXCEEDED', detail: 'texto técnico' });
    expect(describeReservationError(error)).toMatch(/Tope de 60 min alcanzado/);
  });
});
