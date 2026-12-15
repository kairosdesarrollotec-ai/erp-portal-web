import { describe, expect, it } from 'vitest';
import {
  describeScheduleWindows,
  isDoubleDepositPendingApproval,
  limaLocalInputToIso,
  toLimaLocalInput,
} from './notary-schedule';

describe('notary-schedule (Bloque F4)', () => {
  it('toLimaLocalInput expresa el instante en hora de Lima (UTC-5)', () => {
    expect(toLimaLocalInput(new Date('2026-12-16T20:00:00.000Z'))).toBe('2026-12-16T15:00');
    // 01:30 UTC del 17 es 20:30 del 16 en Lima
    expect(toLimaLocalInput(new Date('2026-12-17T01:30:00.000Z'))).toBe('2026-12-16T20:30');
  });

  it('limaLocalInputToIso agrega el offset -05:00 y rechaza valores inválidos', () => {
    expect(limaLocalInputToIso('2026-12-16T10:00')).toBe('2026-12-16T10:00:00-05:00');
    expect(limaLocalInputToIso('')).toBeNull();
    expect(limaLocalInputToIso('2026-12-16')).toBeNull();
    expect(limaLocalInputToIso('2026-13-45T99:99')).toBeNull();
  });

  it('describeScheduleWindows agrupa Lun–Vie y deja el sábado aparte', () => {
    const windows = [1, 2, 3, 4, 5]
      .flatMap((dayOfWeek) => [
        { dayOfWeek, startTime: '08:30', endTime: '13:00' },
        { dayOfWeek, startTime: '15:00', endTime: '19:00' },
      ])
      .concat([{ dayOfWeek: 6, startTime: '09:00', endTime: '13:00' }]);
    expect(describeScheduleWindows(windows)).toEqual(['Lun–Vie 08:30–13:00 y 15:00–19:00', 'Sáb 09:00–13:00']);
  });

  it('isDoubleDepositPendingApproval solo aplica a DOUBLE_DEPOSIT con política v3 o mayor', () => {
    expect(isDoubleDepositPendingApproval({ result: 'DOUBLE_DEPOSIT', policyVersion: 3 })).toBe(true);
    expect(isDoubleDepositPendingApproval({ result: 'DOUBLE_DEPOSIT', policyVersion: 2 })).toBe(false);
    expect(isDoubleDepositPendingApproval({ result: 'NOTARY_STANDARD', policyVersion: 3 })).toBe(false);
    expect(isDoubleDepositPendingApproval(null)).toBe(false);
  });
});
