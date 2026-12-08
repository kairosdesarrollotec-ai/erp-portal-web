import { rentalDisplayCode } from './rental-display-code';

describe('rentalDisplayCode (N5)', () => {
  it('acorta un UUID a ALQ-XXXXXXXX', () => {
    expect(rentalDisplayCode('d90511fe-1234-4abc-8def-0123456789ab')).toBe('ALQ-D90511FE');
  });
  it('deja intacto un código ya legible', () => {
    expect(rentalDisplayCode('ALQ-1187')).toBe('ALQ-1187');
  });
});
