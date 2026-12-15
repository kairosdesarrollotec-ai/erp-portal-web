import { forwardRef, type ChangeEvent, type FocusEvent, type InputHTMLAttributes } from 'react';
import {
  normalizeNumericOnBlur,
  parseNumericBound,
  sanitizeNumericText,
} from './numeric-input-utils';

export interface NumericInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode'> {
  /** Permite separador decimal (`.` o `,` convertido a `.`). Por defecto `false` (solo enteros). */
  decimal?: boolean;
  /** Máximo de decimales al normalizar (por defecto sin recorte salvo que se indique). */
  maxDecimals?: number;
  /** Callback opcional con el valor saneado tras cada cambio o normalización en blur. */
  onValueChange?: (value: string) => void;
}

/**
 * A6 (H3): Entrada numérica única basada en `type="text"` + `inputMode="numeric" | "decimal"`.
 * Reemplaza los `<input type="number">` para permitir borrar libremente, evitar "03"/"0" bloqueados,
 * impedir saltos con la rueda del mouse y normalizar min/max/decimales al salir del campo.
 */
export const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(function NumericInput(
  {
    decimal = false,
    maxDecimals,
    min,
    max,
    onChange,
    onBlur,
    onValueChange,
    step: _step,
    ...rest
  },
  ref,
) {
  const minBound = parseNumericBound(min);
  const maxBound = parseNumericBound(max);
  const allowNegative = minBound !== null && minBound < 0;

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const sanitized = sanitizeNumericText(event.target.value, { decimal, allowNegative });
    if (event.target.value !== sanitized) {
      event.target.value = sanitized;
    }
    onValueChange?.(sanitized);
    onChange?.(event);
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    const normalized = normalizeNumericOnBlur(event.target.value, {
      decimal,
      maxDecimals,
      min: minBound,
      max: maxBound,
    });
    if (event.target.value !== normalized) {
      event.target.value = normalized;
      onValueChange?.(normalized);
      onChange?.(event as unknown as ChangeEvent<HTMLInputElement>);
    }
    onBlur?.(event);
  }

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete={rest.autoComplete ?? 'off'}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
});
