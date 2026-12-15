import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { NumericInput } from './NumericInput';
import { normalizeNumericOnBlur, sanitizeNumericText } from './numeric-input-utils';

function ControlledWrapper(props: { initial?: string; decimal?: boolean; min?: number; max?: number; maxDecimals?: number }) {
  const [val, setVal] = useState(props.initial ?? '');
  return (
    <NumericInput
      aria-label="Campo numérico"
      value={val}
      decimal={props.decimal}
      min={props.min}
      max={props.max}
      maxDecimals={props.maxDecimals}
      onChange={(e) => setVal(e.target.value)}
    />
  );
}

describe('NumericInput (A6 / H3)', () => {
  it('permite borrar todo sin forzar 0 ni dejar 03 al escribir', () => {
    render(<ControlledWrapper initial="0" min={1} max={30} />);
    const input = screen.getByLabelText('Campo numérico') as HTMLInputElement;

    expect(input.type).toBe('text');
    expect(input.inputMode).toBe('numeric');

    // Escribir 3 sobre "0" produce "3", no "03"
    fireEvent.change(input, { target: { value: '03' } });
    expect(input.value).toBe('3');

    // Borrar todo deja vacío mientras edita y sigue vacío al salir
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    fireEvent.blur(input);
    expect(input.value).toBe('');
  });

  it('limpia texto pegado no numérico', () => {
    render(<ControlledWrapper />);
    const input = screen.getByLabelText('Campo numérico') as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'S/ 120abc' } });
    expect(input.value).toBe('120');
  });

  it('soporta decimales, coma decimal y normaliza maxDecimals en blur', () => {
    render(<ControlledWrapper decimal maxDecimals={2} min={0} />);
    const input = screen.getByLabelText('Campo numérico') as HTMLInputElement;

    expect(input.inputMode).toBe('decimal');
    fireEvent.change(input, { target: { value: '125,456' } });
    expect(input.value).toBe('125.456');

    fireEvent.blur(input);
    expect(input.value).toBe('125.46');
  });

  it('respeta min y max al salir del campo', () => {
    render(<ControlledWrapper min={1} max={64} />);
    const input = screen.getByLabelText('Campo numérico') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.blur(input);
    expect(input.value).toBe('1');

    fireEvent.change(input, { target: { value: '99' } });
    fireEvent.blur(input);
    expect(input.value).toBe('64');
  });

  it('helpers puros sanitizeNumericText y normalizeNumericOnBlur cubren bordes', () => {
    expect(sanitizeNumericText('007', { decimal: false, allowNegative: false })).toBe('7');
    expect(sanitizeNumericText('0.50', { decimal: true, allowNegative: false })).toBe('0.50');
    expect(sanitizeNumericText('12.3.4', { decimal: true, allowNegative: false })).toBe('12.34');
    expect(normalizeNumericOnBlur('12.', { decimal: true })).toBe('12');
    expect(normalizeNumericOnBlur('.5', { decimal: true })).toBe('0.5');
    expect(normalizeNumericOnBlur('', { decimal: false, min: 1 })).toBe('');
  });
});
