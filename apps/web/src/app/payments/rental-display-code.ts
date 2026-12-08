const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** N5: el API manda el id del alquiler como código; se muestra corto («ALQ-1A2B3C4D») y legible, nunca el UUID. */
export function rentalDisplayCode(code: string): string {
  return UUID_RE.test(code) ? `ALQ-${code.slice(0, 8).toUpperCase()}` : code;
}
