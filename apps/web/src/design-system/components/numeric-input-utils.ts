export function parseNumericBound(bound: number | string | undefined): number | null {
  if (bound === undefined || bound === '') return null;
  const n = typeof bound === 'number' ? bound : Number(bound);
  return Number.isFinite(n) ? n : null;
}

/**
 * Sanea lo que el usuario escribe o pega sin forzar "0" ni dejar "03".
 * Permite cadena vacía mientras edita.
 */
export function sanitizeNumericText(raw: string, opts: { decimal: boolean; allowNegative: boolean }): string {
  const normalized = opts.decimal ? raw.replace(/,/g, '.') : raw;
  let out = '';
  let hasDot = false;
  let hasSign = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (opts.decimal && ch === '.' && !hasDot) {
      hasDot = true;
      out += ch;
    } else if (opts.allowNegative && ch === '-' && out.length === 0 && !hasSign) {
      hasSign = true;
      out += ch;
    }
  }

  const sign = out.startsWith('-') ? '-' : '';
  let body = sign ? out.slice(1) : out;
  if (body.length > 1 && body.startsWith('0') && !body.startsWith('0.')) {
    body = body.replace(/^0+/, '') || '0';
  }
  return `${sign}${body}`;
}

/**
 * Normaliza al salir del campo: limpia puntos colgantes, respeta min/max y límite de decimales.
 * Si el campo quedó vacío, lo mantiene vacío (no inventa "0").
 */
export function normalizeNumericOnBlur(
  raw: string,
  opts: { decimal: boolean; maxDecimals?: number; min?: number | null; max?: number | null },
): string {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
    return '';
  }
  let num = Number(trimmed);
  if (!Number.isFinite(num)) return '';

  if (opts.min !== null && opts.min !== undefined && num < opts.min) {
    num = opts.min;
  }
  if (opts.max !== null && opts.max !== undefined && num > opts.max) {
    num = opts.max;
  }

  if (!opts.decimal) {
    return String(Math.trunc(num));
  }
  if (opts.maxDecimals !== undefined && opts.maxDecimals >= 0) {
    const factor = 10 ** opts.maxDecimals;
    num = Math.round(num * factor) / factor;
  }
  return String(num);
}
